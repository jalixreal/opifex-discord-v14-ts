import { ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { NO_MENTIONS, reply, resolveMember } from '../utils/helpers';
import { card, notice } from '../utils/ui';
import { e, buttonEmoji, withEmoji } from '../utils/emojis';

let renderShipCard = null;
try {
  ({ renderShipCard } = require('../services/shipCardService'));
} catch {
  console.warn('[SHIP] @napi-rs/canvas yuklenemedi, ship kart yerine yazi olarak gosterilecek.');
}

// Eski bottaki ship temalari
const THEMES = [
  { key: 'seker', label: 'Şeker', palette: { accent: '#ff6f9f', accentSoft: '#ffc5d9', accentWarm: '#ffd9e8', backgroundEnd: '#ffd9e9', backgroundStart: '#fff1f6', dot: '#f3a8be', glow: '#ffd3e2', heartBottom: '#ff5c97', heartRing: '#ffe7ef', heartTop: '#ff8eb5', paper: '#fffafc', paperEdge: '#f3d7e2', tape: '#f7dec9', textMuted: '#9c7183', textPrimary: '#704558' } },
  { key: 'kiraz', label: 'Kiraz', palette: { accent: '#ff5577', accentSoft: '#ffbac8', accentWarm: '#ffdce3', backgroundEnd: '#ffd7de', backgroundStart: '#fff3f5', dot: '#f4a7b5', glow: '#ffd4db', heartBottom: '#ff4b73', heartRing: '#ffe6eb', heartTop: '#ff7c9c', paper: '#fffafc', paperEdge: '#f0d4dc', tape: '#ecd4bf', textMuted: '#946878', textPrimary: '#6c3d50' } },
  { key: 'bulut', label: 'Bulut', palette: { accent: '#ff7ba8', accentSoft: '#ffd0e1', accentWarm: '#ffe5ee', backgroundEnd: '#ffe0ef', backgroundStart: '#fff7fb', dot: '#efbfd0', glow: '#ffe6f1', heartBottom: '#ff6b9c', heartRing: '#fff0f6', heartTop: '#ff9ec0', paper: '#ffffff', paperEdge: '#f0dde6', tape: '#f7e0cf', textMuted: '#9a7987', textPrimary: '#6b4e5c' } },
  { key: 'gece', label: 'Gece', palette: { accent: '#ff78a5', accentSoft: '#ffc3d7', accentWarm: '#ffd5e2', backgroundEnd: '#f4d5ef', backgroundStart: '#fef4fb', dot: '#e6aac7', glow: '#f7d8ea', heartBottom: '#ff6497', heartRing: '#ffe8f1', heartTop: '#ff90b8', paper: '#fff9fc', paperEdge: '#ead2df', tape: '#f0d7c2', textMuted: '#8e6d7d', textPrimary: '#623f52' } },
];

const PROMPTS = {
  high: ['Çiğköfte & milkshake yapalım mı?', 'Geceye minik bir date enerjisi sızmış.', 'Bu enerjiyle reels bile patlatırsınız.', 'Kahve masası için bahane çıkmış gibi.'],
  mid: ['Bir iki mesajla bu iş tatlıya bağlanır.', 'Ufak bir sohbetle kimya toparlanabilir.', 'Bir adım gelirse ritim baya değişir.', 'Bu ikili biraz ısınınca güzel akar.'],
  low: ['Bugün frekans zorlanmış ama şans bitmez.', 'Biraz daha zaman verip tekrar deneyin.', 'Bu tur için kalpler ayrı tempo tutmuş.', 'Ritim oturursa tablo bir anda değişebilir.'],
};

function hash(text) {
  let h = 0;
  for (const ch of String(text)) h = ((h << 5) - h + ch.charCodeAt(0)) | 0;
  return Math.abs(h);
}
const pick = (list, seed) => list[hash(seed) % list.length];
const nameOf = (m) => m.displayName ?? m.user.globalName ?? m.user.username;

// Ayni ikili icin skor gun boyunca sabit kalir, ertesi gun degisir.
function getScore(a, b) {
  if (a.id === b.id) return 100;
  const day = new Date().toISOString().slice(0, 10);
  return 25 + (hash(`${[a.id, b.id].sort().join(':')}:${day}`) % 76);
}

function getMood(score, self) {
  if (self) return { statusText: 'Tek başına bile tam uyum', subtitle: 'Bugün özgüven tavan.', footerText: 'Kendinle aran baya iyi gözüküyor.', heartColor: '#ff7c9a' };
  if (score >= 90) return { statusText: 'Mükemmel eşleşme', subtitle: 'Kimya resmen tavanı delmiş.', footerText: 'Bu ikiliyi ayırmak zor.', heartColor: '#ff7c9a' };
  if (score >= 75) return { statusText: 'Kıvılcım ciddi ciddi var', subtitle: 'Akan bir enerji yakalandı.', footerText: 'Biraz sohbetle olay ciddileşir.', heartColor: '#ff9a78' };
  if (score >= 55) return { statusText: 'Şansı olan bir ikili', subtitle: 'Birbirinizi biraz daha zorlayın.', footerText: 'Doğru anda doğru mesaj yeterli.', heartColor: '#ffb86f' };
  if (score >= 35) return { statusText: 'Kararsız ama umut var', subtitle: 'Ritmi bulursanız toparlar.', footerText: 'Biraz daha emek lazım.', heartColor: '#91b7ff' };
  return { statusText: 'Bugün frekans tutmadı', subtitle: 'Belki sonraki deneme daha iyi gelir.', footerText: 'Şimdilik kalpler farklı frekansta.', heartColor: '#78a8ff' };
}

function shipName(left, right) {
  if (left.toLowerCase() === right.toLowerCase()) return `${left} Forever`.slice(0, 24);
  return `${left.slice(0, Math.max(2, Math.ceil(left.length / 2)))}${right.slice(Math.floor(right.length / 2))}`.slice(0, 24);
}

async function randomTarget(guild, requester) {
  await guild.members.fetch().catch(() => null);
  const online = guild.members.cache.filter((m) => !m.user.bot && m.id !== requester.id && m.presence && m.presence.status !== 'offline');
  const pool = online.size ? online : guild.members.cache.filter((m) => !m.user.bot && m.id !== requester.id);
  return pool.random() ?? null;
}

async function buildPayload(requester, target) {
  const score = getScore(requester, target);
  const mood = getMood(score, requester.id === target.id);
  const theme = pick(THEMES, `${requester.id}:${target.id}`);
  const tier = score >= 75 ? 'high' : score >= 50 ? 'mid' : 'low';
  const prompt = pick(PROMPTS[tier], `${theme.key}:${requester.id}:${target.id}`);
  const left = nameOf(requester);
  const right = nameOf(target);
  const filled = Math.round(score / 10);
  const bar = `\`${'▰'.repeat(filled)}${'▱'.repeat(10 - filled)}\``;

  const row = new ActionRowBuilder().addComponents(
    withEmoji(new ButtonBuilder().setCustomId(`ship:reroll:${requester.id}`).setLabel('Başka biriyle dene').setStyle(ButtonStyle.Secondary), 'dice'),
  );

  const base = {
    accent: Number.parseInt(theme.palette.accent.slice(1), 16),
    emoji: 'heart',
    title: `${shipName(left, right)} • Uyum Analizi`,
    description: `${e('user')} **${left}** ${e('heart')} **${right}**`,
    sections: [`## %${score}
${bar}
**${mood.statusText}**
-# ${prompt}`],
    rows: [row],
    footer: `Tema: ${theme.label} • Skor her gün yenilenir.`,
  };

  if (renderShipCard) {
    try {
      const buffer = await renderShipCard({
        ...mood,
        leftAvatarUrl: requester.displayAvatarURL({ extension: 'png', size: 512 }),
        rightAvatarUrl: target.displayAvatarURL({ extension: 'png', size: 512 }),
        leftName: left,
        rightName: right,
        score,
        shipName: shipName(left, right),
        theme,
        themeLabel: theme.label,
        isMarried: false,
      });
      // Kart resmi zaten skoru gosterdigi icin yazi kismi kisaltilir
      return {
        ...card({ ...base, sections: [`**${mood.statusText}**
-# ${prompt}`], image: 'attachment://ship.png' }),
        files: [new AttachmentBuilder(buffer, { name: 'ship.png' })],
      };
    } catch (error) {
      console.error('[SHIP_KART]', error);
    }
  }
  return card(base);
}

export default {
  name: 'ship',
  aliases: ['uyum', 'ask'],
  customIdPrefix: 'ship',
  async execute({ message, args }) {
    const requester = message.member;
    let target = args[0] ? await resolveMember(message.guild, args[0]) : null;
    if (args[0] && !target) return reply(message, 'warning', 'Üye bulunamadı. Kullanım: `.ship [@üye]`');
    target ??= await randomTarget(message.guild, requester);
    if (!target) return reply(message, 'warning', 'Eşleştirilecek kimse bulunamadı.');

    await message.channel.sendTyping().catch(() => null);
    return message.reply({ ...(await buildPayload(requester, target)), allowedMentions: NO_MENTIONS });
  },
  async handleInteraction({ interaction }) {
    if (!interaction.isButton()) return;
    const ownerId = interaction.customId.split(':')[2];
    if (interaction.user.id !== ownerId) {
      return interaction.reply(notice('warning', 'Bu butonu sadece komutu kullanan kişi kullanabilir.', null, { ephemeral: true }));
    }
    await interaction.deferUpdate();
    const requester = await interaction.guild.members.fetch(ownerId);
    const target = await randomTarget(interaction.guild, requester);
    if (!target) return;
    const payload: any = await buildPayload(requester, target);
    return interaction.editReply({ ...payload, files: payload.files ?? [], attachments: [] });
  },
};
