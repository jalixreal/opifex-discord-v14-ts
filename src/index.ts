import fs from 'node:fs';
import path from 'node:path';
import { ActivityType, Client, Collection, GatewayIntentBits, Partials } from 'discord.js';
import { config } from './config';
import { PunishmentManager } from './services/punishmentManager';
import { AutoModManager } from './services/automodManager';
import { GuardManager } from './services/guardManager';
import { PrivateRoomManager } from './services/privateRoomManager';
import { StatsManager } from './services/statsManager';
import * as welcome from './services/welcomeManager';
import { initEmojis } from './utils/emojis';
import { notice } from './utils/ui';
import type { BotClient, BotCommand, BotManagers } from './types';

if (!config.token) {
  console.error('[ERROR] DISCORD_TOKEN not found in .env. Copy .env.example to .env and configure it.');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildPresences,
  ],
  partials: [Partials.GuildMember, Partials.User],
}) as BotClient;

// ── Managers ────────────────────────────────────────────────────────
const managers: BotManagers = {
  punishments: new PunishmentManager(client),
  automod: new AutoModManager(client),
  guard: new GuardManager(client),
  rooms: new PrivateRoomManager(client),
  stats: new StatsManager(client),
};

// ── Load Commands ───────────────────────────────────────────────────
const commands = new Collection<string, BotCommand>();
const aliases = new Collection<string, string>();
const commandDir = path.join(__dirname, 'commands');

for (const file of fs
  .readdirSync(commandDir)
  .filter((f) => (f.endsWith('.js') || f.endsWith('.ts')) && !f.endsWith('.d.ts'))) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require(path.join(commandDir, file));
  const command: BotCommand = mod.default ?? mod;
  commands.set(command.name, command);
  for (const alias of command.aliases ?? []) aliases.set(alias, command.name);
}
client.commands = commands;

// ── Events ──────────────────────────────────────────────────────────
client.once('clientReady', async () => {
  console.log(`[BOT] Logged in as ${client.user?.tag} (${commands.size} commands loaded).`);
  client.user?.setPresence({
    status: config.presence.status,
    activities: config.presence.text ? [{ name: config.presence.text, type: ActivityType.Custom }] : [],
  });
  await initEmojis(client);
  managers.punishments.start();
  await managers.rooms.start();
  managers.stats.start();
});

client.on('messageCreate', async (message) => {
  if (!message.guild || message.author.bot) return;

  const blocked = await managers.automod.handleMessage(message).catch((e: unknown) => {
    console.error('[AUTOMOD]', e);
    return false;
  });
  if (blocked) return;
  managers.stats.handleMessage(message);

  if (!message.content.startsWith(config.prefix)) return;
  const args = message.content.slice(config.prefix.length).trim().split(/\s+/);
  const name = args.shift()?.toLowerCase();
  if (!name) return;

  const command = commands.get(name) ?? commands.get(aliases.get(name) ?? '');
  if (!command) return;

  try {
    await command.execute({ client, message, args, managers });
  } catch (error) {
    console.error(`[COMMAND:${command.name}]`, error);
    message.reply(notice('danger', 'Komut çalıştırılırken bir hata oluştu.')).catch(() => null);
  }
});

client.on('interactionCreate', async (interaction) => {
  if (!interaction.inGuild() || !('customId' in interaction)) return;
  const prefix = interaction.customId.split(':')[0];

  try {
    if (prefix === 'room') return await managers.rooms.handleInteraction(interaction);
    const command = commands.find((c) => c.customIdPrefix === prefix);
    if (command?.handleInteraction) await command.handleInteraction({ client, interaction, managers });
  } catch (error: any) {
    console.error('[INTERACTION]', error);
    const detail = String(error?.message ?? error).slice(0, 300);
    const payload = notice('danger', `Bir hata oluştu.\n-# ${detail}`, null, { ephemeral: true });
    if (interaction.isRepliable()) {
      (interaction.replied || interaction.deferred
        ? interaction.followUp(payload)
        : interaction.reply(payload)
      ).catch(() => null);
    }
  }
});

// Guard events
const guardEvents: Record<string, string> = {
  channelCreate: 'handleChannelCreate',
  channelDelete: 'handleChannelDelete',
  channelUpdate: 'handleChannelUpdate',
  roleCreate: 'handleRoleCreate',
  roleDelete: 'handleRoleDelete',
  roleUpdate: 'handleRoleUpdate',
  guildBanAdd: 'handleBanAdd',
  guildMemberRemove: 'handleMemberRemove',
  guildMemberAdd: 'handleMemberAdd',
  guildMemberUpdate: 'handleMemberUpdate',
  guildUpdate: 'handleGuildUpdate',
};
for (const [event, method] of Object.entries(guardEvents)) {
  client.on(event as any, (...args: any[]) =>
    managers.guard[method](...args).catch((e: unknown) => console.error(`[GUARD:${event}]`, e)),
  );
}

client.on('channelDelete', (channel) => managers.rooms.handleChannelDelete(channel));
client.on('voiceStateUpdate', (oldState, newState) => managers.stats.handleVoiceStateUpdate(oldState, newState));

// Welcome / Goodbye cards
client.on('guildMemberAdd', (member) =>
  welcome.handleMemberAdd(member).catch((e: unknown) => console.error('[WELCOME]', e)),
);
client.on('guildMemberRemove', (member) =>
  welcome.handleMemberRemove(member).catch((e: unknown) => console.error('[GOODBYE]', e)),
);
client.on('voiceStateUpdate', (oldState, newState) =>
  managers.rooms.handleVoiceStateUpdate(oldState, newState).catch((e: unknown) => console.error('[PRIVATE_ROOM]', e)),
);

client.on('error', (e) => console.error('[CLIENT]', e));
process.on('unhandledRejection', (e) => console.error('[UNHANDLED]', e));

client.login(config.token);
