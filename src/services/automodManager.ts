import { PermissionFlagsBits } from 'discord.js';
import { config } from '../config';
import * as setup from './setupManager';
import { readJson, writeJson } from '../utils/storage';
import { isOwner, sendLog } from '../utils/helpers';
import { card, field } from '../utils/ui';
import { e } from '../utils/emojis';

// ── Metin yardimcilari (eski bottaki automod'dan) ─────────────────
const LINK_PATTERN =
  /(?:https?:\/\/|www\.)\S+|\b(?:discord\.gg|discord\.com\/invite|invite\.gg|dsc\.gg)\/[a-z0-9-]+\b|\b[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(?:com|net|org|gg|io|me|xyz|site|app|shop|store|online|link|tr|co|cc|dev|fun|club|vip)\b(?:\/\S*)?/gi;
const INVITE_PATTERN = /\b(?:discord\.gg|discord(?:app)?\.com\/invite|invite\.gg|dsc\.gg)\/[a-z0-9-]+/i;
const ALLOWED_MEDIA = [
  /(?:https?:\/\/)?(?:www\.)?cdn\.discordapp\.com\/attachments\/\S+/gi,
  /(?:https?:\/\/)?(?:www\.)?media\.discordapp\.net\/attachments\/\S+/gi,
  /(?:https?:\/\/)?(?:www\.)?tenor\.com\/\S+/gi,
  /(?:https?:\/\/|www\.)\S+?\.gif(?:\?\S*)?/gi,
];
const INVISIBLE = /[​-‍⁠﻿]/g;
const KUFUR_ROOTS = [
  'amk', 'aq', 'sik', 'siktir', 'orospu', 'pic', 'yarrak', 'yarak', 'tasak', 'taskak',
  'amcik', 'got', 'gotveren', 'ibne', 'kahpe', 'pezevenk', 'oc', 'amkodu',
];

function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(INVISIBLE, '')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
const compact = (v) => normalizeText(v).replace(/[^a-z0-9]+/g, '');

function findProfanity(content) {
  for (const word of normalizeText(content).split(' ')) {
    const w = word.replace(/[^a-z0-9]/g, '');
    for (const root of KUFUR_ROOTS) {
      if (w === root || (w.startsWith(root) && root.length >= 3 && w.length <= root.length + 5)) return root;
    }
  }
  return null;
}

function findBannedWord(content, words) {
  const text = normalizeText(content);
  const packed = compact(content);
  return words.find((w) => text.includes(w) || (compact(w).length >= 4 && packed.includes(compact(w)))) ?? null;
}

function domainOf(raw) {
  try {
    return new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return raw.toLowerCase();
  }
}

// ── Filtre tanimlari ──────────────────────────────────────────────
const FILTERS = {
  kufur: 'Küfür filtresi',
  link: 'Link filtresi',
  davet: 'Discord davet filtresi',
  caps: 'Büyük harf filtresi',
  flood: 'Flood / spam filtresi',
  tekrar: 'Tekrar eden mesaj filtresi',
  etiket: 'Toplu etiket filtresi',
  satir: 'Satır sınırı filtresi',
  kelime: 'Yasaklı kelime filtresi',
};

function defaultSettings() {
  return {
    enabled: true,
    filters: Object.fromEntries(Object.keys(FILTERS).map((k) => [k, false])),
    capsPercent: 70,
    floodCount: 6,
    floodSeconds: 8,
    repeatCount: 3,
    maxMentions: 4,
    maxLines: 8,
    bannedWords: [],
    allowedDomains: ['tenor.com', 'youtube.com', 'youtu.be', 'spotify.com'],
    ignoredChannelIds: [],
    ignoredRoleIds: [],
    // Ayni kisi kisa surede bu kadar ihlal yaparsa otomatik timeout yer (0 = kapali)
    autoTimeoutAfter: 5,
    autoTimeoutMinutes: 10,
  };
}

class AutoModManager {
  client: any;
  guilds: Record<string, any>;
  flood: Map<string, any>;
  repeat: Map<string, any>;
  strikes: Map<string, any>;

  constructor(client: any) {
    this.client = client;
    this.guilds = readJson('automod', {});
    this.flood = new Map();
    this.repeat = new Map();
    this.strikes = new Map();
  }

  save() {
    writeJson('automod', this.guilds);
  }

  get(guildId) {
    const current = this.guilds[guildId] ?? {};
    const defaults = defaultSettings();
    this.guilds[guildId] = { ...defaults, ...current, filters: { ...defaults.filters, ...current.filters } };
    return this.guilds[guildId];
  }

  isExempt(message, s) {
    const m = message.member;
    if (!m) return true;
    if (isOwner(m.id) || m.permissions.has(PermissionFlagsBits.ManageMessages)) return true;
    if (s.ignoredChannelIds.includes(message.channelId) || s.ignoredChannelIds.includes(message.channel.parentId)) return true;
    return s.ignoredRoleIds.some((id) => m.roles.cache.has(id));
  }

  // Ihlal varsa { reason, detail } dondurur, yoksa null.
  evaluate(message, s) {
    const content = message.content ?? '';
    const clean = ALLOWED_MEDIA.reduce((text, p) => text.replace(p, ' '), content);
    const key = `${message.guild.id}:${message.author.id}`;
    const now = Date.now();
    const f = s.filters;

    if (f.flood) {
      const list = (this.flood.get(key) ?? []).filter((t) => now - t <= s.floodSeconds * 1000);
      list.push(now);
      this.flood.set(key, list);
      if (list.length > s.floodCount) return { reason: FILTERS.flood, detail: `${s.floodSeconds} saniyede ${list.length} mesaj` };
    }

    if (!content) return null;

    if (f.satir) {
      const lines = content.split(/\r?\n/).length;
      if (lines > s.maxLines) return { reason: FILTERS.satir, detail: `${lines} satır (sınır ${s.maxLines})` };
    }

    if (f.etiket) {
      const count = message.mentions.users.size + message.mentions.roles.size + (message.mentions.everyone ? 1 : 0);
      if (count > s.maxMentions) return { reason: FILTERS.etiket, detail: `${count} etiket (sınır ${s.maxMentions})` };
    }

    if (f.caps && content.length >= 8) {
      const letters = content.replace(/[^a-zA-ZçÇğĞıİöÖşŞüÜ]/g, '');
      if (letters.length >= 6) {
        const pct = Math.round((letters.replace(/[^A-ZÇĞİÖŞÜ]/g, '').length / letters.length) * 100);
        if (pct >= s.capsPercent) return { reason: FILTERS.caps, detail: `%${pct} büyük harf` };
      }
    }

    if (f.tekrar) {
      const c = compact(content);
      const t = this.repeat.get(key) ?? { c: '', n: 0 };
      t.n = c && t.c === c ? t.n + 1 : 1;
      t.c = c;
      this.repeat.set(key, t);
      if (t.n >= s.repeatCount) return { reason: FILTERS.tekrar, detail: `${t.n} kez aynı mesaj` };
    }

    if (f.kufur) {
      const word = findProfanity(clean);
      if (word) return { reason: FILTERS.kufur, detail: `\`${word}\`` };
    }

    if (f.davet && INVITE_PATTERN.test(clean)) return { reason: FILTERS.davet, detail: 'Discord sunucu daveti' };

    if (f.link) {
      for (const raw of clean.match(LINK_PATTERN) ?? []) {
        const domain = domainOf(raw);
        if (!s.allowedDomains.some((d) => domain === d || domain.endsWith(`.${d}`))) {
          return { reason: FILTERS.link, detail: `\`${domain}\`` };
        }
      }
    }

    if (f.kelime && s.bannedWords.length) {
      const word = findBannedWord(clean, s.bannedWords);
      if (word) return { reason: FILTERS.kelime, detail: `\`${word}\`` };
    }

    return null;
  }

  // Mesaj engellendiyse true dondurur.
  async handleMessage(message) {
    const s = this.get(message.guild.id);
    if (!s.enabled || this.isExempt(message, s)) return false;

    const hit = this.evaluate(message, s);
    if (!hit) return false;

    await message.delete().catch(() => null);
    const warning = await message.channel
      .send({
        ...card({ type: 'warning', description: `${e('warn')} ${message.author}, mesajın silindi: **${hit.reason}**.` }),
        allowedMentions: { users: [message.author.id] },
      })
      .catch(() => null);
    if (warning) setTimeout(() => warning.delete().catch(() => null), 5000);

    // Ihlal sayaci (10 dakikalik pencere)
    const key = `${message.guild.id}:${message.author.id}`;
    const strikes = (this.strikes.get(key) ?? []).filter((t) => Date.now() - t < 10 * 60_000);
    strikes.push(Date.now());
    this.strikes.set(key, strikes);

    let timeoutNote = null;
    if (s.autoTimeoutAfter > 0 && strikes.length >= s.autoTimeoutAfter && message.member?.moderatable) {
      await message.member.timeout(s.autoTimeoutMinutes * 60_000, `Automod: ${strikes.length} ihlal`).catch(() => null);
      this.strikes.delete(key);
      timeoutNote = field('mute', 'İşlem', `${s.autoTimeoutMinutes} dakika zaman aşımı verildi.`);
    }

    await sendLog(
      message.guild,
      setup.get(message.guild.id, 'automodLog'),
      card({
        type: 'warning',
        emoji: 'trash',
        title: 'Automod Mesaj Sildi',
        thumbnail: message.author.displayAvatarURL({ size: 128 }),
        sections: [
          [
            field('user', 'Üye', `${message.author} (\`${message.author.id}\`)`),
            field('channel', 'Kanal', `${message.channel}`),
            field('guard', 'Filtre', hit.reason),
            field('reason', 'Detay', hit.detail),
            timeoutNote,
          ].filter(Boolean).join('\n'),
          `**Mesaj:**
>>> ${(message.content || '*boş*').slice(0, 900)}`,
        ],
      }),
    );
    return true;
  }
}

export { AutoModManager, FILTERS, normalizeText };
