import { config } from '../config';
import * as setup from '../services/setupManager';
import { canBan, checkHierarchy, reply, resolveMember, resolveUser, sendLog } from '../utils/helpers';
import { card, field, notice } from '../utils/ui';
import { ts } from '../utils/time';
import { COLORS as C, actionCard, dateTR } from '../utils/canvas';
import { e } from '../utils/emojis';

export default {
  name: 'ban',
  aliases: ['yasakla'],
  usage: '.ban @üye/ID [sebep]',
  async execute({ client, message, args, managers }) {
    if (!canBan(message.member)) return reply(message, 'danger', 'Bu komutu kullanmak için yetkin yok.');

    const user = await resolveUser(client, args[0]);
    if (!user) return reply(message, 'warning', `Kullanım: \`${this.usage}\``, 'Ban Kullanımı');
    const reason = args.slice(1).join(' ') || 'Sebep belirtilmedi.';

    const member = await resolveMember(message.guild, user.id);
    if (member) {
      const error = checkHierarchy(message.member, member);
      if (error) return reply(message, 'danger', error);
    }

    const existing = await message.guild.bans.fetch(user.id).catch(() => null);
    if (existing) return reply(message, 'warning', 'Bu kullanıcı zaten yasaklı.');

    await user
      .send(notice('danger', `**${message.guild.name}** sunucusundan yasaklandın.\n**Sebep:** ${reason}`, 'Yasaklandın'))
      .catch(() => null);

    try {
      await message.guild.members.ban(user.id, { reason: `${message.author.tag}: ${reason}`, deleteMessageSeconds: 0 });
    } catch (error) {
      return reply(message, 'danger', `Ban atılamadı: \`${error.message}\``);
    }

    // Bani bot attigi icin guard bunu yetkisiz saymaz (bot kendini whitelist'te sayar).
    managers.punishments.log({ guildId: message.guild.id, userId: user.id, type: 'ban', reason, moderatorId: message.author.id });

    const payload = await actionCard({
      type: 'danger',
      title: 'Üye Yasaklandı',
      chip: 'Yasaklama',
      color: C.rose,
      icon: 'ban',
      user,
      moderator: message.author,
      fields: [
        ['user', 'Kullanıcı', user.username],
        ['mod', 'Yetkili', message.author.username],
        ['time', 'Tarih', `${dateTR(Date.now())}`],
        ['ban', 'İşlem', 'Kalıcı yasak'],
      ],
      reason,
      result: 'Yasaklandı',
      text: `${e('ban')} ${user} sunucudan yasaklandı • ${ts(Date.now(), 'R')}`,
    });

    await sendLog(message.guild, setup.get(message.guild.id, 'modLog'), payload);
    return message.reply({ ...payload, allowedMentions: { parse: [] } });
  },
};
