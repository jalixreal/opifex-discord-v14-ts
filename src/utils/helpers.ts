import { PermissionFlagsBits } from 'discord.js';
import { config } from '../config';
import { notice } from './ui';
import * as setup from '../services/setupManager';

const NO_MENTIONS = { parse: [], repliedUser: false };

function extractId(value) {
  return String(value ?? '').match(/\d{17,20}/)?.[0] ?? null;
}

async function resolveMember(guild, input) {
  const id = extractId(input);
  return id ? guild.members.fetch(id).catch(() => null) : null;
}

async function resolveUser(client, input) {
  const id = extractId(input);
  return id ? client.users.fetch(id).catch(() => null) : null;
}

// Komut mesajina V2 kartla cevap verir.
function reply(message: any, type: string, description: string, title?: string | null, extra?: any) {
  return message.reply({ ...notice(type, description, title, extra), allowedMentions: NO_MENTIONS });
}

// ── Yetki kontrolleri ─────────────────────────────────────────────
function isOwner(userId) {
  return config.ownerIds.has(userId);
}

function hasAnyRole(member, roleIds) {
  return roleIds.some((id) => member.roles.cache.has(id));
}

function isAdmin(member) {
  return isOwner(member.id) || member.permissions.has(PermissionFlagsBits.Administrator);
}

function isStaff(member) {
  return isAdmin(member) || hasAnyRole(member, setup.get(member.guild.id, 'staff') ?? []);
}

function canBan(member) {
  return isAdmin(member) || member.permissions.has(PermissionFlagsBits.BanMembers) || hasAnyRole(member, setup.get(member.guild.id, 'ban') ?? []);
}

function canMute(member) {
  return (
    isAdmin(member) ||
    member.permissions.has(PermissionFlagsBits.ModerateMembers) ||
    hasAnyRole(member, setup.get(member.guild.id, 'mute') ?? []) ||
    hasAnyRole(member, setup.get(member.guild.id, 'staff') ?? [])
  );
}

// Yetkili hedefe islem yapabilir mi? (rol hiyerarsisi + bot hiyerarsisi)
function checkHierarchy(actor, target) {
  const guild = target.guild;
  const me = guild.members.me;
  if (target.id === actor.id) return 'Kendine işlem uygulayamazsın.';
  if (target.id === guild.ownerId) return 'Sunucu sahibine işlem uygulanamaz.';
  if (target.id === me?.id) return 'Bana işlem uygulayamazsın.';
  if (!isOwner(actor.id) && actor.id !== guild.ownerId && target.roles.highest.position >= actor.roles.highest.position) {
    return 'Bu üyenin rolü seninkiyle aynı veya daha yüksek.';
  }
  if (me && target.roles.highest.position >= me.roles.highest.position) {
    return 'Bu üyenin rolü benim rolümden yüksek, işlem yapamıyorum.';
  }
  return null;
}

// Log kanalina V2 kart gonderir (payload = card()/notice() ciktisi).
async function sendLog(guild, channelId, payload) {
  if (!channelId) return;
  const channel = guild.channels.cache.get(channelId) ?? (await guild.channels.fetch(channelId).catch(() => null));
  if (!channel?.isTextBased()) return;
  await channel.send({ allowedMentions: NO_MENTIONS, ...payload }).catch((err) => console.error('[LOG]', err.message));
}

export { NO_MENTIONS, extractId, resolveMember, resolveUser, reply, isOwner, isAdmin, isStaff, canBan, canMute, checkHierarchy, sendLog };
