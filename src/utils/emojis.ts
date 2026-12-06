// Botun tum emojileri ozel emojidir ve botun "uygulama emojisi" olarak yuklenir
// (sunucu emoji yuvasi harcamaz, bot hangi sunucuda olursa olsun gorunur).
//  - draw: src/utils/emojiIcons.js icinde cizilen ikon (ikonlarin hepsi ayni tarzda)
//  - cdn:  eski sunucudaki hareketli/ozel emojinin ID'si
// Bot her acilista emojilerin cizimini kontrol eder; cizim degistiyse eskisini silip yenisini yukler.
import crypto from 'node:crypto';
import { drawIcon, ICON_NAMES } from './emojiIcons';
import { readJson, writeJson } from './storage';

const EMOJIS = {
  ...Object.fromEntries(ICON_NAMES.map((name) => [name, { draw: name }])),
  // Eski sunucudan kalan hareketli / ozel emojiler
  star:  { cdn: '1205154511677554728', animated: true }, // sariYildiz
  heart: { cdn: '1554578137747030108' },                 // MORGANAsevgi
  party: { cdn: '1205154503993856010', animated: true }, // KonfetiGif
};

// Yukleme basarisiz olursa (internet, limit vb.) mesaj bozuk gorunmesin diye son care
const LAST_RESORT = { yes: '+', no: '-', dot: '•', arrow: '›' };

const PREFIX = 'mb_';
const loaded = new Map(); // anahtar -> { id, name, animated }

async function source(def) {
  if (def.cdn) {
    return {
      attachment: `https://cdn.discordapp.com/emojis/${def.cdn}.${def.animated ? 'gif' : 'png'}?size=128`,
      hash: `cdn:${def.cdn}`,
    };
  }
  const buffer = await drawIcon(def.draw);
  return { attachment: buffer, hash: crypto.createHash('sha1').update(buffer).digest('hex') };
}

async function initEmojis(client) {
  const app = client.application;
  await app.fetch().catch(() => null);
  const existing = await app.emojis.fetch().catch(() => null);
  if (!existing) {
    console.warn('[EMOJI] Uygulama emojileri okunamadi.');
    return;
  }

  const hashes = readJson('emojis', {}); // emoji adi -> cizim ozeti
  const wanted = new Set(Object.keys(EMOJIS).map((k) => `${PREFIX}${k}`));
  let created = 0;
  let replaced = 0;

  // Artik kullanilmayan eski bot emojilerini temizle
  for (const emoji of existing.values()) {
    if (emoji.name.startsWith(PREFIX) && !wanted.has(emoji.name)) {
      await emoji.delete().catch(() => null);
      delete hashes[emoji.name];
    }
  }

  for (const [key, def] of Object.entries(EMOJIS)) {
    const name = `${PREFIX}${key}`;
    let emoji = existing.find((x) => x.name === name);
    try {
      const { attachment, hash } = await source(def);
      const outdated = emoji && hashes[name] !== hash;
      if (outdated) {
        // Tasarim degismis: eskisini sil, yenisini yukle
        await emoji.delete();
        emoji = null;
      }
      if (!emoji) {
        emoji = await app.emojis.create({ attachment, name });
        if (outdated) replaced++;
        else created++;
      }
      hashes[name] = hash;
    } catch (error) {
      console.warn(`[EMOJI] ${name} yuklenemedi: ${error.message}`);
      if (!emoji) continue;
    }
    loaded.set(key, { id: emoji.id, name: emoji.name, animated: emoji.animated });
  }

  writeJson('emojis', hashes);
  const total = Object.keys(EMOJIS).length;
  const changes = [created && `${created} yuklendi`, replaced && `${replaced} guncellendi`].filter(Boolean).join(', ');
  console.log(`[EMOJI] ${loaded.size}/${total} ozel emoji hazir${changes ? ` (${changes})` : ''}.`);
}

// Mesaj icinde kullanilacak emoji: e('yes') -> <:mb_yes:123...>
function e(key) {
  const emoji = loaded.get(key);
  if (!emoji) return LAST_RESORT[key] ?? '';
  return `<${emoji.animated ? 'a' : ''}:${emoji.name}:${emoji.id}>`;
}

// Buton ve menulerde kullanilacak emoji objesi
function buttonEmoji(key) {
  const emoji = loaded.get(key);
  return emoji ? { id: emoji.id, name: emoji.name, animated: Boolean(emoji.animated) } : undefined;
}

// Butona emoji varsa ekler (yuklenemediyse butonu bozmamak icin bos birakir)
function withEmoji(builder, key) {
  const emoji = buttonEmoji(key);
  if (emoji) builder.setEmoji(emoji);
  return builder;
}

export { EMOJIS, initEmojis, e, buttonEmoji, withEmoji };
