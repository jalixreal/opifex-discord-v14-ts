import { config } from '../config';
import * as setup from './setupManager';
import { readJson, writeJson } from '../utils/storage';
import { sendLog } from '../utils/helpers';
import { card, field } from '../utils/ui';
import { ts } from '../utils/time';

// Sureli cezalari (mute) takip eder, suresi dolunca kaldirir ve sicil tutar.
class PunishmentManager {
  client: any;
  active: any[];
  history: Record<string, Record<string, any[]>>;
  timer: NodeJS.Timeout | null;

  constructor(client: any) {
    this.client = client;
    const data = readJson('punishments', { active: [], history: {} });
    this.active = Array.isArray(data.active) ? data.active : [];
    this.history = data.history ?? {};
    this.timer = null;
  }

  save() {
    writeJson('punishments', { active: this.active, history: this.history });
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.processExpired().catch((e) => console.error('[CEZA]', e)), 15_000);
    this.processExpired().catch(() => null);
  }

  addHistory(record) {
    const guild = (this.history[record.guildId] ??= {});
    const list = (guild[record.userId] ??= []);
    list.unshift({
      type: record.type,
      reason: record.reason,
      moderatorId: record.moderatorId,
      durationMs: record.durationMs ?? null,
      timestamp: Date.now(),
    });
    if (list.length > 50) list.length = 50;
  }

  // Aktif ceza ekler (ayni turden eski kayit varsa degistirir) ve sicile yazar.
  add(record) {
    this.active = this.active.filter(
      (r) => !(r.guildId === record.guildId && r.userId === record.userId && r.type === record.type),
    );
    if (record.endsAt) this.active.push(record);
    this.addHistory(record);
    this.save();
  }

  // Sadece sicile yazar (ban gibi suresiz cezalar icin).
  log(record) {
    this.addHistory(record);
    this.save();
  }

  remove(guildId, userId, type) {
    const before = this.active.length;
    this.active = this.active.filter((r) => !(r.guildId === guildId && r.userId === userId && r.type === type));
    if (before !== this.active.length) this.save();
    return before !== this.active.length;
  }

  getHistory(guildId, userId) {
    return this.history[guildId]?.[userId] ?? [];
  }

  async processExpired() {
    const now = Date.now();
    const expired = this.active.filter((r) => r.endsAt && r.endsAt <= now);
    if (!expired.length) return;

    this.active = this.active.filter((r) => !r.endsAt || r.endsAt > now);
    this.save();

    for (const record of expired) {
      const guild = this.client.guilds.cache.get(record.guildId);
      if (!guild) continue;
      const member = await guild.members.fetch(record.userId).catch(() => null);
      if (member && record.roleId && member.roles.cache.has(record.roleId)) {
        await member.roles.remove(record.roleId, 'Mute süresi doldu').catch(() => null);
      }
      await sendLog(
        guild,
        setup.get(guild.id, 'modLog'),
        card({
          type: 'success',
          emoji: 'yes',
          title: 'Ceza Sona Erdi',
          description: `<@${record.userId}> üyesinin cezasının süresi doldu.`,
          sections: [
            [
              field('user', 'Üye', `<@${record.userId}> (\`${record.userId}\`)`),
              field('warn', 'Biten Ceza', `\`${record.type.toUpperCase()}\``),
              field('time', 'Bitiş', ts(now, 'R')),
            ].join('\n'),
          ],
        }),
      );
    }
  }
}

export { PunishmentManager };
