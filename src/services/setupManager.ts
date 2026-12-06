import { config } from '../config';
import { readJson, writeJson } from '../utils/storage';

// .setup ile secilen sunucu ayarlari. Burada bir deger yoksa config.json'daki deger kullanilir.
// type: role (tek rol) | roles (coklu rol) | text (yazi kanali) | voice (ses kanali) | users (coklu uye)
const SECTIONS: Record<string, any> = {
  roles: {
    label: 'Yetkili Rolleri',
    emoji: 'mod',
    description: 'Hangi rollerin hangi komutları kullanabileceği',
    fields: {
      staff: { label: 'Yetkili rolleri', hint: '.say ve .sicil kullanabilir', type: 'roles', fallback: () => config.roles.staff },
      ban: { label: 'Ban yetkilileri', hint: '.ban ve .unban kullanabilir', type: 'roles', fallback: () => config.roles.ban },
      mute: { label: 'Mute yetkilileri', hint: '.mute ve .unmute kullanabilir', type: 'roles', fallback: () => config.roles.mute },
      muteRole: { label: 'Mute rolü', hint: 'Susturulana verilen rol (boşsa Discord zaman aşımı)', type: 'role', fallback: () => config.roles.muteRoleId },
    },
  },
  channels: {
    label: 'Log Kanalları',
    emoji: 'channel',
    description: 'Sistemlerin kayıt göndereceği kanallar',
    fields: {
      modLog: { label: 'Ceza logu', hint: 'Ban, mute, unmute kayıtları', type: 'text', fallback: () => config.channels.modLog },
      guardLog: { label: 'Guard logu', hint: 'Engellenen izinsiz işlemler', type: 'text', fallback: () => config.channels.guardLog },
      automodLog: { label: 'Automod logu', hint: 'Silinen mesajlar', type: 'text', fallback: () => config.channels.automodLog },
      welcome: { label: 'Giriş-çıkış kanalı', hint: 'Gelen / giden üye kartları', type: 'text', fallback: () => config.channels.welcome },
      roomLog: { label: 'Özel oda logu', hint: 'Açılan / silinen odalar', type: 'text', fallback: () => config.channels.privateRoomLog },
    },
  },
  room: {
    label: 'Özel Oda',
    emoji: 'voice',
    description: 'Özel oda sistemi kanalları',
    fields: {
      roomCreate: { label: 'Oda oluşturma kanalı', hint: 'Bu ses kanalına giren kendi odasını açar', type: 'voice', fallback: () => config.privateRoom.createChannelId },
      roomPanel: { label: 'Oda panel kanalı', hint: 'Seçince özel oda paneli buraya gönderilir', type: 'text', fallback: () => null },
    },
  },
  guard: {
    label: 'Guard / Whitelist',
    emoji: 'guard',
    description: 'Guard\'dan muaf olanlar (sadece sunucu sahibi değiştirebilir)',
    ownerOnly: true,
    fields: {
      whitelistUsers: { label: 'Güvenli üyeler', hint: 'Guard bu kişilerin işlemlerine karışmaz', type: 'users', fallback: () => [] },
      whitelistRoles: { label: 'Güvenli roller', hint: 'Bu rollere sahip olanlar guard\'dan muaf', type: 'roles', fallback: () => [] },
      guardPreserved: { label: 'Korunan roller', hint: 'Guard ceza verirken bu rolleri almaz', type: 'roles', fallback: () => config.roles.guardPreserved },
    },
  },
};

let data: Record<string, any> = readJson('setup', {});

function save() {
  writeJson('setup', data);
}

function findField(fieldKey) {
  for (const [sectionKey, section] of Object.entries(SECTIONS)) {
    if (section.fields[fieldKey]) return { sectionKey, section, field: section.fields[fieldKey] };
  }
  return null;
}

// Tek bir ayari okur (setup'ta yoksa config.json'a duser).
function get(guildId, fieldKey) {
  const guildData = data[guildId] ?? {};
  if (Object.hasOwn(guildData, fieldKey)) return guildData[fieldKey];
  return findField(fieldKey)?.field.fallback() ?? null;
}

function set(guildId, fieldKey, value) {
  (data[guildId] ??= {})[fieldKey] = value;
  save();
}

// Ayari temizler; config.json'daki varsayilana doner.
function reset(guildId, fieldKey) {
  if (data[guildId]) {
    delete data[guildId][fieldKey];
    save();
  }
}

function isMulti(type) {
  return type === 'roles' || type === 'users';
}

// Kolay kullanim icin tum ayarlar tek objede
function settings(guildId: string): Record<string, any> {
  const out: Record<string, any> = {};
  for (const section of Object.values(SECTIONS)) {
    for (const key of Object.keys(section.fields)) out[key] = get(guildId, key);
  }
  out.staff ??= [];
  out.ban ??= [];
  out.mute ??= [];
  out.whitelistUsers ??= [];
  out.whitelistRoles ??= [];
  out.guardPreserved ??= [];
  return out;
}

export { SECTIONS, findField, get, set, reset, settings, isMulti };
