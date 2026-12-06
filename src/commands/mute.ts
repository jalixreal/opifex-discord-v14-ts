import { config } from '../config';
import * as setup from '../services/setupManager';
import { canMute, checkHierarchy, reply, resolveMember, sendLog } from '../utils/helpers';
import { card, field } from '../utils/ui';
import { formatDuration, parseDuration, ts } from '../utils/time';
import { COLORS as C, actionCard, dateTR } from '../utils/canvas';
import { e } from '../utils/emojis';

const MAX_TIMEOUT_MS = 28 * 24 * 60 * 60 * 1000; // Discord timeout siniri

export default {
  name: 'mute',
  aliases: ['sustur', 'cmute', 'timeout'],
  usage: '.mute @üye 10m [sebep]',
  async execute({ message, args, managers }) {
    if (!canMute(message.member)) return reply(message, 'danger', 'Bu komutu kullanmak için yetkin yok.');

    const target = await resolveMember(message.guild, args[0]);
    const durationMs = parseDuration(args[1]);
    if (!target || !durationMs) {
      return reply(
        message,
        'warning',
        `Kullanım: \`${this.usage}\`\n-# Süre birimleri: \`sn\`, \`dk\`/\`m\`, \`sa\`/\`h\`, \`g\`/\`d\` • Örnek: \`.mute @üye 15dk Küfür\``,
        'Mute Kullanımı',
      );
    }
    const reason = args.slice(2).join(' ') || 'Sebep belirtilmedi.';

    const error = checkHierarchy(message.member, target);
    if (error) return reply(message, 'danger', error);

    const endsAt = Date.now() + durationMs;
    const muteRoleId = setup.get(message.guild.id, 'muteRole');
    let method;

    try {
      if (muteRoleId) {
        // Mute rolu ayarliysa rol verilir, sure bitince PunishmentManager kaldirir.
        const role = message.guild.roles.cache.get(muteRoleId);
        if (!role) return reply(message, 'danger', `Mute rolü (\`${muteRoleId}\`) sunucuda bulunamadı.`);
        await target.roles.add(role, `Mute | ${message.author.tag}: ${reason}`);
        method = `${role}`;
      } else {
        // Rol yoksa Discord'un kendi zaman asimi kullanilir.
        if (durationMs > MAX_TIMEOUT_MS) return reply(message, 'warning', 'Zaman aşımı en fazla 28 gün olabilir.');
        await target.timeout(durationMs, `${message.author.tag}: ${reason}`);
        method = 'Discord zaman aşımı';
      }
    } catch (err) {
      return reply(message, 'danger', `Mute uygulanamadı: \`${err.message}\``);
    }

    managers.punishments.add({
      guildId: message.guild.id,
      userId: target.id,
      type: 'mute',
      reason,
      moderatorId: message.author.id,
      durationMs,
      endsAt,
      roleId: muteRoleId,
    });

    const payload = await actionCard({
      type: 'warning',
      title: 'Üye Susturuldu',
      chip: 'Susturma',
      color: C.amber,
      icon: 'mute',
      user: target.user,
      moderator: message.author,
      fields: [
        ['user', 'Üye', target.user.username],
        ['mod', 'Yetkili', message.author.username],
        ['lock', 'Yöntem', muteRoleId ? 'Mute rolü' : 'Discord zaman aşımı'],
        ['time', 'Süre', formatDuration(durationMs)],
        ['arrow', 'Bitiş', dateTR(endsAt) + ' ' + new Date(endsAt).toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' })],
      ],
      reason,
      result: formatDuration(durationMs),
      text: `${e('mute')} ${target} susturuldu • Yöntem: ${method} • Bitiş ${ts(endsAt, 'R')}`,
    });

    await sendLog(message.guild, setup.get(message.guild.id, 'modLog'), payload);
    return message.reply({ ...payload, allowedMentions: { parse: [] } });
  },
};
