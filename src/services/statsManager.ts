// Ses suresi ve mesaj sayisi takibi (tum zamanlar + bu hafta).
// Veri: data/stats.json → { guildId: { weekStart, users: { userId: UserStats } } }
import { readJson, writeJson } from '../utils/storage';

const FLUSH_MS = 60_000; // sestekilerin suresi dakikada bir eklenir
const SAVE_MS = 30_000;
const MAX_CHANNELS = 15; // kullanici basina tutulan kanal sayisi

// Haftanin baslangici: Pazartesi 00:00 (Turkiye saati, UTC+3)
function weekStart(now = Date.now()) {
  const tr = new Date(now + 3 * 3600_000);
  const day = (tr.getUTCDay() + 6) % 7; // pazartesi = 0
  tr.setUTCHours(0, 0, 0, 0);
  return tr.getTime() - day * 86400_000 - 3 * 3600_000;
}

const blank = () => ({ messages: 0, voiceMs: 0, weekMessages: 0, weekVoiceMs: 0, textChannels: {}, voiceChannels: {}, lastSeen: 0 });

// En az kullanilan kanallari atarak listeyi kisa tutar
function trim(map: Record<string, number>) {
  const entries = Object.entries(map);
  if (entries.length <= MAX_CHANNELS) return map;
  return Object.fromEntries(entries.sort((a, b) => Number(b[1]) - Number(a[1])).slice(0, MAX_CHANNELS));
}

class StatsManager {
  client: any;
  data: Record<string, any>;
  sessions: Map<string, any>;
  dirty: boolean;
  flushTimer: NodeJS.Timeout | null;
  saveTimer: NodeJS.Timeout | null;

  constructor(client: any) {
    this.client = client;
    this.data = readJson('stats', {});
    this.sessions = new Map(); // `${guildId}:${userId}` → { channelId, since }
    this.dirty = false;
  }

  guild(guildId) {
    const g = (this.data[guildId] ??= { weekStart: weekStart(), users: {} });
    // Yeni hafta basladiysa haftalik sayaclari sifirla
    const ws = weekStart();
    if (g.weekStart !== ws) {
      for (const u of Object.values(g.users) as any[]) {
        u.weekMessages = 0;
        u.weekVoiceMs = 0;
      }
      g.weekStart = ws;
      this.dirty = true;
    }
    return g;
  }

  user(guildId, userId) {
    const users = this.guild(guildId).users;
    return (users[userId] ??= blank());
  }

  start() {
    // Bot acildiginda zaten seste olanlari say
    for (const guild of this.client.guilds.cache.values()) {
      for (const state of guild.voiceStates.cache.values()) this.open(state);
    }
    this.flushTimer = setInterval(() => this.flush(), FLUSH_MS);
    this.saveTimer = setInterval(() => this.save(), SAVE_MS);
    process.once('SIGINT', () => this.shutdown());
    process.once('SIGTERM', () => this.shutdown());
  }

  shutdown() {
    this.flush();
    this.save(true);
    process.exit(0);
  }

  save(force = false) {
    if (!this.dirty && !force) return;
    writeJson('stats', this.data);
    this.dirty = false;
  }

  countable(state) {
    return state?.channelId && state.member && !state.member.user.bot && state.channelId !== state.guild.afkChannelId;
  }

  open(state) {
    if (!this.countable(state)) return;
    this.sessions.set(`${state.guild.id}:${state.id}`, { channelId: state.channelId, since: Date.now() });
  }

  close(guildId, userId) {
    const key = `${guildId}:${userId}`;
    const s = this.sessions.get(key);
    if (!s) return;
    this.sessions.delete(key);
    this.addVoice(guildId, userId, s.channelId, Date.now() - s.since);
  }

  addVoice(guildId, userId, channelId, ms) {
    if (ms <= 0) return;
    const u = this.user(guildId, userId);
    u.voiceMs += ms;
    u.weekVoiceMs += ms;
    u.voiceChannels[channelId] = (u.voiceChannels[channelId] ?? 0) + ms;
    u.voiceChannels = trim(u.voiceChannels);
    u.lastSeen = Date.now();
    this.dirty = true;
  }

  // Devam eden oturumlarin suresini kaydeder (bot kapanirsa veri kaybi en fazla 1 dk)
  flush() {
    const now = Date.now();
    for (const [key, s] of this.sessions) {
      const [guildId, userId] = key.split(':');
      this.addVoice(guildId, userId, s.channelId, now - s.since);
      s.since = now;
    }
  }

  handleVoiceStateUpdate(oldState, newState) {
    const guildId = (newState.guild ?? oldState.guild).id;
    const userId = newState.id ?? oldState.id;
    if (oldState.channelId === newState.channelId) return;
    this.close(guildId, userId);
    this.open(newState);
  }

  handleMessage(message) {
    if (!message.guild || message.author.bot) return;
    const u = this.user(message.guild.id, message.author.id);
    u.messages++;
    u.weekMessages++;
    u.textChannels[message.channelId] = (u.textChannels[message.channelId] ?? 0) + 1;
    u.textChannels = trim(u.textChannels);
    u.lastSeen = Date.now();
    this.dirty = true;
  }

  // Seste olan birinin henuz kaydedilmemis suresi dahil
  get(guildId, userId) {
    const u = structuredClone(this.user(guildId, userId));
    const s = this.sessions.get(`${guildId}:${userId}`);
    if (s) {
      const live = Date.now() - s.since;
      u.voiceMs += live;
      u.weekVoiceMs += live;
      u.voiceChannels[s.channelId] = (u.voiceChannels[s.channelId] ?? 0) + live;
      u.inVoice = s.channelId;
    }
    return u;
  }

  /** @param {'messages'|'voiceMs'|'weekMessages'|'weekVoiceMs'} key */
  top(guildId, key, limit = 10) {
    const ids = Object.keys(this.guild(guildId).users);
    for (const k of this.sessions.keys()) if (k.startsWith(`${guildId}:`)) ids.push(k.split(':')[1]);
    return [...new Set(ids)]
      .map((id) => ({ id, ...this.get(guildId, id) }))
      .filter((u) => u[key] > 0)
      .sort((a, b) => b[key] - a[key])
      .slice(0, limit);
  }

  rank(guildId, userId, key) {
    const list = this.top(guildId, key, Infinity);
    const i = list.findIndex((u) => u.id === userId);
    return i < 0 ? null : { rank: i + 1, total: list.length };
  }
}

// "12 sa 30 dk", "45 dk", "0 dk"
function voiceText(ms) {
  const m = Math.floor((ms ?? 0) / 60000);
  const h = Math.floor(m / 60);
  if (h >= 24) return `${Math.floor(h / 24)} g ${h % 24} sa`;
  if (h) return `${h} sa ${m % 60} dk`;
  return `${m} dk`;
}

export { StatsManager, voiceText, weekStart };
