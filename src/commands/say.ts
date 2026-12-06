import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, MessageFlags } from 'discord.js';
import { config } from '../config';
import * as setup from '../services/setupManager';
import { NO_MENTIONS, isStaff, reply } from '../utils/helpers';
import { withEmoji } from '../utils/emojis';
import { COLORS as C, asEdit, canvasCard, dateTR, fmt, pctText } from '../utils/canvas';

const REGION = { tr: 'TR', 'en-US': 'US', 'en-GB': 'UK', de: 'DE' };

// Sunucu istatistiklerini toplar.
function collectStats(guild) {
  const total = guild.memberCount ?? guild.members.cache.size;
  const bots = guild.members.cache.filter((m) => m.user.bot).size;
  const createId = setup.get(guild.id, 'roomCreate');
  const roomCategoryId = createId ? guild.channels.cache.get(createId)?.parentId ?? null : null;

  const s: Record<string, any> = {
    total, bots, humans: Math.max(0, total - bots),
    online: 0, idle: 0, dnd: 0, mobile: 0, desktop: 0, web: 0, onlineHumans: 0,
    voice: 0, voiceBots: 0, voiceChannels: 0, privateRooms: 0, normalRooms: 0,
    micOpen: 0, micClosed: 0, deaf: 0, streaming: 0, camera: 0, afk: 0, topChannels: [],
  };

  // Durum ve platform dagilimi (Presence intent gerekir)
  for (const p of guild.presences.cache.values()) {
    if (!p.status || p.status === 'offline' || p.status === 'invisible') continue;
    if (p.status === 'online') s.online++;
    else if (p.status === 'idle') s.idle++;
    else if (p.status === 'dnd') s.dnd++;
    if (!p.user?.bot && !guild.members.cache.get(p.userId)?.user.bot) s.onlineHumans++;
    const cs = p.clientStatus ?? {};
    if (cs.mobile) s.mobile++;
    if (cs.desktop) s.desktop++;
    if (cs.web) s.web++;
  }
  s.active = s.online + s.idle + s.dnd || (guild.approximatePresenceCount ?? 0);
  s.offline = Math.max(0, total - s.active);

  const channelCounts = new Map();
  for (const state of guild.voiceStates.cache.values()) {
    if (!state.channelId) continue;
    if (state.member?.user.bot) {
      s.voiceBots++;
      continue;
    }
    s.voice++;
    channelCounts.set(state.channelId, (channelCounts.get(state.channelId) ?? 0) + 1);
    const channel = guild.channels.cache.get(state.channelId);
    if (roomCategoryId && channel?.parentId === roomCategoryId && channel.id !== createId) s.privateRooms++;
    else s.normalRooms++;
    if (state.channelId === guild.afkChannelId) s.afk++;
    if (state.selfMute || state.serverMute || state.selfDeaf || state.serverDeaf) s.micClosed++;
    else s.micOpen++;
    if (state.selfDeaf || state.serverDeaf) s.deaf++;
    if (state.streaming) s.streaming++;
    if (state.selfVideo) s.camera++;
  }
  s.voiceChannels = channelCounts.size;
  s.topChannels = [...channelCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([id, n]) => [guild.channels.cache.get(id)?.name ?? 'Bilinmeyen', `${n} kişi`]);

  s.tagged = 0;
  for (const m of guild.members.cache.values()) {
    const pg = m.user.primaryGuild;
    if (m.user.bot || !pg?.identityEnabled) continue;
    if (pg.identityGuildId === guild.id || (config.say.serverTag && pg.tag?.toLowerCase() === config.say.serverTag)) s.tagged++;
  }

  const ch = guild.channels.cache;
  s.channels = ch.filter((c) => c.type !== ChannelType.GuildCategory && !c.isThread()).size;
  s.textChannels = ch.filter((c) => c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement).size;
  s.voiceChannelTotal = ch.filter((c) => c.type === ChannelType.GuildVoice || c.type === ChannelType.GuildStageVoice).size;
  s.categories = ch.filter((c) => c.type === ChannelType.GuildCategory).size;
  s.roles = Math.max(0, guild.roles.cache.size - 1);
  s.emojis = guild.emojis.cache.size;
  s.stickers = guild.stickers?.cache.size ?? 0;
  s.boosts = guild.premiumSubscriptionCount ?? 0;
  s.tier = guild.premiumTier ?? 0;
  return s;
}

function header(guild, s, chip) {
  return {
    title: guild.name,
    chip,
    avatar: guild.iconURL({ extension: 'png', size: 256 }),
    meta: [`Kuruluş: ${dateTR(guild.createdTimestamp)}`, `Bölge: ${REGION[guild.preferredLocale] ?? guild.preferredLocale?.toUpperCase() ?? 'TR'}`, `ID: ${guild.id}`],
    badge: { top: `SEVİYE ${s.tier}`, bottom: `${fmt(s.boosts)} Takviye (Boost)`, color: C.pink },
    engine: 'Mini Stats Engine',
  };
}

function mainSpec(guild, s) {
  const platformTotal = s.mobile + s.desktop + s.web;
  const activeRate = pctText(s.active, s.total);
  const voiceRate = pctText(s.voice, s.total);
  return {
    ...header(guild, s, 'Canlı Sunucu Analizi'),
    columns: [
      {
        title: 'Üyelik Dağılımı',
        icon: 'user',
        color: C.violet,
        blocks: [
          {
            type: 'hero',
            label: 'Toplam Kayıtlı Üye',
            value: fmt(s.total),
            sub: `İnsan: ${fmt(s.humans)} (${pctText(s.humans, s.total)})  •  Bot: ${fmt(s.bots)}`,
            progress: s.total ? s.humans / s.total : 0,
            gauge: s.total ? s.active / s.total : 0,
            gaugeLabel: activeRate,
          },
          { type: 'stat', dot: true, color: C.green, label: 'Çevrimiçi', sub: 'Aktif', value: fmt(s.online), pct: pctText(s.online, s.total) },
          { type: 'stat', dot: true, color: C.amber, label: 'Boşta (Idle)', sub: 'Uzakta', value: fmt(s.idle), pct: pctText(s.idle, s.total) },
          { type: 'stat', dot: true, color: C.rose, label: 'Rahatsız Etmeyin', sub: 'Meşgul', value: fmt(s.dnd), pct: pctText(s.dnd, s.total) },
          { type: 'stat', dot: true, color: C.slate, label: 'Çevrimdışı', sub: 'Kapalı', value: fmt(s.offline), pct: pctText(s.offline, s.total) },
          { type: 'summary', label: 'Genel Aktiflik', value: `${activeRate} Çevrimiçi`, color: C.green },
        ],
      },
      {
        title: 'Ses & Medya',
        icon: 'voice',
        color: C.cyan,
        tag: `+${fmt(s.voiceBots)} BOT`,
        blocks: [
          {
            type: 'hero',
            label: 'Sesteki Toplam Üye',
            value: fmt(s.voice),
            sub: `${fmt(s.voiceChannels)} aktif ses kanalında bağlı`,
            progress: s.total ? s.voice / s.total : 0,
            color: C.cyan,
            color2: C.violet,
          },
          {
            type: 'minis',
            items: [
              { label: 'Yayın', value: fmt(s.streaming), color: C.violet },
              { label: 'Kamera', value: fmt(s.camera), color: C.pink },
              { label: 'AFK', value: fmt(s.afk), color: C.slate },
            ],
          },
          { type: 'stat', icon: 'mic', color: C.green, label: 'Mikrofon Açık', sub: 'Konuşabilir durumda', value: fmt(s.micOpen) },
          { type: 'stat', icon: 'mute', color: C.rose, label: 'Susturulmuş / Sağır', sub: `Mikrofon kapalı • ${fmt(s.deaf)} sağır`, value: fmt(s.micClosed) },
          { type: 'summary', label: 'Ses Aktif Kullanımı', value: `${voiceRate} Ses Oranı`, color: C.cyan },
        ],
      },
      {
        title: 'Bağlantı Platformları',
        icon: 'stats',
        color: C.blue,
        blocks: [
          { type: 'stat', icon: 'user', color: C.green, label: 'Mobil Cihazlar', sub: 'iOS & Android Discord', value: fmt(s.mobile), pct: pctText(s.mobile, platformTotal), bar: platformTotal ? s.mobile / platformTotal : 0 },
          { type: 'stat', icon: 'settings', color: C.violet, label: 'Masaüstü Uygulaması', sub: 'Windows & macOS Client', value: fmt(s.desktop), pct: pctText(s.desktop, platformTotal), bar: platformTotal ? s.desktop / platformTotal : 0 },
          { type: 'stat', icon: 'invite', color: C.cyan, label: 'Web Tarayıcısı', sub: 'Chrome / Safari / Firefox', value: fmt(s.web), pct: pctText(s.web, platformTotal), bar: platformTotal ? s.web / platformTotal : 0 },
          {
            type: 'list',
            title: 'Topluluk Detayları',
            color: C.pink,
            items: [
              ['Taglı Üye Sayısı', fmt(s.tagged)],
              ['Çevrimiçi İnsan', fmt(s.onlineHumans)],
              ['Kanal / Rol', `${fmt(s.channels)} / ${fmt(s.roles)}`],
            ],
          },
        ],
      },
    ],
  };
}

function detailedSpec(guild, s) {
  return {
    ...header(guild, s, 'Detaylı Veri Dökümü'),
    accent: C.cyan,
    accent2: C.violet,
    columns: [
      {
        title: 'Ses Detayı',
        icon: 'voice',
        color: C.cyan,
        blocks: [
          { type: 'hero', label: 'Seslideki Üye', value: fmt(s.voice), sub: `+${fmt(s.voiceBots)} bot ayrıca bağlı`, gauge: s.voice ? s.micOpen / s.voice : 0, gaugeLabel: pctText(s.micOpen, s.voice), color: C.cyan },
          { type: 'stat', icon: 'channel', color: C.blue, label: 'Normal Odalar', sub: 'Genel ses kanalları', value: fmt(s.normalRooms), pct: pctText(s.normalRooms, s.voice) },
          { type: 'stat', icon: 'lock', color: C.violet, label: 'Özel Odalar', sub: 'Kişisel oda sistemi', value: fmt(s.privateRooms), pct: pctText(s.privateRooms, s.voice) },
          { type: 'stat', icon: 'unmute', color: C.rose, label: 'Sağırlaştırılmış', sub: 'Kulaklık kapalı', value: fmt(s.deaf) },
          { type: 'summary', label: 'Mikrofon Açık Oranı', value: pctText(s.micOpen, s.voice), color: C.green },
        ],
      },
      {
        title: 'En Kalabalık Kanallar',
        icon: 'stats',
        color: C.violet,
        blocks: [
          s.topChannels.length
            ? { type: 'list', title: 'Ses Kanalı Sıralaması', color: C.violet, items: s.topChannels }
            : { type: 'text', title: 'Ses Kanalı Sıralaması', text: 'Şu an sesli kanallarda kimse bulunmuyor.', color: C.violet },
          {
            type: 'minis',
            items: [
              { label: 'Yayın', value: fmt(s.streaming), color: C.violet },
              { label: 'Kamera', value: fmt(s.camera), color: C.pink },
            ],
          },
          { type: 'stat', icon: 'mic', color: C.green, label: 'Mikrofon Açık', sub: 'Aktif konuşan', value: fmt(s.micOpen) },
          { type: 'summary', label: 'Aktif Ses Kanalı', value: fmt(s.voiceChannels), color: C.violet },
        ],
      },
      {
        title: 'Sunucu Yapısı',
        icon: 'settings',
        color: C.pink,
        blocks: [
          { type: 'kv', icon: 'channel', label: 'Yazı Kanalı', value: fmt(s.textChannels) },
          { type: 'kv', icon: 'voice', label: 'Ses Kanalı', value: fmt(s.voiceChannelTotal) },
          { type: 'kv', icon: 'reason', label: 'Kategori', value: fmt(s.categories) },
          { type: 'kv', icon: 'role', label: 'Rol', value: fmt(s.roles) },
          { type: 'kv', icon: 'dice', label: 'Emoji / Çıkartma', value: `${fmt(s.emojis)} / ${fmt(s.stickers)}` },
          { type: 'kv', icon: 'crown', label: 'Taglı Üye', value: fmt(s.tagged) },
          { type: 'summary', label: 'Takviye Seviyesi', value: `Seviye ${s.tier}`, color: C.pink },
        ],
      },
    ],
  };
}

function buttons() {
  return new ActionRowBuilder().addComponents(
    withEmoji(new ButtonBuilder().setCustomId('say:detailed').setLabel('Detaylı Say').setStyle(ButtonStyle.Success), 'stats'),
    withEmoji(new ButtonBuilder().setCustomId('say:refresh').setLabel('Yenile').setStyle(ButtonStyle.Secondary), 'arrow'),
  );
}

const buildMain = (guild, s) => canvasCard(mainSpec(guild, s), { name: 'say', rows: [buttons()] });
const buildDetailed = (guild, s) => canvasCard(detailedSpec(guild, s), { name: 'say-detay', ephemeral: true });

async function freshStats(guild) {
  const [fresh] = await Promise.all([
    guild.fetch().catch(() => guild),
    guild.members.fetch({ withPresences: true }).catch(() => guild.members.fetch().catch(() => null)),
  ]);
  return { fresh, stats: collectStats(fresh) };
}

export default {
  name: 'say',
  aliases: ['sunucusay', 'sc'],
  customIdPrefix: 'say',
  collectStats,
  async execute({ message }) {
    if (!isStaff(message.member)) return reply(message, 'danger', 'Bu komutu sadece yetkililer kullanabilir.');
    await message.channel.sendTyping().catch(() => null);
    const { fresh, stats } = await freshStats(message.guild);
    return message.reply({ ...(await buildMain(fresh, stats)), allowedMentions: NO_MENTIONS });
  },
  async handleInteraction({ interaction }) {
    if (!interaction.isButton()) return;
    const action = interaction.customId.split(':')[1];

    if (action === 'refresh') {
      await interaction.deferUpdate();
      const { fresh, stats } = await freshStats(interaction.guild);
      return interaction.editReply(asEdit(await buildMain(fresh, stats)));
    }
    if (action === 'detailed') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const { fresh, stats } = await freshStats(interaction.guild);
      const { components, files } = await buildDetailed(fresh, stats);
      return interaction.editReply({ components, files, flags: MessageFlags.IsComponentsV2 });
    }
  },
};
