import { config } from '../config';
import * as setup from '../services/setupManager';
import { canBan, extractId, reply, sendLog } from '../utils/helpers';
import { card, field } from '../utils/ui';
import { ts } from '../utils/time';
import { COLORS as C, actionCard, dateTR } from '../utils/canvas';
import { e } from '../utils/emojis';

export default {
  name: 'unban',
  aliases: ['yasakkaldir'],
  usage: '.unban ID [sebep]',
  async execute({ message, args }) {
    if (!canBan(message.member)) return reply(message, 'danger', 'Bu komutu kullanmak için yetkin yok.');

    const userId = extractId(args[0]);
    if (!userId) return reply(message, 'warning', `Kullanım: \`${this.usage}\``, 'Unban Kullanımı');
    const reason = args.slice(1).join(' ') || 'Sebep belirtilmedi.';

    const ban = await message.guild.bans.fetch(userId).catch(() => null);
    if (!ban) return reply(message, 'warning', 'Bu kullanıcı yasaklı değil.');

    try {
      await message.guild.members.unban(userId, `${message.author.tag}: ${reason}`);
    } catch (error) {
      return reply(message, 'danger', `Yasak kaldırılamadı: \`${error.message}\``);
    }

    const payload = await actionCard({
      type: 'success',
      title: 'Yasak Kaldırıldı',
      chip: 'Yasak Kaldırma',
      color: C.green,
      icon: 'yes',
      user: ban.user,
      moderator: message.author,
      fields: [
        ['user', 'Kullanıcı', ban.user.username],
        ['mod', 'Yetkili', message.author.username],
        ['time', 'Tarih', `${dateTR(Date.now())}`],
      ],
      reason,
      result: 'Yasak Kalktı',
      text: `${e('yes')} <@${userId}> kullanıcısının yasağı kaldırıldı • ${ts(Date.now(), 'R')}`,
    });
    await sendLog(message.guild, setup.get(message.guild.id, 'modLog'), payload);
    return message.reply({ ...payload, allowedMentions: { parse: [] } });
  },
};
