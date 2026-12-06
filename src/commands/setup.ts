import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ChannelType,
  RoleSelectMenuBuilder,
  StringSelectMenuBuilder,
  UserSelectMenuBuilder,
} from 'discord.js';
import * as setup from '../services/setupManager';
import { panelPayload, registerPanel, unregisterPanel } from '../services/privateRoomManager';
import { isAdmin, isOwner, reply } from '../utils/helpers';
import { card, notice } from '../utils/ui';
import { e, buttonEmoji, withEmoji } from '../utils/emojis';
import { COLORS as C, asEdit, canvasCard } from '../utils/canvas';

const MENTION = { role: (id) => `<@&${id}>`, roles: (id) => `<@&${id}>`, users: (id) => `<@${id}>`, text: (id) => `<#${id}>`, voice: (id) => `<#${id}>` };

const canUseGuardSection = (member) => isOwner(member.id) || member.id === member.guild.ownerId;

function formatValue(type, value) {
  const list = (Array.isArray(value) ? value : [value]).filter(Boolean);
  if (!list.length) return '*Ayarlanmadı*';
  return list.map(MENTION[type]).join(', ');
}

function sectionText(guildId: string, sectionKey: string) {
  const section = setup.SECTIONS[sectionKey];
  const lines = (Object.entries(section.fields) as [string, any][]).map(
    ([key, f]) => `${e('arrow')} **${f.label}:** ${formatValue(f.type, setup.get(guildId, key))}\n-# ${f.hint}`,
  );
  return `**${e(section.emoji)} ${section.label}**\n${lines.join('\n')}`;
}

function sectionMenu(uid: string, selected?: string) {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`setup:section:${uid}`)
      .setPlaceholder('Ayarlanacak bölümü seç')
      .addOptions(
        Object.entries(setup.SECTIONS).map(([key, s]) => ({
          label: s.label,
          value: key,
          description: s.description.slice(0, 100),
          emoji: buttonEmoji(s.emoji),
          default: key === selected,
        })),
      ),
  );
}

// Canvas'ta gosterilecek isimler (@rol, #kanal, kullanici adi)
function valueNames(guild, type, value) {
  const list = (Array.isArray(value) ? value : [value]).filter(Boolean);
  return list.map((id) => {
    if (type === 'role' || type === 'roles') return `@${guild.roles.cache.get(id)?.name ?? id}`;
    if (type === 'users') return guild.members.cache.get(id)?.user.username ?? id;
    return `#${guild.channels.cache.get(id)?.name ?? id}`;
  });
}

const SECTION_COLORS = { roles: C.violet, channels: C.cyan, room: C.blue, guard: C.pink };

function fieldBlocks(guild: any, sectionKey: string) {
  return (Object.entries(setup.SECTIONS[sectionKey].fields) as [string, any][]).map(([key, f]) => {
    const names = valueNames(guild, f.type, setup.get(guild.id, key));
    return {
      type: 'stat',
      dot: true,
      color: names.length ? C.green : C.slate,
      label: f.label,
      sub: names.length ? names.join(', ') : 'Ayarlanmadı',
      value: String(names.length),
      valueColor: names.length ? C.text : C.dim,
    };
  });
}

function sectionColumn(guild, sectionKey) {
  const section = setup.SECTIONS[sectionKey];
  const blocks = fieldBlocks(guild, sectionKey);
  const done = blocks.filter((b) => b.value !== '0').length;
  return {
    title: section.label,
    icon: section.emoji,
    color: SECTION_COLORS[sectionKey] ?? C.violet,
    tag: `${done}/${blocks.length}`,
    blocks: [...blocks, { type: 'summary', label: 'Ayarlı Alan', value: `${done}/${blocks.length}`, color: done === blocks.length ? C.green : C.amber }],
  };
}

function setupHeader(guild, chip) {
  const all = Object.keys(setup.SECTIONS).flatMap((k) => Object.keys(setup.SECTIONS[k].fields));
  const done = all.filter((key) => {
    const v = setup.get(guild.id, key);
    return Array.isArray(v) ? v.length : Boolean(v);
  }).length;
  return {
    chip,
    chipColor: C.cyan,
    avatar: guild.iconURL({ extension: 'png', size: 256 }),
    avatarIcon: 'settings',
    meta: [guild.name, `ID: ${guild.id}`],
    badge: { top: `${done}/${all.length} AYARLI`, bottom: 'Kurulum ilerlemesi', color: done === all.length ? C.green : C.amber },
    engine: 'Mini Setup Engine',
  };
}

// Ana ekran: tum ayarlarin ozeti + bolum secimi
function homeView(guild, uid) {
  return canvasCard(
    {
      ...setupHeader(guild, 'Sunucu Kurulumu'),
      title: 'Kurulum Paneli',
      width: 1440,
      columns: Object.keys(setup.SECTIONS).map((key) => sectionColumn(guild, key)),
    },
    {
      name: 'setup',
      rows: [sectionMenu(uid)],
      footer: 'Aşağıdaki menüden bir bölüm seç • Bu paneli sadece komutu yazan kişi kullanabilir.',
    },
  );
}

// Bolum ekrani: bolumdeki alanlar + alan secimi
function sectionView(guild, uid, sectionKey) {
  const section = setup.SECTIONS[sectionKey];
  const fieldMenu = new StringSelectMenuBuilder()
    .setCustomId(`setup:field:${uid}:${sectionKey}`)
    .setPlaceholder('Ayarlanacak alanı seç')
    .addOptions((Object.entries(section.fields) as [string, any][]).map(([key, f]) => ({ label: f.label, value: key, description: f.hint.slice(0, 100) })));
  const hints = (Object.values(section.fields) as any[]).map((f) => [f.label, f.hint]);

  return canvasCard(
    {
      ...setupHeader(guild, section.description),
      title: `Kurulum • ${section.label}`,
      columns: [
        sectionColumn(guild, sectionKey),
        {
          title: 'Alan Açıklamaları',
          icon: 'info',
          color: C.amber,
          blocks: hints.map(([label, hint]) => ({ type: 'text', title: label, text: hint, color: C.amber, maxLines: 2 })),
        },
      ],
    },
    { name: 'setup', rows: [sectionMenu(uid, sectionKey), new ActionRowBuilder().addComponents(fieldMenu), backRow(uid)] },
  );
}

// Alan ekrani: rol/kanal/uye secici
function fieldView(guild: any, uid: string, sectionKey: string, fieldKey: string, note?: string) {
  const field = setup.SECTIONS[sectionKey].fields[fieldKey];
  const current = setup.get(guild.id, fieldKey);
  const ids = (Array.isArray(current) ? current : [current]).filter(Boolean);
  const customId = `setup:pick:${uid}:${sectionKey}:${fieldKey}`;
  const max = setup.isMulti(field.type) ? 25 : 1;
  // Discord, secili gelen deger sayisinin min_values'tan az olmasina izin vermez;
  // bu yuzden alan bossa varsayilan deger hic gonderilmez.
  const defaults = ids.slice(0, max);
  let picker;

  if (field.type === 'role' || field.type === 'roles') {
    picker = new RoleSelectMenuBuilder().setCustomId(customId);
    if (defaults.length) picker.setDefaultRoles(defaults);
  } else if (field.type === 'users') {
    picker = new UserSelectMenuBuilder().setCustomId(customId);
    if (defaults.length) picker.setDefaultUsers(defaults);
  } else {
    picker = new ChannelSelectMenuBuilder()
      .setCustomId(customId)
      .setChannelTypes(field.type === 'voice' ? [ChannelType.GuildVoice] : [ChannelType.GuildText, ChannelType.GuildAnnouncement]);
    if (defaults.length) picker.setDefaultChannels(defaults);
  }
  picker.setPlaceholder(`${field.label} seç`).setMinValues(1).setMaxValues(max);

  const buttons = new ActionRowBuilder().addComponents(
    withEmoji(new ButtonBuilder().setCustomId(`setup:clear:${uid}:${sectionKey}:${fieldKey}`).setLabel('Temizle').setStyle(ButtonStyle.Danger), 'trash'),
    withEmoji(new ButtonBuilder().setCustomId(`setup:open:${uid}:${sectionKey}`).setLabel('Geri').setStyle(ButtonStyle.Secondary), 'arrow'),
  );

  const names = valueNames(guild, field.type, current);
  const color = SECTION_COLORS[sectionKey] ?? C.violet;
  return canvasCard(
    {
      ...setupHeader(guild, setup.SECTIONS[sectionKey].label),
      title: `Kurulum • ${field.label}`,
      columns: [
        {
          title: field.label,
          icon: setup.SECTIONS[sectionKey].emoji,
          color,
          blocks: [
            { type: 'hero', label: 'Seçili Değer', value: String(names.length), sub: field.hint, color: names.length ? C.green : C.slate },
            names.length
              ? { type: 'list', title: 'Şu An Ayarlı', color, items: names.slice(0, 8).concat(names.length > 8 ? [`+${names.length - 8} daha`] : []) }
              : { type: 'text', title: 'Şu An Ayarlı', text: 'Bu alan henüz ayarlanmadı. Aşağıdaki menüden seçim yap.', color },
            { type: 'summary', label: 'Seçim Türü', value: setup.isMulti(field.type) ? 'Çoklu (25)' : 'Tekli', color: C.cyan },
          ],
        },
      ],
    },
    {
      name: 'setup',
      sections: [`${e('arrow')} **Şu an:** ${formatValue(field.type, current)}`, note].filter(Boolean),
      rows: [new ActionRowBuilder().addComponents(picker), buttons],
      footer: setup.isMulti(field.type) ? 'Birden fazla seçebilirsin. Seçtiklerin eski listenin yerine geçer.' : undefined,
    },
  );
}

function backRow(uid) {
  return new ActionRowBuilder().addComponents(
    withEmoji(new ButtonBuilder().setCustomId(`setup:home:${uid}`).setLabel('Ana Menü').setStyle(ButtonStyle.Secondary), 'settings'),
  );
}

// Oda panel kanali secilince paneli o kanala gonderir (eskisini siler).
async function deployRoomPanel(guild, channelId) {
  const oldId = setup.get(guild.id, 'roomPanelMessage');
  const oldChannelId = setup.get(guild.id, 'roomPanelMessageChannel');
  if (oldId && oldChannelId) {
    const oldChannel = guild.channels.cache.get(oldChannelId);
    await oldChannel?.messages.delete(oldId).catch(() => null);
    unregisterPanel(guild.id, oldId);
  }
  if (!channelId) return null;
  const channel = guild.channels.cache.get(channelId);
  const message = channel ? await channel.send(await panelPayload(guild.id)).catch(() => null) : null;
  if (message) {
    setup.set(guild.id, 'roomPanelMessage', message.id);
    setup.set(guild.id, 'roomPanelMessageChannel', channel.id);
    registerPanel(guild.id, message);
  }
  return message;
}

export default {
  name: 'setup',
  aliases: ['kurulum', 'ayarlar'],
  customIdPrefix: 'setup',
  async execute({ message }) {
    if (!isAdmin(message.member)) return reply(message, 'danger', 'Kurulumu sadece yöneticiler yapabilir.');
    return message.reply({ ...(await homeView(message.guild, message.author.id)), allowedMentions: { parse: [] } });
  },

  async handleInteraction({ interaction }) {
    const [, action, uid, sectionKey, fieldKey] = interaction.customId.split(':');
    if (interaction.user.id !== uid) {
      return interaction.reply(notice('warning', 'Bu paneli sadece komutu yazan kişi kullanabilir.', null, { ephemeral: true }));
    }
    const guild = interaction.guild;
    const chosenSection = action === 'section' ? interaction.values[0] : sectionKey;

    if (chosenSection && setup.SECTIONS[chosenSection]?.ownerOnly && !canUseGuardSection(interaction.member)) {
      return interaction.reply(notice('danger', 'Bu bölümü sadece sunucu sahibi ve bot sahipleri değiştirebilir.', null, { ephemeral: true }));
    }

    const show = async (view) => {
      if (!interaction.deferred && !interaction.replied) await interaction.deferUpdate();
      return interaction.editReply(asEdit(await view));
    };

    switch (action) {
      case 'home':
        return show(homeView(guild, uid));
      case 'section':
        return show(sectionView(guild, uid, chosenSection));
      case 'open':
        return show(sectionView(guild, uid, sectionKey));
      case 'field':
        return show(fieldView(guild, uid, sectionKey, interaction.values[0]));
      case 'pick': {
        await interaction.deferUpdate();
        const field = setup.SECTIONS[sectionKey].fields[fieldKey];
        const value = setup.isMulti(field.type) ? interaction.values : interaction.values[0];
        setup.set(guild.id, fieldKey, value);
        let note = `${e('yes')} **${field.label}** kaydedildi.`;
        if (fieldKey === 'roomPanel') {
          const sent = await deployRoomPanel(guild, value);
          note += sent ? `\n${e('voice')} Özel oda paneli <#${value}> kanalına gönderildi.` : `\n${e('warn')} Panel gönderilemedi, botun o kanala yazma yetkisini kontrol et.`;
        }
        return show(fieldView(guild, uid, sectionKey, fieldKey, note));
      }
      case 'clear': {
        await interaction.deferUpdate();
        const field = setup.SECTIONS[sectionKey].fields[fieldKey];
        setup.set(guild.id, fieldKey, setup.isMulti(field.type) ? [] : null);
        if (fieldKey === 'roomPanel') await deployRoomPanel(guild, null);
        return show(fieldView(guild, uid, sectionKey, fieldKey, `${e('trash')} **${field.label}** temizlendi.`));
      }
      default:
        return null;
    }
  },
};
