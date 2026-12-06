import { isStaff, reply, resolveUser } from '../utils/helpers';
import { e } from '../utils/emojis';
import { formatDuration, ts } from '../utils/time';
import { COLORS as C, canvasCard, dateTR, fmt } from '../utils/canvas';

const TYPES = { ban: ['ban', 'Ban', C.rose], mute: ['mute', 'Mute', C.amber] };
const SHOWN = 8;

export default {
  name: 'sicil',
  aliases: ['cezalar'],
  async execute({ client, message, args, managers }) {
    if (!isStaff(message.member)) return reply(message, 'danger', 'Bu komutu sadece yetkililer kullanabilir.');
    const user = (await resolveUser(client, args[0])) ?? message.author;
    const list = managers.punishments.getHistory(message.guild.id, user.id);
    if (!list.length) return reply(message, 'success', `${user} kullanıcısının sicili temiz.`);

    const counts = list.reduce((acc, p) => ({ ...acc, [p.type]: (acc[p.type] ?? 0) + 1 }), {});
    const modName = (id) => message.guild.members.cache.get(id)?.user.username ?? client.users.cache.get(id)?.username ?? id;
    const entries = list.slice(0, SHOWN).map((p) => {
      const [icon, label, color] = TYPES[p.type] ?? ['warn', p.type, C.slate];
      return {
        type: 'stat',
        icon,
        color,
        label: `${label} • ${dateTR(p.timestamp)}`,
        sub: `${modName(p.moderatorId)} • ${p.reason}`,
        value: p.durationMs ? formatDuration(p.durationMs) : '',
      };
    });
    const last = list[0];
    const risk = list.length >= 5 ? ['Yüksek', C.rose] : list.length >= 2 ? ['Orta', C.amber] : ['Düşük', C.green];

    const payload = await canvasCard(
      {
        title: `${user.username} • Sicil`,
        chip: 'Ceza Geçmişi',
        chipColor: risk[1],
        statusColor: risk[1],
        avatar: user.displayAvatarURL({ extension: 'png', size: 256 }),
        avatarIcon: 'reason',
        meta: [user.tag ?? user.username, `ID: ${user.id}`],
        badge: { top: `${fmt(list.length)} KAYIT`, bottom: `Son ceza: ${dateTR(last.timestamp)}`, color: risk[1] },
        engine: 'Mini Moderation',
        accent: C.violet,
        width: 1100,
        columns: [
          {
            title: 'Özet',
            icon: 'stats',
            color: C.violet,
            blocks: [
              { type: 'hero', label: 'Toplam Kayıt', value: fmt(list.length), sub: `Risk seviyesi: ${risk[0]}`, subColor: risk[1], color: risk[1] },
              {
                type: 'minis',
                items: [
                  { label: 'Ban', value: fmt(counts.ban ?? 0), color: C.rose },
                  { label: 'Mute', value: fmt(counts.mute ?? 0), color: C.amber },
                ],
              },
              { type: 'kv', icon: 'mod', label: 'Son yetkili', value: modName(last.moderatorId) },
              { type: 'kv', icon: 'time', label: 'İlk kayıt', value: dateTR(list[list.length - 1].timestamp) },
              { type: 'summary', label: 'Risk', value: risk[0], color: risk[1] },
            ],
          },
          {
            title: 'Son Cezalar',
            icon: 'reason',
            color: C.cyan,
            tag: list.length > SHOWN ? `SON ${SHOWN}` : `${list.length}`,
            blocks: entries,
          },
        ],
      },
      {
        name: 'sicil',
        sections: [`${e('reason')} ${user} • Son ceza ${ts(last.timestamp, 'R')}`],
        footer: list.length > SHOWN ? `Son ${SHOWN} kayıt gösteriliyor.` : undefined,
      },
    );
    return message.reply({ ...payload, allowedMentions: { parse: [] } });
  },
};
