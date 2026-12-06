import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { NO_MENTIONS } from '../utils/helpers';
import { withEmoji } from '../utils/emojis';
import { voiceText } from '../services/statsManager';
import { COLORS as C, asEdit, canvasCard, fmt } from '../utils/canvas';

const LIMIT = 8;
const RANK_COLORS = [C.amber, C.text, '#c9a27e']; // altin, gumus, bronz

async function build(guild, managers, weekly) {
  const st = managers.stats;
  const voiceKey = weekly ? 'weekVoiceMs' : 'voiceMs';
  const msgKey = weekly ? 'weekMessages' : 'messages';
  const name = (id) => guild.members.cache.get(id)?.displayName ?? guild.client.users.cache.get(id)?.username ?? 'Ayrılmış üye';

  const rows = (list, key, format, other) =>
    list.length
      ? list.map((u, i) => ({
          type: 'stat',
          dot: true,
          color: RANK_COLORS[i] ?? C.slate,
          label: `#${i + 1}  ${name(u.id)}`,
          sub: other(u),
          value: format(u[key]),
        }))
      : [{ type: 'text', text: 'Henüz kayıt yok.' }];

  const voice = st.top(guild.id, voiceKey, LIMIT);
  const msgs = st.top(guild.id, msgKey, LIMIT);
  const totalVoice = st.top(guild.id, voiceKey, Infinity).reduce((s, u) => s + u[voiceKey], 0);
  const totalMsg = st.top(guild.id, msgKey, Infinity).reduce((s, u) => s + u[msgKey], 0);

  const toggle = new ActionRowBuilder().addComponents(
    withEmoji(new ButtonBuilder().setCustomId('top:week').setLabel('Bu Hafta').setStyle(weekly ? ButtonStyle.Primary : ButtonStyle.Secondary), 'time'),
    withEmoji(new ButtonBuilder().setCustomId('top:all').setLabel('Tüm Zamanlar').setStyle(weekly ? ButtonStyle.Secondary : ButtonStyle.Primary), 'stats'),
  );

  return canvasCard(
    {
      title: 'Sıralama',
      chip: weekly ? 'Bu Hafta' : 'Tüm Zamanlar',
      chipColor: C.text,
      avatar: guild.iconURL({ extension: 'png', size: 256 }),
      avatarIcon: 'crown',
      meta: [guild.name, weekly ? 'Pazartesi 00:00 itibarıyla' : 'Bot kurulduğundan beri'],
      badge: { top: voiceText(totalVoice), bottom: `${fmt(totalMsg)} mesaj toplam` },
      engine: 'Mini Stats Engine',
      width: 1100,
      columns: [
        { title: 'Ses Sıralaması', icon: 'voice', color: C.violet, blocks: rows(voice, voiceKey, voiceText, (u) => `${fmt(u[msgKey])} mesaj`) },
        { title: 'Mesaj Sıralaması', icon: 'channel', color: C.cyan, blocks: rows(msgs, msgKey, fmt, (u) => `${voiceText(u[voiceKey])} ses`) },
      ],
    },
    { name: 'top', rows: [toggle] },
  );
}

export default {
  name: 'top',
  aliases: ['sıralama', 'siralama', 'lb'],
  customIdPrefix: 'top',
  async execute({ message, args, managers }) {
    const weekly = ['hafta', 'haftalık', 'haftalik', 'week'].includes(args[0]?.toLowerCase());
    return message.reply({ ...(await build(message.guild, managers, weekly)), allowedMentions: NO_MENTIONS });
  },
  async handleInteraction({ interaction, managers }) {
    if (!interaction.isButton()) return;
    await interaction.deferUpdate();
    const weekly = interaction.customId === 'top:week';
    return interaction.editReply(asEdit(await build(interaction.guild, managers, weekly)));
  },
};
