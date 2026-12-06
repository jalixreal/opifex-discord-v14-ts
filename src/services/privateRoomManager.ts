import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  MessageFlags,
  ModalBuilder,
  OverwriteType,
  PermissionFlagsBits,
  TextInputBuilder,
  TextInputStyle,
  UserSelectMenuBuilder,
} from 'discord.js';
import { config } from '../config';
import * as setup from './setupManager';
import { readJson, writeJson } from '../utils/storage';
import { sendLog } from '../utils/helpers';
import { card, field, notice } from '../utils/ui';
import { e, buttonEmoji, withEmoji } from '../utils/emojis';
import { COLORS as C, asEdit, canvasCard } from '../utils/canvas';

const ROOM_NAME_MAX = 100;
let client = null; // panelde sunucu ikonunu gosterebilmek icin
let manager = null; // panelde aktif oda sayisi icin

// Gonderilen panel mesajlarini kaydeder; bot acilinca hepsi yeni tasarimla guncellenir.
function registerPanel(guildId, message) {
  const panels = (setup.get(guildId, 'roomPanels') ?? []).filter((p) => p.messageId !== message.id);
  panels.push({ channelId: message.channelId, messageId: message.id });
  setup.set(guildId, 'roomPanels', panels.slice(-10));
}

function unregisterPanel(guildId, messageId) {
  const panels = setup.get(guildId, 'roomPanels') ?? [];
  setup.set(guildId, 'roomPanels', panels.filter((p) => p.messageId !== messageId));
}

// Sadece butona basana gorunen kisa V2 cevap
const ephemeral = (type, text) => notice(type, text, null, { ephemeral: true });

async function panelPayload(guildId, mentionId = null) {
  const createId = setup.get(guildId, 'roomCreate');
  const btn = (id, label, emoji, style = ButtonStyle.Secondary) =>
    withEmoji(new ButtonBuilder().setCustomId(`room:${id}`).setLabel(label).setStyle(style), emoji);

  const guild = client?.guilds.cache.get(guildId);
  const createName = createId ? guild?.channels.cache.get(createId)?.name : null;
  const mention = mentionId ? guild?.members.cache.get(mentionId) : null;
  const activeRooms = Object.keys(manager?.rooms[guildId] ?? {}).length;
  const feature = (icon, color, label, sub) => ({ type: 'stat', icon, color, label, sub });

  return canvasCard(
    {
      title: 'Özel Oda Paneli',
      chip: mention ? 'Odan Hazır' : 'Kişisel Ses Odası',
      chipColor: C.cyan,
      avatar: mention ? mention.displayAvatarURL({ extension: 'png', size: 256 }) : guild?.iconURL({ extension: 'png', size: 256 }),
      avatarIcon: 'voice',
      meta: [
        mention ? `${mention.displayName} • odanı aşağıdan yönet` : guild?.name,
        createName ? `Oluştur kanalı: ${createName}` : 'Oluştur kanalı ayarlanmadı',
      ],
      badge: { top: `${activeRooms} AKTİF ODA`, bottom: 'Boşalınca otomatik silinir', color: C.cyan },
      engine: 'Mini Room Engine',
      accent: C.cyan,
      accent2: C.violet,
      columns: [
        {
          title: 'Erişim',
          icon: 'lock',
          color: C.violet,
          blocks: [
            feature('lock', C.violet, 'Kilitle / Aç', 'Kimse odaya giremez'),
            feature('eye', C.blue, 'Gizle / Göster', 'Oda listede görünmez'),
            feature('yes', C.green, 'İzin Ver', 'Seçtiğin kişiler girebilir'),
            feature('no', C.rose, 'At / Engelle', 'Odadan atar ve engeller'),
          ],
        },
        {
          title: 'Oda Ayarları',
          icon: 'settings',
          color: C.cyan,
          blocks: [
            feature('limit', C.cyan, 'Limit', 'Kişi sınırı (0 = limitsiz)'),
            feature('edit', C.amber, 'İsim', 'Oda adını değiştir'),
            feature('crown', C.pink, 'Devret', 'Odayı başkasına ver'),
            feature('info', C.blue, 'Durum', 'Odanın anlık bilgileri'),
          ],
        },
      ],
    },
    {
      name: 'oda-panel',
      sections: [
        mentionId ? `${e('crown')} <@${mentionId}>, odan hazır! Aşağıdaki butonlarla dilediğin gibi yönetebilirsin.` : null,
        createId
          ? `${e('arrow')} <#${createId}> kanalına gir, kendi odan saniyeler içinde açılsın.`
          : `${e('warn')} Oda oluşturma kanalı henüz ayarlanmamış. \`.setup\` → Özel Oda`,
      ].filter(Boolean),
      rows: [
        new ActionRowBuilder().addComponents(
          btn('lock', 'Kilitle / Aç', 'lock'),
          btn('hide', 'Gizle / Göster', 'eye'),
          btn('allow', 'İzin Ver', 'yes', ButtonStyle.Success),
          btn('kick', 'At / Engelle', 'no', ButtonStyle.Danger),
        ),
        new ActionRowBuilder().addComponents(
          btn('limit', 'Limit', 'limit'),
          btn('rename', 'İsim', 'edit'),
          btn('transfer', 'Devret', 'crown', ButtonStyle.Primary),
          btn('info', 'Durum', 'info'),
        ),
      ],
    },
  );
}

class PrivateRoomManager {
  client: any;
  rooms: Record<string, Record<string, any>>;
  creating: Set<string>;

  constructor(discordClient: any) {
    this.client = discordClient;
    client = discordClient;
    manager = this;
    this.rooms = readJson('privateRooms', {}); // { guildId: { channelId: { ownerId, locked, hidden } } }
    this.creating = new Set();
  }

  save() {
    writeJson('privateRooms', this.rooms);
  }

  guildRooms(guildId) {
    return (this.rooms[guildId] ??= {});
  }

  getRoom(guildId, channelId) {
    return this.rooms[guildId]?.[channelId] ?? null;
  }

  findOwnedRoom(guild, userId) {
    const entry = Object.entries(this.guildRooms(guild.id)).find(([, r]) => r.ownerId === userId);
    if (!entry) return null;
    const channel = guild.channels.cache.get(entry[0]);
    return channel ? { channel, room: entry[1] } : null;
  }

  log(guild, { title, emoji, type = 'main', lines }) {
    return sendLog(guild, setup.get(guild.id, 'roomLog'), card({ type, emoji, title, sections: [lines.join('\n')] }));
  }

  // Kayitli panel mesajlarini guncel tasarim ve emojilerle yeniden duzenler.
  async refreshPanels() {
    let updated = 0;
    for (const guild of this.client.guilds.cache.values()) {
      // Eski surumde .setup ile gonderilen panel tek kayit olarak tutuluyordu; onu da listeye al
      const legacyId = setup.get(guild.id, 'roomPanelMessage');
      const legacyChannel = setup.get(guild.id, 'roomPanelMessageChannel');
      const panels = [...(setup.get(guild.id, 'roomPanels') ?? [])];
      if (legacyId && legacyChannel && !panels.some((p) => p.messageId === legacyId)) {
        panels.push({ channelId: legacyChannel, messageId: legacyId });
        setup.set(guild.id, 'roomPanels', panels);
      }

      for (const { channelId, messageId } of panels) {
        const channel = guild.channels.cache.get(channelId);
        const message = await channel?.messages.fetch(messageId).catch(() => null);
        if (!message) {
          unregisterPanel(guild.id, messageId); // silinmis panel
          continue;
        }
        const payload = asEdit(await panelPayload(guild.id));
        if (await message.edit(payload).then(() => true).catch((err) => console.warn('[OZEL_ODA] Panel guncellenemedi:', err.message))) {
          updated++;
        }
      }
    }
    if (updated) console.log(`[OZEL_ODA] ${updated} panel mesaji guncellendi.`);
  }

  // Bot kapaliyken kalan bos odalari temizler.
  async start() {
    await this.refreshPanels();
    for (const [guildId, rooms] of Object.entries(this.rooms)) {
      const guild = this.client.guilds.cache.get(guildId);
      for (const channelId of Object.keys(rooms)) {
        const channel = guild?.channels.cache.get(channelId);
        if (!channel) delete rooms[channelId];
        else if (channel.members.size === 0) {
          await channel.delete('Özel oda boş').catch(() => null);
          delete rooms[channelId];
        }
      }
    }
    this.save();
  }

  handleChannelDelete(channel) {
    if (channel.guild && this.getRoom(channel.guild.id, channel.id)) {
      delete this.rooms[channel.guild.id][channel.id];
      this.save();
    }
  }

  async handleVoiceStateUpdate(oldState, newState) {
    const createId = setup.get((newState.guild ?? oldState.guild).id, 'roomCreate');
    if (!createId) return;

    // Oda olusturma kanalina girdi
    if (newState.channelId === createId && oldState.channelId !== createId) {
      await this.onCreateJoin(newState);
    }

    // Bir ozel odadan ayrildi
    if (oldState.channelId && oldState.channelId !== newState.channelId && this.getRoom(oldState.guild.id, oldState.channelId)) {
      await this.onRoomLeave(oldState);
    }
  }

  async onCreateJoin(state) {
    const member = state.member;
    if (!member || member.user.bot || this.creating.has(member.id)) return;

    const existing = this.findOwnedRoom(state.guild, member.id);
    if (existing) {
      await member.voice.setChannel(existing.channel).catch(() => null);
      return;
    }

    this.creating.add(member.id);
    try {
      const template = state.channel;
      const overwrites = template.permissionOverwrites.cache.map((o) => ({ id: o.id, allow: o.allow, deny: o.deny, type: o.type }));
      overwrites.push({
        id: member.id,
        type: OverwriteType.Member,
        allow: [PermissionFlagsBits.Connect, PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Speak, PermissionFlagsBits.Stream],
      });

      const channel = await state.guild.channels.create({
        name: `${member.displayName} odası`.slice(0, ROOM_NAME_MAX),
        type: ChannelType.GuildVoice,
        parent: template.parentId ?? undefined,
        permissionOverwrites: overwrites,
        userLimit: config.privateRoom.defaultLimit,
        bitrate: template.bitrate,
        reason: `Özel oda: ${member.user.tag}`,
      });

      this.guildRooms(state.guild.id)[channel.id] = { ownerId: member.id, locked: false, hidden: false, createdAt: Date.now() };
      this.save();

      await member.voice.setChannel(channel).catch(async () => {
        // Uye tasinamadan cikti ise odayi birakma
        await channel.delete().catch(() => null);
      });
      // Ses kanalinin kendi sohbetine paneli gonder
      await channel.send({ ...(await panelPayload(state.guild.id, member.id)), allowedMentions: { users: [member.id] } }).catch(() => null);
      await this.log(state.guild, {
        type: 'success',
        emoji: 'invite',
        title: 'Özel Oda Açıldı',
        lines: [field('voice', 'Oda', `${channel}`), field('crown', 'Sahip', `${member} (\`${member.id}\`)`)],
      });
    } finally {
      this.creating.delete(member.id);
    }
  }

  async onRoomLeave(state) {
    const channel = state.channel ?? state.guild.channels.cache.get(state.channelId);
    const room = this.getRoom(state.guild.id, state.channelId);
    if (!channel || !room) return;

    const humans = channel.members.filter((m) => !m.user.bot);
    if (humans.size === 0) {
      delete this.rooms[state.guild.id][channel.id];
      this.save();
      await channel.delete('Özel oda boşaldı').catch(() => null);
      await this.log(state.guild, {
        type: 'danger',
        emoji: 'trash',
        title: 'Özel Oda Silindi',
        lines: [field('voice', 'Oda', `\`${channel.name}\``), field('crown', 'Sahip', `<@${room.ownerId}>`)],
      });
      return;
    }

    // Sahip ciktiysa oda icerdeki birine gecer
    if (state.id === room.ownerId) {
      const next = humans.first();
      await this.setOwner(channel, room, next);
      await channel
        .send({ ...notice('main', `${e('crown')} Oda sahibi ayrıldı, yeni sahip: ${next}`), allowedMentions: { users: [next.id] } })
        .catch(() => null);
    }
  }

  async setOwner(channel, room, member) {
    await channel.permissionOverwrites.edit(member.id, { Connect: true, ViewChannel: true, Speak: true, Stream: true }).catch(() => null);
    const oldOwner = room.ownerId;
    room.ownerId = member.id;
    this.save();
    await this.log(channel.guild, {
      emoji: 'crown',
      title: 'Özel Oda Devredildi',
      lines: [field('voice', 'Oda', `${channel}`), field('user', 'Eski', `<@${oldOwner}>`), field('crown', 'Yeni', `${member}`)],
    });
  }

  // ── Etkilesimler ────────────────────────────────────────────────
  async handleInteraction(interaction) {
    const [, kind, action] = interaction.customId.split(':');
    const owned = this.findOwnedRoom(interaction.guild, interaction.user.id);
    if (!owned) {
      return interaction.reply(ephemeral('warning', 'Sahibi olduğun bir özel oda yok. Önce oda oluşturma kanalına gir.'));
    }
    const { channel, room } = owned;

    if (interaction.isButton()) return this.onButton(interaction, kind, channel, room);
    if (interaction.isModalSubmit()) return this.onModal(interaction, action, channel);
    if (interaction.isUserSelectMenu()) return this.onSelect(interaction, action, channel, room);
  }

  async onButton(interaction, action, channel, room) {
    const everyone = interaction.guild.roles.everyone.id;

    switch (action) {
      case 'lock': {
        room.locked = !room.locked;
        await channel.permissionOverwrites.edit(everyone, { Connect: room.locked ? false : null });
        // Kilitlerken icerdekiler disarida kalmasin
        if (room.locked) {
          for (const m of channel.members.values()) {
            if (!m.user.bot) await channel.permissionOverwrites.edit(m.id, { Connect: true, ViewChannel: true }).catch(() => null);
          }
        }
        this.save();
        return interaction.reply(
          ephemeral('success', room.locked ? `${e('lock')} Oda kilitlendi.` : `${e('unlock')} Oda kilidi açıldı.`),
        );
      }
      case 'hide': {
        room.hidden = !room.hidden;
        await channel.permissionOverwrites.edit(everyone, { ViewChannel: room.hidden ? false : null });
        this.save();
        return interaction.reply(ephemeral('success', room.hidden ? `${e('eye')} Oda gizlendi.` : `${e('eye')} Oda tekrar görünür.`));
      }
      case 'info': {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const owner = interaction.guild.members.cache.get(room.ownerId);
        const humans = channel.members.filter((m) => !m.user.bot).size;
        const payload = await canvasCard(
          {
            title: channel.name,
            chip: 'Oda Durumu',
            chipColor: room.locked ? C.rose : C.green,
            statusColor: room.locked ? C.rose : C.green,
            avatar: owner?.displayAvatarURL({ extension: 'png', size: 256 }),
            avatarIcon: 'voice',
            meta: [`Sahip: ${owner?.displayName ?? room.ownerId}`, `ID: ${channel.id}`],
            badge: { top: channel.userLimit ? `LİMİT ${channel.userLimit}` : 'LİMİTSİZ', bottom: `${humans} kişi içeride`, color: C.cyan },
            accent: C.cyan,
            accent2: C.violet,
            columns: [
              {
                title: 'Oda Bilgisi',
                icon: 'voice',
                color: C.cyan,
                blocks: [
                  {
                    type: 'hero',
                    label: 'İçerideki Üye',
                    value: String(humans),
                    sub: channel.userLimit ? `${channel.userLimit} kişilik oda` : 'Limitsiz oda',
                    progress: channel.userLimit ? humans / channel.userLimit : 0,
                    color: C.cyan,
                    color2: C.violet,
                  },
                  { type: 'toggle', icon: 'lock', label: 'Kilit', sub: room.locked ? 'Sadece izinliler girebilir' : 'Herkes girebilir', on: room.locked },
                  { type: 'toggle', icon: 'eye', label: 'Gizlilik', sub: room.hidden ? 'Listede görünmüyor' : 'Listede görünüyor', on: room.hidden },
                  { type: 'kv', icon: 'crown', label: 'Sahip', value: owner?.user.username ?? room.ownerId },
                ],
              },
            ],
          },
          { name: 'oda-durum' },
        );
        return interaction.editReply({ components: payload.components, files: payload.files, flags: MessageFlags.IsComponentsV2 });
      }
      case 'allow':
      case 'kick':
      case 'transfer': {
        const labels = { allow: 'İzin verilecek kişileri seç', kick: 'Atılacak/engellenecek kişileri seç', transfer: 'Odayı devredeceğin kişiyi seç' };
        const menu = new UserSelectMenuBuilder()
          .setCustomId(`room:select:${action}`)
          .setPlaceholder(labels[action])
          .setMinValues(1)
          .setMaxValues(action === 'transfer' ? 1 : 10);
        return interaction.reply(
          card({ emoji: 'user', title: labels[action], rows: [new ActionRowBuilder().addComponents(menu)], ephemeral: true }),
        );
      }
      case 'limit':
      case 'rename': {
        const input = new TextInputBuilder().setCustomId('value').setStyle(TextInputStyle.Short).setRequired(true);
        if (action === 'limit') input.setLabel('Kişi limiti (0 = limitsiz, en fazla 99)').setMaxLength(2);
        else input.setLabel('Yeni oda adı').setMaxLength(ROOM_NAME_MAX).setValue(channel.name);
        const modal = new ModalBuilder()
          .setCustomId(`room:modal:${action}`)
          .setTitle(action === 'limit' ? 'Oda Limiti' : 'Oda Adı')
          .addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(input));
        return interaction.showModal(modal);
      }
      default:
        return interaction.reply(ephemeral('danger', 'Bilinmeyen işlem.'));
    }
  }

  async onModal(interaction, action, channel) {
    const value = interaction.fields.getTextInputValue('value').trim();
    if (action === 'limit') {
      const limit = Number.parseInt(value, 10);
      if (Number.isNaN(limit) || limit < 0 || limit > 99) {
        return interaction.reply(ephemeral('warning', '0 ile 99 arasında bir sayı gir.'));
      }
      await channel.setUserLimit(limit);
      return interaction.reply(ephemeral('success', `${e('limit')} Limit: **${limit || 'Limitsiz'}**`));
    }
    if (action === 'rename') {
      if (!value) return interaction.reply(ephemeral('warning', 'Geçerli bir isim gir.'));
      // Discord isim degisikligini 10 dakikada 2 kez ile sinirlar
      const ok = await channel.setName(value.slice(0, ROOM_NAME_MAX)).then(() => true).catch(() => false);
      return interaction.reply(
        ok
          ? ephemeral('success', `${e('edit')} Oda adı: **${value}**`)
          : ephemeral('danger', 'İsim değiştirilemedi (Discord 10 dakikada 2 değişikliğe izin veriyor).'),
      );
    }
  }

  async onSelect(interaction, action, channel, room) {
    const done = (type, text) => interaction.update(notice(type, text));
    const fetched = await Promise.all(interaction.values.map((id) => interaction.guild.members.fetch(id).catch(() => null)));
    const members = fetched.filter((m) => m && m.id !== interaction.user.id && !m.user.bot);
    if (!members.length) return done('warning', 'Geçerli bir üye seçmedin.');
    const list = members.map((m) => `${m}`).join(', ');

    if (action === 'allow') {
      for (const m of members) await channel.permissionOverwrites.edit(m.id, { Connect: true, ViewChannel: true }).catch(() => null);
      return done('success', `İzin verildi: ${list}`);
    }

    if (action === 'kick') {
      for (const m of members) {
        await channel.permissionOverwrites.edit(m.id, { Connect: false }).catch(() => null);
        if (m.voice.channelId === channel.id) await m.voice.disconnect('Özel oda sahibi tarafından atıldı').catch(() => null);
      }
      return done('success', `Atıldı/engellendi: ${list}`);
    }

    if (action === 'transfer') {
      const target = members[0];
      if (this.findOwnedRoom(interaction.guild, target.id)) return done('warning', 'Bu kişinin zaten bir özel odası var.');
      await this.setOwner(channel, room, target);
      return done('success', `${e('crown')} Oda ${target} kişisine devredildi.`);
    }
  }
}

export { PrivateRoomManager, panelPayload, registerPanel, unregisterPanel };
