// Sunucuya gelen / giden uyeleri giris-cikis kanalina canvas kartla duyurur.
import { AttachmentBuilder } from 'discord.js';
import * as setup from './setupManager';
import { renderWelcomeCard, age, dateTR } from './welcomeCardService';

const NEW_ACCOUNT_MS = 7 * 24 * 60 * 60 * 1000;
const fmt = (n) => Number(n || 0).toLocaleString('tr-TR');

async function channelFor(guild) {
  const id = setup.get(guild.id, 'welcome');
  if (!id) return null;
  const channel = guild.channels.cache.get(id) ?? (await guild.channels.fetch(id).catch(() => null));
  return channel?.isTextBased() ? channel : null;
}

async function send(member, kind) {
  const channel = await channelFor(member.guild);
  if (!channel) return;
  const user = member.user;
  const join = kind === 'join';
  const accountAge = Date.now() - user.createdTimestamp;

  const tiles = join
    ? [
        ['Üye Sırası', `#${fmt(member.guild.memberCount)}`],
        ['Hesap Yaşı', age(accountAge)],
        ['Katılma', dateTR(Date.now())],
      ]
    : [
        ['Sunucuda Kaldı', member.joinedTimestamp ? age(Date.now() - member.joinedTimestamp) : 'Bilinmiyor'],
        ['Kalan Üye', fmt(member.guild.memberCount)],
        ['Ayrılma', dateTR(Date.now())],
      ];

  const buffer = await renderWelcomeCard({
    kind,
    displayName: member.displayName ?? user.globalName ?? user.username,
    username: user.username,
    avatar: member.displayAvatarURL({ extension: 'png', size: 256 }),
    guildName: member.guild.name,
    guildIcon: member.guild.iconURL({ extension: 'png', size: 64 }),
    tiles,
    newAccount: join && accountAge < NEW_ACCOUNT_MS,
  });

  await channel
    .send({
      content: join ? `${member} aramıza hoş geldin!` : `**${user.username}** aramızdan ayrıldı.`,
      files: [new AttachmentBuilder(buffer, { name: join ? 'hosgeldin.png' : 'gulegule.png' })],
      allowedMentions: { users: join ? [member.id] : [] },
    })
    .catch((err) => console.warn('[GIRIS_CIKIS]', err.message));
}

export const handleMemberAdd = (member: any) => (member.user.bot ? Promise.resolve() : send(member, 'join'));
export const handleMemberRemove = (member: any) => (member.user?.bot ? Promise.resolve() : send(member, 'leave'));
