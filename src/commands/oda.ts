import { panelPayload, registerPanel } from '../services/privateRoomManager';
import { isAdmin, reply } from '../utils/helpers';

export default {
  name: 'oda',
  aliases: ['ozeloda', 'odapanel'],
  async execute({ message }) {
    if (!isAdmin(message.member)) return reply(message, 'danger', 'Paneli sadece yöneticiler gönderebilir.');
    await message.delete().catch(() => null);
    const sent = await message.channel.send(await panelPayload(message.guild.id));
    registerPanel(message.guild.id, sent); // bot yeniden acilinca bu panel de guncellenir
    return sent;
  },
};
