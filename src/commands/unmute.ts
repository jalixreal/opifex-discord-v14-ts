import { config } from '../config';
import * as setup from '../services/setupManager';
import { canMute, reply, resolveMember, sendLog } from '../utils/helpers';
import { card, field } from '../utils/ui';
import { ts } from '../utils/time';
import { COLORS as C, actionCard, dateTR } from '../utils/canvas';
import { e } from '../utils/emojis';

export default {
  name: 'unmute',
  aliases: ['susturkaldir', 'uncmute'],
  usage: '.unmute @üye [sebep]',
  async execute({ message, args, managers }) {
    if (!canMute(message.member)) return reply(message, 'danger', 'Bu komutu kullanmak için yetkin yok.');

    const target = await resolveMember(message.guild, args[0]);
    if (!target) return reply(message, 'warning', `Kullanım: \`${this.usage}\``, 'Unmute Kullanımı');
    const reason = args.slice(1).join(' ') || 'Sebep belirtilmedi.';

    const muteRoleId = setup.get(message.guild.id, 'muteRole');
    const hasRole = muteRoleId && target.roles.cache.has(muteRoleId);
    const hasTimeout = target.isCommunicationDisabled();
    if (!hasRole && !hasTimeout) return reply(message, 'warning', 'Bu üye susturulmuş değil.');

    try {
      if (hasRole) await target.roles.remove(muteRoleId, `Unmute | ${message.author.tag}: ${reason}`);
      if (hasTimeout) await target.timeout(null, `Unmute | ${message.author.tag}: ${reason}`);
    } catch (err) {
      return reply(message, 'danger', `Susturma kaldırılamadı: \`${err.message}\``);
    }

    managers.punishments.remove(message.guild.id, target.id, 'mute');

    const payload = await actionCard({
      type: 'success',
      title: 'Susturma Kaldırıldı',
      chip: 'Susturma Kaldırma',
      color: C.green,
      icon: 'unmute',
      user: target.user,
      moderator: message.author,
      fields: [
        ['user', 'Üye', target.user.username],
        ['mod', 'Yetkili', message.author.username],
        ['time', 'Tarih', `${dateTR(Date.now())}`],
      ],
      reason,
      result: 'Ses Açıldı',
      text: `${e('unmute')} ${target} kullanıcısının susturması kaldırıldı • ${ts(Date.now(), 'R')}`,
    });
    await sendLog(message.guild, setup.get(message.guild.id, 'modLog'), payload);
    return message.reply({ ...payload, allowedMentions: { parse: [] } });
  },
};
