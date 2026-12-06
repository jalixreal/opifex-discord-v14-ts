import { NO_MENTIONS, reply, resolveMember } from '../utils/helpers';
import { voiceText } from '../services/statsManager';
import { COLORS as C, canvasCard, dateTR, fmt } from '../utils/canvas';

// Kanal haritasini [ad, deger] listesine cevirir
function topChannels(guild: any, map: Record<string, number>, format: (v: number) => string, limit = 4) {
  return Object.entries(map ?? {})
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .slice(0, limit)
    .map(([id, v]) => [guild.channels.cache.get(id)?.name ?? 'Silinmiş kanal', format(v)]);
}

const rankText = (r) => (r ? `#${r.rank} / ${r.total}` : '—');

export default {
  name: 'stat',
  aliases: ['stats', 'istatistik', 'me'],
  async execute({ message, args, managers }) {
    const member = args[0] ? await resolveMember(message.guild, args[0]) : message.member;
    if (!member) return reply(message, 'warning', 'Üye bulunamadı. Kullanım: `.stat [@üye]`');
    if (member.user.bot) return reply(message, 'warning', 'Botların istatistiği tutulmuyor.');

    const st = managers.stats;
    const gid = message.guild.id;
    const u = st.get(gid, member.id);
    const msgRank = st.rank(gid, member.id, 'messages');
    const voiceRank = st.rank(gid, member.id, 'voiceMs');
    const weekRank = st.rank(gid, member.id, 'weekVoiceMs');
    const textTop = topChannels(message.guild, u.textChannels, (n) => `${fmt(n)} mesaj`);
    const voiceTop = topChannels(message.guild, u.voiceChannels, voiceText);
    const inVoice = u.inVoice ? message.guild.channels.cache.get(u.inVoice)?.name : null;

    const payload = await canvasCard(
      {
        title: member.displayName,
        chip: 'Kullanıcı İstatistiği',
        chipColor: inVoice ? C.green : C.muted,
        statusColor: inVoice ? C.green : C.slate,
        avatar: member.displayAvatarURL({ extension: 'png', size: 256 }),
        avatarIcon: 'stats',
        meta: [`@${member.user.username}`, inVoice ? `Şu an seste: ${inVoice}` : 'Şu an seste değil'],
        badge: { top: `SES SIRASI ${voiceRank ? `#${voiceRank.rank}` : '—'}`, bottom: `Mesaj sırası: ${msgRank ? `#${msgRank.rank}` : '—'}` },
        engine: 'Mini Stats Engine',
        columns: [
          {
            title: 'Mesaj',
            icon: 'channel',
            color: C.violet,
            blocks: [
              { type: 'hero', label: 'Toplam Mesaj', value: fmt(u.messages), sub: `Bu hafta: ${fmt(u.weekMessages)} mesaj` },
              textTop.length
                ? { type: 'list', title: 'En Çok Yazdığı Kanallar', items: textTop }
                : { type: 'text', title: 'En Çok Yazdığı Kanallar', text: 'Henüz mesaj kaydı yok.' },
              { type: 'summary', label: 'Mesaj Sırası', value: rankText(msgRank), color: C.text },
            ],
          },
          {
            title: 'Ses',
            icon: 'voice',
            color: C.cyan,
            blocks: [
              { type: 'hero', label: 'Toplam Ses Süresi', value: voiceText(u.voiceMs), sub: `Bu hafta: ${voiceText(u.weekVoiceMs)}` },
              voiceTop.length
                ? { type: 'list', title: 'En Çok Durduğu Kanallar', items: voiceTop }
                : { type: 'text', title: 'En Çok Durduğu Kanallar', text: 'Henüz ses kaydı yok.' },
              { type: 'summary', label: 'Ses Sırası', value: rankText(voiceRank), color: C.text },
            ],
          },
          {
            title: 'Bu Hafta',
            icon: 'time',
            color: C.blue,
            blocks: [
              {
                type: 'minis',
                items: [
                  { label: 'Mesaj', value: fmt(u.weekMessages) },
                  { label: 'Ses', value: voiceText(u.weekVoiceMs) },
                ],
              },
              { type: 'kv', icon: 'stats', label: 'Haftalık ses sırası', value: rankText(weekRank) },
              { type: 'kv', icon: 'voice', label: 'Şu an seste', value: inVoice ?? 'Hayır' },
              { type: 'kv', icon: 'time', label: 'Son aktiflik', value: u.lastSeen ? dateTR(u.lastSeen) : '—' },
              { type: 'summary', label: 'Sıfırlanma', value: 'Pazartesi', color: C.muted },
            ],
          },
        ],
      },
      { name: 'stat' },
    );
    return message.reply({ ...payload, allowedMentions: NO_MENTIONS });
  },
};
