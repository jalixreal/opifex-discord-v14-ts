import { ActionRowBuilder, ButtonBuilder, ButtonStyle, RoleSelectMenuBuilder, UserSelectMenuBuilder } from 'discord.js';
import { GUARDS } from '../services/guardManager';
import * as setup from '../services/setupManager';
import * as whitelist from './whitelist';
import { isOwner, reply, resolveMember } from '../utils/helpers';
import { card, notice } from '../utils/ui';
import { e, withEmoji } from '../utils/emojis';
import { COLORS as C, asEdit, canvasCard } from '../utils/canvas';

// Koruma aciklamalari (panelde alt yazi)
const GUARD_HINT = {
  kanal: 'Kanal açma / silme / düzenleme',
  rol: 'Rol açma / silme / düzenleme',
  ban: 'Yetkisiz yasaklama',
  kick: 'Yetkisiz atma',
  bot: 'İzinsiz bot ekleme',
  yetki: 'Tehlikeli yetki verme',
  sunucu: 'Sunucu ayarları / URL',
};

// Koruma butonlarinin kisa adlari ve emojileri
const GUARD_UI = {
  kanal: ['Kanal', 'channel'],
  rol: ['Rol', 'role'],
  ban: ['Ban', 'ban'],
  kick: ['Kick', 'warn'],
  bot: ['Bot', 'bot'],
  yetki: ['Yetki', 'crown'],
  sunucu: ['Sunucu', 'settings'],
};

// Guard ayarlarini sadece sunucu sahibi ve config'deki bot sahipleri degistirebilir.
const canManage = (member) => isOwner(member.id) || member.id === member.guild.ownerId;

const button = (id, label, emoji, style = ButtonStyle.Secondary) =>
  withEmoji(new ButtonBuilder().setCustomId(`guard:${id}`).setLabel(label).setStyle(style), emoji);

async function panel(guild: any, s: any, note?: string) {
  const wl = setup.settings(guild.id);
  const guardButtons = Object.entries(GUARD_UI).map(([k, [label, emoji]]) =>
    button(`g:${k}`, label, emoji, s.guards[k] ? ButtonStyle.Success : ButtonStyle.Secondary),
  );
  const keys = Object.keys(GUARDS);
  const onCount = keys.filter((k) => s.guards[k]).length;
  const half = Math.ceil(keys.length / 2);
  const toggle = (k) => ({ type: 'toggle', icon: GUARD_UI[k][1], label: GUARDS[k].replace(/\s*\(.*\)/, ''), sub: GUARD_HINT[k], on: s.enabled && s.guards[k] });
  const sys = s.enabled ? C.green : C.rose;

  return canvasCard(
    {
      title: 'Guard Paneli',
      chip: s.enabled ? 'Koruma Aktif' : 'Koruma Kapalı',
      chipColor: sys,
      statusColor: sys,
      avatar: guild.iconURL({ extension: 'png', size: 256 }),
      avatarIcon: 'guard',
      meta: [guild.name, `Açık koruma: ${onCount}/${keys.length}`],
      badge: { top: s.punishment === 'ban' ? 'YAPTIRIM: BAN' : 'YAPTIRIM: ROL AL', bottom: `${wl.whitelistUsers.length} üye • ${wl.whitelistRoles.length} rol güvenli`, color: C.amber },
      engine: 'Mini Guard Engine',
      accent: s.enabled ? C.violet : C.rose,
      columns: [
        {
          title: 'Sistem Durumu',
          icon: 'guard',
          color: sys,
          blocks: [
            { type: 'hero', label: 'Guard Sistemi', value: s.enabled ? 'AÇIK' : 'KAPALI', sub: s.enabled ? 'Sunucu korunuyor' : 'Hiçbir işlem engellenmiyor', color: sys, gauge: onCount / keys.length, gaugeLabel: `${onCount}/${keys.length}` },
            { type: 'kv', icon: 'lock', label: 'Yaptırım', value: s.punishment === 'ban' ? 'Sunucudan yasakla' : 'Rollerini al' },
            { type: 'kv', icon: 'user', label: 'Güvenli üye', value: String(wl.whitelistUsers.length) },
            { type: 'kv', icon: 'role', label: 'Güvenli rol', value: String(wl.whitelistRoles.length) },
            { type: 'kv', icon: 'crown', label: 'Rol iadesi bekleyen', value: String(Object.keys(s.strippedRoles ?? {}).length) },
            { type: 'summary', label: 'Koruma Oranı', value: `%${Math.round((onCount / keys.length) * 100)}`, color: sys },
          ],
        },
        { title: 'Korumalar', icon: 'lock', color: C.cyan, tag: `${onCount} AÇIK`, blocks: keys.slice(0, half).map(toggle) },
        { title: 'Korumalar', icon: 'settings', color: C.blue, blocks: keys.slice(half).map(toggle) },
      ],
    },
    {
      name: 'guard',
      sections: note ? [note] : [],
      rows: [
        new ActionRowBuilder().addComponents(guardButtons.slice(0, 4)),
        new ActionRowBuilder().addComponents(guardButtons.slice(4)),
        new ActionRowBuilder().addComponents(
          button('sys', s.enabled ? "Guard'ı Kapat" : "Guard'ı Aç", s.enabled ? 'no' : 'yes', s.enabled ? ButtonStyle.Danger : ButtonStyle.Success),
          button('punish', s.punishment === 'ban' ? 'Yaptırım: Ban' : 'Yaptırım: Rol Al', 'ban', ButtonStyle.Primary),
          button('wl', 'Whitelist', 'user'),
          button('refresh', 'Yenile', 'arrow'),
        ),
      ],
      footer: 'Sunucu sahibi, bot sahipleri ve botun kendisi her zaman güvenlidir. • .guard rolver @üye',
    },
  );
}

function whitelistView(guildId: string, note?: string) {
  const { whitelistUsers, whitelistRoles } = setup.settings(guildId);
  const users = new UserSelectMenuBuilder().setCustomId('guard:wlusers').setPlaceholder('Güvenli üyeler (boş = temizle)').setMinValues(0).setMaxValues(25);
  if (whitelistUsers.length) users.setDefaultUsers(whitelistUsers.slice(0, 25));
  const roles = new RoleSelectMenuBuilder().setCustomId('guard:wlroles').setPlaceholder('Güvenli roller (boş = temizle)').setMinValues(0).setMaxValues(25);
  if (whitelistRoles.length) roles.setDefaultRoles(whitelistRoles.slice(0, 25));

  return card({
    emoji: 'user',
    title: 'Guard • Whitelist',
    description: 'Seçtiğin üyelerin ve rollere sahip olanların işlemlerine guard karışmaz.',
    sections: note ? [note] : [],
    rows: [new ActionRowBuilder().addComponents(users), new ActionRowBuilder().addComponents(roles)],
    ephemeral: true,
  });
}

export default {
  name: 'guard',
  aliases: ['koruma'],
  customIdPrefix: 'guard',

  async execute({ client, message, args, managers }) {
    if (!canManage(message.member)) return reply(message, 'danger', 'Guard ayarlarını sadece sunucu sahibi ve bot sahipleri değiştirebilir.');
    const g = managers.guard;
    const s = g.get(message.guild.id);
    const first = args[0]?.toLowerCase();

    // .guard wl ... → .whitelist komutu
    if (first === 'wl' || first === 'whitelist') {
      return (whitelist as any).default.execute({ client, message, args: args.slice(1), managers });
    }

    // Guard'in aldigi rolleri geri verir
    if (first === 'rolver') {
      const member = await resolveMember(message.guild, args[1]);
      const record = member && s.strippedRoles[member.id];
      if (!record) return reply(message, 'warning', 'Bu üye için kayıtlı alınmış rol bulunamadı.');
      const roles = record.roleIds.filter((id) => message.guild.roles.cache.has(id));
      await member.roles.add(roles, `Guard rolleri geri verildi (${message.author.tag})`).catch(() => null);
      delete s.strippedRoles[member.id];
      g.save();
      return reply(message, 'success', `${member} üyesine ${roles.length} rol geri verildi.`);
    }

    return message.reply({ ...(await panel(message.guild, s)), allowedMentions: { parse: [] } });
  },

  async handleInteraction({ interaction, managers }) {
    if (!canManage(interaction.member)) {
      return interaction.reply(notice('danger', 'Guard ayarlarını sadece sunucu sahibi ve bot sahipleri değiştirebilir.', null, { ephemeral: true }));
    }
    const g = managers.guard;
    const s = g.get(interaction.guild.id);
    const [, action, arg] = interaction.customId.split(':');
    const refresh = async (note?: string) => {
      await interaction.deferUpdate();
      return interaction.editReply(asEdit(await panel(interaction.guild, s, note)));
    };

    switch (action) {
      case 'g':
        s.guards[arg] = !s.guards[arg];
        g.save();
        return refresh(`${s.guards[arg] ? e('yes') : e('no')} **${GUARDS[arg]}** ${s.guards[arg] ? 'açıldı' : 'kapatıldı'}.`);
      case 'sys':
        s.enabled = !s.enabled;
        g.save();
        return refresh(`${s.enabled ? e('yes') : e('no')} Guard sistemi ${s.enabled ? 'açıldı' : 'kapatıldı'}.`);
      case 'punish':
        s.punishment = s.punishment === 'ban' ? 'rol' : 'ban';
        g.save();
        return refresh(`${e('ban')} Yaptırım: **${s.punishment === 'ban' ? 'Sunucudan yasakla' : 'Rollerini al'}**`);
      case 'refresh':
        return refresh();
      case 'wl':
        return interaction.reply(whitelistView(interaction.guild.id));
      case 'wlusers':
      case 'wlroles':
        setup.set(interaction.guild.id, action === 'wlusers' ? 'whitelistUsers' : 'whitelistRoles', interaction.values);
        return interaction.update(
          whitelistView(interaction.guild.id, `${e('yes')} ${action === 'wlusers' ? 'Güvenli üyeler' : 'Güvenli roller'} kaydedildi.`),
        );
      default:
        return null;
    }
  },
};
