import * as setup from '../services/setupManager';
import { extractId, isOwner, reply } from '../utils/helpers';
import { card } from '../utils/ui';
import { e } from '../utils/emojis';
import { COLORS as C, canvasCard } from '../utils/canvas';

const ADD = ['ekle', 'add'];
const REMOVE = ['çıkar', 'cikar', 'sil', 'kaldır', 'kaldir', 'remove'];
const canManage = (member) => isOwner(member.id) || member.id === member.guild.ownerId;

const HELP = [
  '`.whitelist` → güvenli listeyi göster',
  '`.whitelist ekle @üye` / `.whitelist çıkar @üye`',
  '`.whitelist ekle @rol` / `.whitelist çıkar @rol` → o role sahip herkes muaf olur',
  '-# Ayrıca `.setup` → Guard / Whitelist bölümünden menüyle seçebilirsin.',
].join('\n');

export default {
  name: 'whitelist',
  aliases: ['wl', 'güvenli', 'guvenli'],
  async execute({ message, args }) {
    if (!canManage(message.member)) {
      return reply(message, 'danger', 'Güvenli listeyi sadece sunucu sahibi ve bot sahipleri değiştirebilir.');
    }
    const guild = message.guild;
    const { whitelistUsers, whitelistRoles } = setup.settings(guild.id);
    const action = args[0]?.toLowerCase();

    if (!action || action === 'liste') {
      const users = whitelistUsers.map((id) => guild.members.cache.get(id)?.user.username ?? `ID: ${id}`);
      const roles = whitelistRoles.map((id) => `@${guild.roles.cache.get(id)?.name ?? id}`);
      const more = (list, n) => (list.length > n ? [`+${list.length - n} daha`] : []);
      const payload = await canvasCard(
        {
          title: 'Güvenli Liste',
          chip: 'Guard Whitelist',
          chipColor: C.green,
          avatar: guild.iconURL({ extension: 'png', size: 256 }),
          avatarIcon: 'guard',
          meta: [guild.name, 'Bu kişi ve rollerin işlemlerine guard karışmaz'],
          badge: { top: `${whitelistUsers.length + whitelistRoles.length} KAYIT`, bottom: `${whitelistUsers.length} üye • ${whitelistRoles.length} rol`, color: C.green },
          engine: 'Mini Guard Engine',
          columns: [
            {
              title: 'Üyeler',
              icon: 'user',
              color: C.violet,
              tag: String(whitelistUsers.length),
              blocks: [
                users.length
                  ? { type: 'list', title: 'Güvenli Üyeler', color: C.violet, items: users.slice(0, 10).concat(more(users, 10)) }
                  : { type: 'text', title: 'Güvenli Üyeler', text: 'Liste boş.', color: C.violet },
              ],
            },
            {
              title: 'Roller',
              icon: 'role',
              color: C.cyan,
              tag: String(whitelistRoles.length),
              blocks: [
                roles.length
                  ? { type: 'list', title: 'Güvenli Roller', color: C.cyan, items: roles.slice(0, 10).concat(more(roles, 10)) }
                  : { type: 'text', title: 'Güvenli Roller', text: 'Liste boş.', color: C.cyan },
              ],
            },
          ],
        },
        { name: 'whitelist', footer: 'Sunucu sahibi, bot sahipleri ve botun kendisi her zaman güvenlidir.' },
      );
      return message.reply({ ...payload, allowedMentions: { parse: [] } });
    }

    if (!ADD.includes(action) && !REMOVE.includes(action)) return reply(message, 'warning', HELP, 'Whitelist Kullanımı');

    const id = message.mentions.roles.first()?.id ?? message.mentions.users.first()?.id ?? extractId(args[1]);
    if (!id) return reply(message, 'warning', HELP, 'Whitelist Kullanımı');

    const isRole = guild.roles.cache.has(id);
    const key = isRole ? 'whitelistRoles' : 'whitelistUsers';
    const list = isRole ? whitelistRoles : whitelistUsers;
    const ref = isRole ? `<@&${id}>` : `<@${id}>`;

    if (ADD.includes(action)) {
      if (list.includes(id)) return reply(message, 'warning', `${ref} zaten güvenli listede.`);
      setup.set(guild.id, key, [...list, id]);
      return reply(message, 'success', `${ref} güvenli listeye **eklendi**. Artık guard'dan muaf.`);
    }

    if (!list.includes(id)) return reply(message, 'warning', `${ref} güvenli listede değil.`);
    setup.set(guild.id, key, list.filter((x) => x !== id));
    return reply(message, 'success', `${ref} güvenli listeden **çıkarıldı**.`);
  },
};
