import { config } from '../config';
import { COLORS as C, canvasCard } from '../utils/canvas';

export default {
  name: 'yardım',
  aliases: ['yardim', 'help', 'komutlar'],
  async execute({ client, message }) {
    const p = config.prefix;
    const cmd = (icon, color, name, desc) => ({ type: 'stat', icon, color, label: `${p}${name}`, sub: desc });
    const total = client.commands?.size ?? 0;

    return message.reply(
      await canvasCard(
        {
          title: `${client.user.username} • Komutlar`,
          chip: 'Komut Rehberi',
          chipColor: C.violet,
          avatar: client.user.displayAvatarURL({ extension: 'png', size: 256 }),
          avatarIcon: 'info',
          meta: [`Prefix: ${p}`, `${total} komut`, `${client.guilds.cache.size} sunucu`],
          badge: { top: `PREFIX  ${p}`, bottom: `${total} aktif komut`, color: C.violet },
          engine: 'Mini Help Center',
          columns: [
            {
              title: 'Eğlence & Sunucu',
              icon: 'dice',
              color: C.pink,
              blocks: [
                cmd('dice', C.pink, 'ship [@üye]', 'Aşk uyumu (boşsa rastgele)'),
                cmd('voice', C.green, 'spo [@üye]', 'Dinlenen Spotify şarkısı kartı'),
                cmd('user', C.violet, 'profil [@üye]', 'Profil kartı'),
                cmd('stats', C.cyan, 'stat [@üye]', 'Ses ve mesaj istatistiği'),
                cmd('crown', C.amber, 'top [hafta]', 'Ses / mesaj sıralaması'),
                cmd('stats', C.cyan, 'say', 'Canlı sunucu istatistikleri'),
                cmd('reason', C.violet, 'sicil @üye', 'Ceza geçmişi kartı'),
                cmd('info', C.blue, 'yardım', 'Bu komut listesi'),
              ],
            },
            {
              title: 'Moderasyon',
              icon: 'mod',
              color: C.rose,
              blocks: [
                cmd('ban', C.rose, 'ban @üye [sebep]', 'Üyeyi sunucudan yasaklar'),
                cmd('yes', C.green, 'unban ID [sebep]', 'Yasağı kaldırır'),
                cmd('mute', C.amber, 'mute @üye 10dk', 'Süreli susturma'),
                cmd('unmute', C.green, 'unmute @üye', 'Susturmayı kaldırır'),
              ],
            },
            {
              title: 'Sistemler',
              icon: 'settings',
              color: C.cyan,
              blocks: [
                cmd('settings', C.cyan, 'setup', 'Rol, log ve oda kurulumu'),
                cmd('guard', C.violet, 'guard', 'Sunucu koruma paneli'),
                cmd('lock', C.blue, 'automod', 'Otomatik moderasyon'),
                cmd('user', C.pink, 'whitelist', 'Guard güvenli listesi'),
                cmd('voice', C.cyan, 'oda', 'Özel oda panelini gönderir'),
              ],
            },
          ],
        },
        { name: 'yardim' },
      ),
    );
  },
};
