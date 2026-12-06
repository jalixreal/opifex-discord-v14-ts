import { ActionRowBuilder, ActivityType, AttachmentBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { NO_MENTIONS, reply, resolveMember } from '../utils/helpers';
import { notice } from '../utils/ui';
import { withEmoji } from '../utils/emojis';
import { renderSpotifyCard } from '../services/spotifyCardService';

// Uyenin Spotify aktivitesi (Presence intent gerekir)
function spotifyActivity(guild, member) {
  const presence = guild.presences.cache.get(member.id) ?? member.presence;
  return presence?.activities.find((a) => a.type === ActivityType.Listening && a.name === 'Spotify') ?? null;
}

const link = (label, url, emoji) =>
  withEmoji(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(label.slice(0, 80)).setURL(url), emoji);
const q = (text) => encodeURIComponent(text);

async function buildPayload(member, activity, requesterId) {
  const title = activity.details ?? 'Bilinmeyen Şarkı';
  const artists = (activity.state ?? 'Bilinmeyen Sanatçı').split(';').map((a) => a.trim()).filter(Boolean);
  const artist = artists.join(', ');
  const firstArtist = artists[0] ?? artist;

  const buffer = await renderSpotifyCard({
    title,
    artist,
    album: activity.assets?.largeText,
    cover: activity.assets?.largeImageURL({ size: 512 }) ?? null,
    avatar: member.displayAvatarURL({ extension: 'png', size: 128 }),
    listener: member.displayName,
    start: activity.timestamps?.start?.getTime?.() ?? null,
    end: activity.timestamps?.end?.getTime?.() ?? null,
  });

  const trackUrl = activity.syncId ? `https://open.spotify.com/track/${activity.syncId}` : `https://open.spotify.com/search/${q(`${title} ${firstArtist}`)}`;
  const links = new ActionRowBuilder().addComponents(
    link('Spotify\'da Dinle', trackUrl, 'voice'),
    link('YouTube\'da Dinle', `https://www.youtube.com/results?search_query=${q(`${firstArtist} ${title}`)}`, 'arrow'),
  );

  return {
    content: '',
    files: [new AttachmentBuilder(buffer, { name: 'spotify.png' })],
    components: [links],
  };
}

export default {
  name: 'spo',
  aliases: ['spotify', 'np', 'dinliyor'],
  customIdPrefix: 'spo',
  async execute({ message, args }) {
    const member = args[0] ? await resolveMember(message.guild, args[0]) : message.member;
    if (!member) return reply(message, 'warning', 'Üye bulunamadı. Kullanım: `.spo [@üye]`');
    const activity = spotifyActivity(message.guild, member);
    if (!activity) {
      const who = member.id === message.author.id ? 'Şu an Spotify\'da bir şey dinlemiyorsun' : `${member} şu an Spotify'da bir şey dinlemiyor`;
      return reply(message, 'warning', `${who}.\n-# Discord ayarlarında Spotify bağlantısının ve "profilde göster" seçeneğinin açık olduğundan emin ol.`);
    }
    await message.channel.sendTyping().catch(() => null);
    return message.reply({ ...(await buildPayload(member, activity, message.author.id)), allowedMentions: NO_MENTIONS });
  },
  async handleInteraction({ interaction }) {
    if (!interaction.isButton()) return;
    const [, action, requesterId, targetId] = interaction.customId.split(':');
    if (action !== 'refresh') return;
    if (interaction.user.id !== requesterId) {
      return interaction.reply(notice('warning', 'Bu butonu sadece komutu kullanan kişi kullanabilir.', null, { ephemeral: true }));
    }
    const member = await interaction.guild.members.fetch(targetId).catch(() => null);
    const activity = member && spotifyActivity(interaction.guild, member);
    if (!activity) {
      return interaction.reply(notice('warning', 'Artık Spotify\'da bir şey dinlenmiyor.', null, { ephemeral: true }));
    }
    await interaction.deferUpdate();
    return interaction.editReply({ ...(await buildPayload(member, activity, requesterId)), attachments: [] });
  },
};
