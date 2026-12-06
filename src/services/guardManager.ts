import { AuditLogEvent, PermissionFlagsBits } from 'discord.js';
import { config } from '../config';
import * as setup from './setupManager';
import { readJson, writeJson } from '../utils/storage';
import { sendLog } from '../utils/helpers';
import { card, field } from '../utils/ui';
import { ts } from '../utils/time';

const GUARDS = {
  kanal: 'Kanal koruması (aç/sil/düzenle)',
  rol: 'Rol koruması (aç/sil/düzenle)',
  ban: 'Sağ tık ban koruması',
  kick: 'Sağ tık kick koruması',
  bot: 'İzinsiz bot ekleme koruması',
  yetki: 'Tehlikeli yetki verme koruması',
  sunucu: 'Sunucu ayarları koruması (isim/ikon)',
};

const DANGEROUS_PERMS = [
  PermissionFlagsBits.Administrator,
  PermissionFlagsBits.BanMembers,
  PermissionFlagsBits.KickMembers,
  PermissionFlagsBits.ManageGuild,
  PermissionFlagsBits.ManageRoles,
  PermissionFlagsBits.ManageChannels,
  PermissionFlagsBits.ManageWebhooks,
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isDangerousRole = (role) => DANGEROUS_PERMS.some((p) => role.permissions.has(p));

class GuardManager {
  client: any;
  guilds: Record<string, any>;
  roleSnapshots: Map<string, any>;

  constructor(client: any) {
    this.client = client;
    this.guilds = readJson('guard', {});
    // Silinen rollerin uyelerini geri verebilmek icin rol -> uye listesi anlik goruntusu
    this.roleSnapshots = new Map();
    setInterval(() => this.snapshotRoles(), 10 * 60_000).unref();
    client.once('clientReady', async () => {
      for (const guild of client.guilds.cache.values()) await guild.members.fetch().catch(() => null);
      this.snapshotRoles();
    });
  }

  save() {
    writeJson('guard', this.guilds);
  }

  get(guildId) {
    const current = this.guilds[guildId] ?? {};
    this.guilds[guildId] = {
      enabled: true,
      punishment: 'rol', // 'rol' = yetkili rollerini al, 'ban' = sunucudan yasakla
      strippedRoles: {},
      ...current,
    };
    // guards alanini her zaman tam tut (yeni eklenen korumalar varsayilan acik gelir)
    this.guilds[guildId].guards = { ...Object.fromEntries(Object.keys(GUARDS).map((k) => [k, true])), ...current.guards };
    return this.guilds[guildId];
  }

  isOn(guildId, key) {
    const s = this.get(guildId);
    return s.enabled && s.guards[key];
  }

  isWhitelisted(guild, userId) {
    if (!userId) return true;
    if (userId === this.client.user.id || userId === guild.ownerId) return true;
    if (config.ownerIds.has(userId) || config.trustedBotIds.has(userId)) return true;
    const { whitelistUsers, whitelistRoles } = setup.settings(guild.id);
    if (whitelistUsers.includes(userId)) return true;
    const member = guild.members.cache.get(userId);
    return Boolean(member && whitelistRoles.some((id) => member.roles.cache.has(id)));
  }

  snapshotRoles() {
    for (const guild of this.client.guilds.cache.values()) {
      for (const role of guild.roles.cache.values()) {
        if (role.id === guild.id || role.managed) continue;
        this.roleSnapshots.set(role.id, [...role.members.keys()]);
      }
    }
  }

  // Audit log'dan islemi yapan kisiyi bulur (log gec dusebildigi icin birkac kez dener).
  async findExecutor(guild, type, targetId, attempts = 6) {
    for (let i = 0; i < attempts; i++) {
      const logs = await guild.fetchAuditLogs({ type, limit: 10 }).catch(() => null);
      const entry = logs?.entries.find(
        (e) => (!targetId || e.targetId === targetId || e.target?.id === targetId) && Date.now() - e.createdTimestamp < 30_000,
      );
      if (entry?.executorId) return entry.executorId;
      await sleep(400);
    }
    return null;
  }

  // Islemi yapani cezalandirir.
  async punish(guild, executorId, action) {
    const s = this.get(guild.id);
    const member = await guild.members.fetch(executorId).catch(() => null);
    if (!member) return 'Üye sunucuda bulunamadı.';

    if (s.punishment === 'ban') {
      return member
        .ban({ reason: `Guard: ${action}` })
        .then(() => 'Sunucudan yasaklandı.')
        .catch((e) => `Yasaklanamadı: ${e.message}`);
    }

    const me = guild.members.me;
    const preserved = new Set([guild.id, ...setup.settings(guild.id).guardPreserved]);
    const removable = member.roles.cache.filter(
      (r) => !preserved.has(r.id) && !r.managed && r.position < me.roles.highest.position,
    );
    if (!removable.size) return 'Alınabilecek rolü yoktu.';

    await member.roles.remove([...removable.keys()], `Guard: ${action}`).catch(() => null);
    s.strippedRoles[executorId] = { roleIds: [...removable.keys()], action, at: Date.now() };
    this.save();
    return `${removable.size} rolü alındı. (\`.guard rolver @üye\` ile geri verilebilir)`;
  }

  async report(guild, { title, executorId, target, actions, punishment }) {
    const executor = await this.client.users.fetch(executorId).catch(() => null);
    await sendLog(
      guild,
      setup.get(guild.id, 'guardLog'),
      card({
        type: 'danger',
        emoji: 'guard',
        title,
        thumbnail: executor?.displayAvatarURL({ size: 128 }),
        description: `<@${executorId}> izinsiz bir işlem yaptı ve guard devreye girdi.`,
        sections: [
          [
            field('mod', 'Yapan', `<@${executorId}> (\`${executorId}\`)`),
            field('arrow', 'Hedef', target),
            field('time', 'Zaman', ts(Date.now(), 'R')),
          ].join('\n'),
          [`> ${field('yes', 'Geri alma', actions)}`, `> ${field('lock', 'Yaptırım', punishment)}`].join('\n'),
        ],
      }),
    );
  }

  // Ortak akis: yapani bul → whitelist kontrolu → geri al → cezalandir → logla
  async handle(guild: any, key: string, auditType: any, targetId: any, { title, target, revert, attempts }: { title: string; target: string; revert?: () => Promise<string>; attempts?: number }) {
    if (!this.isOn(guild.id, key)) return;
    const executorId = await this.findExecutor(guild, auditType, targetId, attempts);
    if (!executorId || this.isWhitelisted(guild, executorId)) return;

    const punishment = await this.punish(guild, executorId, title);
    let actions = 'Gerek yok';
    try {
      actions = (await revert?.()) ?? actions;
    } catch (e) {
      actions = `Başarısız: ${e.message}`;
    }
    await this.report(guild, { title, executorId, target, actions, punishment });
  }

  // ── Kanal ───────────────────────────────────────────────────────
  handleChannelCreate(channel) {
    if (!channel.guild) return Promise.resolve();
    return this.handle(channel.guild, 'kanal', AuditLogEvent.ChannelCreate, channel.id, {
      title: 'İzinsiz Kanal Açıldı',
      target: `\`#${channel.name}\``,
      revert: async () => {
        await channel.delete('Guard: izinsiz kanal');
        return 'Kanal silindi.';
      },
    });
  }

  handleChannelDelete(channel) {
    if (!channel.guild) return Promise.resolve();
    return this.handle(channel.guild, 'kanal', AuditLogEvent.ChannelDelete, channel.id, {
      title: 'İzinsiz Kanal Silindi',
      target: `\`#${channel.name}\``,
      revert: async () => {
        const clone = await channel.clone({ reason: 'Guard: silinen kanal geri açıldı' });
        await clone.setPosition(channel.rawPosition).catch(() => null);
        return `Kanal yeniden oluşturuldu: ${clone}`;
      },
    });
  }

  handleChannelUpdate(oldChannel, newChannel) {
    if (!newChannel.guild) return Promise.resolve();
    return this.handle(newChannel.guild, 'kanal', AuditLogEvent.ChannelUpdate, newChannel.id, {
      title: 'İzinsiz Kanal Düzenlendi',
      target: `${newChannel}`,
      revert: async () => {
        const data: Record<string, any> = { name: oldChannel.name, parent: oldChannel.parentId, permissionOverwrites: oldChannel.permissionOverwrites.cache };
        if ('topic' in oldChannel) data.topic = oldChannel.topic;
        if ('nsfw' in oldChannel) data.nsfw = oldChannel.nsfw;
        if ('rateLimitPerUser' in oldChannel) data.rateLimitPerUser = oldChannel.rateLimitPerUser;
        if ('bitrate' in oldChannel) data.bitrate = oldChannel.bitrate;
        if ('userLimit' in oldChannel) data.userLimit = oldChannel.userLimit;
        await newChannel.edit({ ...data, reason: 'Guard: kanal ayarları geri alındı' });
        return 'Kanal eski haline getirildi.';
      },
    });
  }

  // ── Rol ─────────────────────────────────────────────────────────
  handleRoleCreate(role) {
    if (role.managed) return Promise.resolve();
    return this.handle(role.guild, 'rol', AuditLogEvent.RoleCreate, role.id, {
      title: 'İzinsiz Rol Açıldı',
      target: `\`@${role.name}\``,
      revert: async () => {
        await role.delete('Guard: izinsiz rol');
        return 'Rol silindi.';
      },
    });
  }

  handleRoleDelete(role) {
    if (role.managed) return Promise.resolve();
    const memberIds = this.roleSnapshots.get(role.id) ?? [];
    return this.handle(role.guild, 'rol', AuditLogEvent.RoleDelete, role.id, {
      title: 'İzinsiz Rol Silindi',
      target: `\`@${role.name}\``,
      revert: async () => {
        const created = await role.guild.roles.create({
          name: role.name,
          colors: role.colors,
          hoist: role.hoist,
          mentionable: role.mentionable,
          permissions: role.permissions,
          reason: 'Guard: silinen rol geri açıldı',
        });
        await created.setPosition(role.position).catch(() => null);
        let given = 0;
        for (const id of memberIds) {
          const m = await role.guild.members.fetch(id).catch(() => null);
          if (m && (await m.roles.add(created, 'Guard: rol geri dağıtıldı').then(() => true).catch(() => false))) given++;
        }
        this.roleSnapshots.set(created.id, memberIds);
        return `Rol yeniden oluşturuldu: ${created} — ${given}/${memberIds.length} üyeye geri verildi.`;
      },
    });
  }

  handleRoleUpdate(oldRole, newRole) {
    if (newRole.managed) return Promise.resolve();
    const changed =
      oldRole.name !== newRole.name ||
      oldRole.permissions.bitfield !== newRole.permissions.bitfield ||
      oldRole.hexColor !== newRole.hexColor ||
      oldRole.hoist !== newRole.hoist ||
      oldRole.mentionable !== newRole.mentionable;
    if (!changed) return Promise.resolve(); // sadece pozisyon kaymasi
    return this.handle(newRole.guild, 'rol', AuditLogEvent.RoleUpdate, newRole.id, {
      title: 'İzinsiz Rol Düzenlendi',
      target: `${newRole}`,
      revert: async () => {
        await newRole.edit({
          name: oldRole.name,
          colors: oldRole.colors,
          hoist: oldRole.hoist,
          mentionable: oldRole.mentionable,
          permissions: oldRole.permissions,
          reason: 'Guard: rol ayarları geri alındı',
        });
        return 'Rol eski haline getirildi.';
      },
    });
  }

  // ── Uye ─────────────────────────────────────────────────────────
  handleBanAdd(ban) {
    return this.handle(ban.guild, 'ban', AuditLogEvent.MemberBanAdd, ban.user.id, {
      title: 'İzinsiz Ban Atıldı',
      target: `<@${ban.user.id}> (\`${ban.user.id}\`)`,
      revert: async () => {
        await ban.guild.members.unban(ban.user.id, 'Guard: izinsiz ban geri alındı');
        return 'Yasak kaldırıldı.';
      },
    });
  }

  handleMemberRemove(member) {
    return this.handle(member.guild, 'kick', AuditLogEvent.MemberKick, member.id, {
      title: 'İzinsiz Kick Atıldı',
      attempts: 2, // her cikista audit log'a bakildigi icin az deneme
      target: `<@${member.id}> (\`${member.id}\`)`,
      revert: async () => 'Kick geri alınamaz, yalnızca yapan cezalandırıldı.',
    });
  }

  handleMemberAdd(member) {
    if (!member.user.bot) return Promise.resolve();
    return this.handle(member.guild, 'bot', AuditLogEvent.BotAdd, member.id, {
      title: 'İzinsiz Bot Eklendi',
      target: `<@${member.id}> (\`${member.user.tag}\`)`,
      revert: async () => {
        await member.ban({ reason: 'Guard: izinsiz bot' });
        return 'Bot sunucudan yasaklandı.';
      },
    });
  }

  handleMemberUpdate(oldMember, newMember) {
    const added = newMember.roles.cache.filter((r) => !oldMember.roles.cache.has(r.id) && isDangerousRole(r));
    if (!added.size) return Promise.resolve();
    return this.handle(newMember.guild, 'yetki', AuditLogEvent.MemberRoleUpdate, newMember.id, {
      title: 'İzinsiz Yetkili Rol Verildi',
      target: `${newMember} ← ${added.map((r) => r.toString()).join(', ')}`,
      revert: async () => {
        await newMember.roles.remove([...added.keys()], 'Guard: izinsiz yetki geri alındı');
        return 'Verilen yetkili roller geri alındı.';
      },
    });
  }

  handleGuildUpdate(oldGuild, newGuild) {
    if (oldGuild.name === newGuild.name && oldGuild.icon === newGuild.icon) return Promise.resolve();
    return this.handle(newGuild, 'sunucu', AuditLogEvent.GuildUpdate, newGuild.id, {
      title: 'İzinsiz Sunucu Düzenlemesi',
      target: `\`${oldGuild.name}\``,
      revert: async () => {
        if (oldGuild.name !== newGuild.name) await newGuild.setName(oldGuild.name, 'Guard');
        if (oldGuild.icon !== newGuild.icon) await newGuild.setIcon(oldGuild.iconURL({ extension: 'png', size: 1024 }), 'Guard');
        return 'Sunucu adı/ikonu geri alındı.';
      },
    });
  }
}

export { GuardManager, GUARDS };
