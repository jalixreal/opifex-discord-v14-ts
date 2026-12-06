import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ChannelType,
  ModalBuilder,
  RoleSelectMenuBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { FILTERS, normalizeText } from '../services/automodManager';
import { isAdmin, reply } from '../utils/helpers';
import { card, notice } from '../utils/ui';
import { e, buttonEmoji, withEmoji } from '../utils/emojis';
import { COLORS as C, asEdit, canvasCard } from '../utils/canvas';

// Filtre butonlarinin kisa adlari ve emojileri
const FILTER_UI = {
  kufur: ['Küfür', 'warn'],
  link: ['Link', 'invite'],
  davet: ['Davet', 'invite'],
  caps: ['Caps', 'edit'],
  flood: ['Flood', 'time'],
  tekrar: ['Tekrar', 'reason'],
  etiket: ['Etiket', 'user'],
  satir: ['Satır', 'channel'],
  kelime: ['Kelime', 'lock'],
};

const NUMBER_SETTINGS = {
  capsPercent: ['Büyük harf yüzdesi', 10, 100],
  floodCount: ['Flood mesaj sayısı', 2, 50],
  floodSeconds: ['Flood süresi (saniye)', 2, 120],
  repeatCount: ['Tekrar sınırı', 2, 20],
  maxMentions: ['Etiket sınırı', 1, 50],
  maxLines: ['Satır sınırı', 2, 100],
  autoTimeoutAfter: ['Oto. timeout ihlal sayısı (0 = kapalı)', 0, 50],
  autoTimeoutMinutes: ['Oto. timeout süresi (dakika)', 1, 1440],
};

const button = (id, label, emoji, style = ButtonStyle.Secondary) =>
  withEmoji(new ButtonBuilder().setCustomId(`automod:${id}`).setLabel(label).setStyle(style), emoji);

async function panel(guild: any, s: any, note?: string) {
  const filterButtons = Object.entries(FILTER_UI).map(([key, [label, emoji]]) =>
    button(`f:${key}`, label, emoji, s.filters[key] ? ButtonStyle.Success : ButtonStyle.Secondary),
  );
  const allOn = Object.values(s.filters).every(Boolean);
  filterButtons.push(button('all', allOn ? 'Hepsini Kapat' : 'Hepsini Aç', allOn ? 'no' : 'yes', allOn ? ButtonStyle.Danger : ButtonStyle.Primary));

  const numberMenu = new StringSelectMenuBuilder()
    .setCustomId('automod:num')
    .setPlaceholder('Sayısal bir ayarı değiştir')
    .addOptions(
      (Object.entries(NUMBER_SETTINGS) as [string, [string, number, number]][]).map(([key, [label, min, max]]) => ({
        label: String(label),
        value: key,
        description: `Şu an: ${s[key]} • ${min}-${max} arası`,
        emoji: buttonEmoji('settings'),
      })),
    );

  const hints = {
    kufur: 'Hazır küfür listesi',
    link: `${s.allowedDomains.length} izinli site hariç`,
    davet: 'discord.gg davet linkleri',
    caps: `%${s.capsPercent} üstü büyük harf`,
    flood: `${s.floodSeconds} sn içinde ${s.floodCount} mesaj`,
    tekrar: `${s.repeatCount} kez aynı mesaj`,
    etiket: `${s.maxMentions}+ etiket`,
    satir: `${s.maxLines}+ satır`,
    kelime: `${s.bannedWords.length} yasaklı kelime`,
  };
  const keys = Object.keys(FILTERS);
  const onCount = keys.filter((k) => s.filters[k]).length;
  const toggle = (k) => ({ type: 'toggle', icon: FILTER_UI[k][1], label: FILTERS[k], sub: hints[k], on: s.enabled && s.filters[k] });
  const sys = s.enabled ? C.green : C.rose;
  const names = (ids, get) => ids.map(get).filter(Boolean);
  const channels = names(s.ignoredChannelIds, (id) => guild.channels.cache.get(id)?.name);
  const roles = names(s.ignoredRoleIds, (id) => guild.roles.cache.get(id)?.name);

  return canvasCard(
    {
      title: 'Automod Paneli',
      chip: s.enabled ? 'Filtreler Devrede' : 'Sistem Kapalı',
      chipColor: sys,
      statusColor: sys,
      avatar: guild.iconURL({ extension: 'png', size: 256 }),
      avatarIcon: 'guard',
      meta: [guild.name, `Açık filtre: ${onCount}/${keys.length}`],
      badge: { top: `${onCount}/${keys.length} FİLTRE`, bottom: s.autoTimeoutAfter ? `${s.autoTimeoutAfter} ihlalde ${s.autoTimeoutMinutes} dk timeout` : 'Oto. timeout kapalı', color: C.orange },
      engine: 'Mini Automod Engine',
      accent: s.enabled ? C.blue : C.rose,
      columns: [
        {
          title: 'Sistem & Limitler',
          icon: 'settings',
          color: sys,
          blocks: [
            { type: 'hero', label: 'Automod Sistemi', value: s.enabled ? 'AÇIK' : 'KAPALI', sub: s.enabled ? 'Mesajlar denetleniyor' : 'Hiçbir mesaj silinmiyor', color: sys, gauge: onCount / keys.length, gaugeLabel: `${onCount}/${keys.length}` },
            {
              type: 'list',
              title: 'Sayısal Ayarlar',
              color: C.cyan,
              items: (Object.entries(NUMBER_SETTINGS) as [string, [string, number, number]][]).map(([key, [label]]) => [String(label).replace(/\s*\(.*\)/, ''), String(s[key])]),
            },
          ],
        },
        { title: 'Filtreler', icon: 'guard', color: C.cyan, tag: `${onCount} AÇIK`, blocks: keys.slice(0, 5).map(toggle) },
        {
          title: 'Filtreler',
          icon: 'lock',
          color: C.violet,
          blocks: [
            ...keys.slice(5).map(toggle),
            {
              type: 'list',
              title: 'Muafiyetler',
              color: C.pink,
              items: [
                ['Muaf kanal', channels.length ? clipList(channels, '#') : 'yok'],
                ['Muaf rol', roles.length ? clipList(roles, '@') : 'yok'],
                ['İzinli site', s.allowedDomains.length ? clipList(s.allowedDomains) : 'yok'],
              ],
            },
          ],
        },
      ],
    },
    {
      name: 'automod',
      sections: note ? [note] : [],
      rows: [
        new ActionRowBuilder().addComponents(filterButtons.slice(0, 5)),
        new ActionRowBuilder().addComponents(filterButtons.slice(5, 10)),
        new ActionRowBuilder().addComponents(numberMenu),
        new ActionRowBuilder().addComponents(
          button('sys', s.enabled ? 'Sistemi Kapat' : 'Sistemi Aç', s.enabled ? 'no' : 'yes', s.enabled ? ButtonStyle.Danger : ButtonStyle.Success),
          button('words', 'Yasaklı Kelimeler', 'lock'),
          button('sites', 'İzinli Siteler', 'invite'),
          button('exempt', 'Muaf Kanal/Rol', 'role'),
          button('refresh', 'Yenile', 'arrow', ButtonStyle.Primary),
        ),
      ],
      footer: "Yeşil = açık, gri = kapalı. Mesajları Yönet yetkisi olanlar automod'dan muaftır.",
    },
  );
}

// "a, b +3" seklinde kisa liste
function clipList(list, prefix = '') {
  const shown = list.slice(0, 2).map((x) => `${prefix}${x}`).join(', ');
  return list.length > 2 ? `${shown} +${list.length - 2}` : shown;
}

function exemptView(s: any, note?: string) {
  const channels = new ChannelSelectMenuBuilder()
    .setCustomId('automod:exch')
    .setPlaceholder('Muaf kanallar (boş bırakırsan temizlenir)')
    .setChannelTypes([ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildCategory, ChannelType.GuildVoice])
    .setMinValues(0)
    .setMaxValues(25);
  if (s.ignoredChannelIds.length) channels.setDefaultChannels(s.ignoredChannelIds.slice(0, 25));

  const roles = new RoleSelectMenuBuilder()
    .setCustomId('automod:exrole')
    .setPlaceholder('Muaf roller (boş bırakırsan temizlenir)')
    .setMinValues(0)
    .setMaxValues(25);
  if (s.ignoredRoleIds.length) roles.setDefaultRoles(s.ignoredRoleIds.slice(0, 25));

  return card({
    emoji: 'role',
    title: 'Automod • Muaf Kanal ve Roller',
    description: 'Seçtiğin kanallarda ve rollere sahip üyelerde automod çalışmaz. Kategori seçersen içindeki tüm kanallar muaf olur.',
    sections: note ? [note] : [],
    rows: [new ActionRowBuilder().addComponents(channels), new ActionRowBuilder().addComponents(roles)],
    ephemeral: true,
  });
}

function textModal(id, title, label, value, placeholder) {
  const input = new TextInputBuilder()
    .setCustomId('value')
    .setLabel(label)
    .setStyle(TextInputStyle.Paragraph)
    .setRequired(false)
    .setMaxLength(4000)
    .setPlaceholder(placeholder);
  if (value) input.setValue(value.slice(0, 4000));
  return new ModalBuilder().setCustomId(`automod:modal:${id}`).setTitle(title).addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(input));
}

const splitList = (text) => String(text ?? '').split(/[\n,]+/).map((x) => x.trim()).filter(Boolean);

export default {
  name: 'automod',
  aliases: ['otomod'],
  customIdPrefix: 'automod',

  async execute({ message, managers }) {
    if (!isAdmin(message.member)) return reply(message, 'danger', 'Automod panelini sadece yöneticiler kullanabilir.');
    const s = managers.automod.get(message.guild.id);
    return message.reply({ ...(await panel(message.guild, s)), allowedMentions: { parse: [] } });
  },

  async handleInteraction({ interaction, managers }) {
    if (!isAdmin(interaction.member)) {
      return interaction.reply(notice('danger', 'Automod panelini sadece yöneticiler kullanabilir.', null, { ephemeral: true }));
    }
    const am = managers.automod;
    const s = am.get(interaction.guild.id);
    const [, action, arg, extra] = interaction.customId.split(':');
    const refresh = async (note?: string) => {
      await interaction.deferUpdate();
      return interaction.editReply(asEdit(await panel(interaction.guild, s, note)));
    };

    switch (action) {
      case 'f':
        s.filters[arg] = !s.filters[arg];
        am.save();
        return refresh(`${s.filters[arg] ? e('yes') : e('no')} **${FILTERS[arg]}** ${s.filters[arg] ? 'açıldı' : 'kapatıldı'}.`);

      case 'all': {
        const turnOn = !Object.values(s.filters).every(Boolean);
        for (const key of Object.keys(FILTERS)) s.filters[key] = turnOn;
        am.save();
        return refresh(`${turnOn ? e('yes') : e('no')} Tüm filtreler ${turnOn ? 'açıldı' : 'kapatıldı'}.`);
      }

      case 'sys':
        s.enabled = !s.enabled;
        am.save();
        return refresh(`${s.enabled ? e('yes') : e('no')} Automod sistemi ${s.enabled ? 'açıldı' : 'kapatıldı'}.`);

      case 'refresh':
        return refresh();

      case 'num': {
        const key = interaction.values[0];
        const [label, min, max] = NUMBER_SETTINGS[key];
        const input = new TextInputBuilder()
          .setCustomId('value')
          .setLabel(`${label} (${min}-${max})`.slice(0, 45))
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
          .setMaxLength(4)
          .setValue(String(s[key]));
        return interaction.showModal(
          new ModalBuilder().setCustomId(`automod:modal:num:${key}`).setTitle('Automod Ayarı').addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(input)),
        );
      }

      case 'words':
        return interaction.showModal(
          textModal('words', 'Yasaklı Kelimeler', 'Kelimeler (virgül veya alt satırla ayır)', s.bannedWords.join(', '), 'örnek: kelime1, kelime2'),
        );

      case 'sites':
        return interaction.showModal(
          textModal('sites', 'İzinli Siteler', 'Link filtresinin izin verdiği siteler', s.allowedDomains.join(', '), 'örnek: youtube.com, spotify.com'),
        );

      case 'exempt':
        return interaction.reply(exemptView(s));

      case 'exch':
      case 'exrole': {
        const field = action === 'exch' ? 'ignoredChannelIds' : 'ignoredRoleIds';
        s[field] = interaction.values;
        am.save();
        return interaction.update(exemptView(s, `${e('yes')} ${action === 'exch' ? 'Muaf kanallar' : 'Muaf roller'} kaydedildi. Ana paneli güncellemek için **Yenile**'ye bas.`));
      }

      case 'modal': {
        const value = interaction.fields.getTextInputValue('value');
        if (arg === 'num') {
          const [label, min, max] = NUMBER_SETTINGS[extra];
          const number = Number.parseInt(value, 10);
          if (Number.isNaN(number) || number < min || number > max) {
            return interaction.reply(notice('warning', `${label} ${min} ile ${max} arasında olmalı.`, null, { ephemeral: true }));
          }
          s[extra] = number;
          am.save();
          return refresh(`${e('yes')} **${label}** → \`${number}\``);
        }
        if (arg === 'words') {
          s.bannedWords = [...new Set(splitList(value).map(normalizeText).filter(Boolean))].slice(0, 200);
          am.save();
          return refresh(`${e('yes')} Yasaklı kelime listesi güncellendi (${s.bannedWords.length} kelime).`);
        }
        if (arg === 'sites') {
          s.allowedDomains = [
            ...new Set(
              splitList(value)
                .map((d) => d.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0])
                .filter((d) => d.includes('.')),
            ),
          ].slice(0, 50);
          am.save();
          return refresh(`${e('yes')} İzinli siteler güncellendi.`);
        }
        return null;
      }

      default:
        return null;
    }
  },
};
