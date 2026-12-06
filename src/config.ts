import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import type { PresenceStatusData } from 'discord.js';
import type { BotConfig } from './types';

const ROOT = path.join(__dirname, '..');
dotenv.config({ path: path.join(ROOT, '.env') });

const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));

// Strips empty ("") or placeholder ID strings
const ids = (list: unknown): string[] =>
  Array.isArray(list) ? list.map(String).map((s) => s.trim()).filter(Boolean) : [];
const id = (value: unknown): string | null => (value ? String(value).trim() : '') || null;
const color = (hex: unknown, fallback: string): number =>
  Number.parseInt(String(hex || fallback).replace('#', ''), 16);

export const config: BotConfig = {
  token: process.env.DISCORD_TOKEN || '',
  prefix: raw.prefix || '.',
  ownerIds: new Set(ids(raw.ownerIds)),
  presence: {
    status: (raw.presence?.status || 'online') as PresenceStatusData,
    text: raw.presence?.text || '',
  },
  colors: {
    main: color(raw.colors?.main, '#2b2d31'),
    success: color(raw.colors?.success, '#57f287'),
    danger: color(raw.colors?.danger, '#ed4245'),
    warning: color(raw.colors?.warning, '#fee75c'),
  },
  roles: {
    staff: ids(raw.roles?.staffRoleIds),
    ban: ids(raw.roles?.banRoleIds),
    mute: ids(raw.roles?.muteRoleIds),
    muteRoleId: id(raw.roles?.muteRoleId),
    guardPreserved: ids(raw.roles?.guardPreservedRoleIds),
  },
  channels: {
    modLog: id(raw.channels?.modLogChannelId),
    guardLog: id(raw.channels?.guardLogChannelId),
    automodLog: id(raw.channels?.automodLogChannelId),
    privateRoomLog: id(raw.channels?.privateRoomLogChannelId),
    welcome: id(raw.channels?.welcomeChannelId),
  },
  privateRoom: {
    createChannelId: id(raw.privateRoom?.createChannelId),
    defaultLimit: Number(raw.privateRoom?.defaultLimit) || 0,
  },
  say: {
    serverTag: String(raw.say?.serverTag || '').trim().toLowerCase(),
  },
  trustedBotIds: new Set(ids(raw.trustedBotIds)),
  dataDir: path.join(ROOT, 'data'),
};
