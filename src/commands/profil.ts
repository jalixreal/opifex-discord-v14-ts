import { NO_MENTIONS, reply, resolveMember } from '../utils/helpers';
import { voiceText } from '../services/statsManager';
import { age } from '../services/welcomeCardService';
import { COLORS as C, canvasCard, dateTR, fmt } from '../utils/canvas';

export default {
  name: 'profil',
  aliases: ['profile', 'kim', 'pp'],
  async execute({ message, args, managers }) {
    const member = args[0] ? await resolveMember(message.guild, args[0]) : message.member;
    if (!member) return reply(message, 'warning', 'Üye bulunamadı. Kullanım: `.profil [@üye]`');
    const guild = message.guild;
    const user = await member.user.fetch().catch(() => member.user);

    // Katilma sirasi
    const joined = [...guild.members.cache.values()].filter((m) => m.joinedTimestamp).sort((a, b) => a.joinedTimestamp - b.joinedTimestamp);
    const position = joined.findIndex((m) => m.id === member.id) + 1;

    const roles = member.roles.cache
      .filter((r) => r.id !== guild.id)
      .sort((a, b) => b.position - a.position)
      .map((r) => r.name);
    const top = member.roles.highest?.id !== guild.id ? member.roles.highest : null;

    const st = managers.stats;
    const u = member.user.bot ? null : st.get(guild.id, member.id);
    const msgRank = u && st.rank(guild.id, member.id, 'messages');
    const voiceRank = u && st.rank(guild.id, member.id, 'voiceMs');
    const history = managers.punishments.getHistory(guild.id, member.id);
    const presence = guild.presences.cache.get(member.id)?.status ?? 'offline';
    const STATUS = { online: ['Çevrimiçi', C.green], idle: ['Boşta', C.amber], dnd: ['Rahatsız Etmeyin', C.rose], offline: ['Çevrimdışı', C.slate] };
    const [statusText, statusColor] = STATUS[presence] ?? STATUS.offline;

    const payload = await canvasCard(
      {
        title: member.displayName,
        chip: statusText,
        chipColor: statusColor,
        statusColor,
        avatar: member.displayAvatarURL({ extension: 'png', size: 256 }),
        avatarIcon: 'user',
        meta: [`@${user.username}`, `ID: ${member.id}`],
        badge: { top: top ? top.name : 'ROL YOK', bottom: `${roles.length} rol${member.premiumSince ? ' • Booster' : ''}` },
        engine: 'Mini Profile',
        columns: [
          {
            title: 'Hesap',
            icon: 'user',
            color: C.violet,
            blocks: [
              { type: 'hero', label: 'Katılma Sırası', value: position ? `#${fmt(position)}` : '—', sub: member.joinedTimestamp ? `${age(Date.now() - member.joinedTimestamp)} önce katıldı` : '' },
              { type: 'kv', icon: 'time', label: 'Hesap açılışı', value: `${dateTR(user.createdTimestamp)} (${age(Date.now() - user.createdTimestamp)})` },
              { type: 'kv', icon: 'arrow', label: 'Sunucuya katılma', value: member.joinedTimestamp ? dateTR(member.joinedTimestamp) : '—' },
              { type: 'kv', icon: 'crown', label: 'Takviye', value: member.premiumSince ? `${dateTR(member.premiumSinceTimestamp)}'den beri` : 'Yok' },
            ],
          },
          {
            title: 'Aktivite',
            icon: 'stats',
            color: C.cyan,
            blocks: u
              ? [
                  {
                    type: 'minis',
                    items: [
                      { label: 'Mesaj', value: fmt(u.messages) },
                      { label: 'Ses', value: voiceText(u.voiceMs) },
                    ],
                  },
                  { type: 'kv', icon: 'channel', label: 'Haftalık mesaj', value: fmt(u.weekMessages) },
                  { type: 'kv', icon: 'voice', label: 'Haftalık ses', value: voiceText(u.weekVoiceMs) },
                  { type: 'kv', icon: 'stats', label: 'Mesaj / ses sırası', value: `${msgRank ? `#${msgRank.rank}` : '—'} / ${voiceRank ? `#${voiceRank.rank}` : '—'}` },
                  { type: 'summary', label: 'Sicil', value: history.length ? `${history.length} kayıt` : 'Temiz', color: history.length ? C.rose : C.green },
                ]
              : [{ type: 'text', text: 'Botların aktivitesi tutulmuyor.' }],
          },
          {
            title: 'Roller',
            icon: 'role',
            color: C.blue,
            tag: String(roles.length),
            blocks: [
              roles.length
                ? { type: 'list', title: 'En Yüksek Roller', items: roles.slice(0, 7).concat(roles.length > 7 ? [`+${roles.length - 7} rol daha`] : []) }
                : { type: 'text', title: 'Roller', text: 'Hiç rolü yok.' },
            ],
          },
        ],
      },
      { name: 'profil' },
    );
    return message.reply({ ...payload, allowedMentions: NO_MENTIONS });
  },
};
