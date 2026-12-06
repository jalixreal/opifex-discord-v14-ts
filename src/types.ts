import type { Client, Collection, Interaction, Message, PresenceStatusData } from 'discord.js';

export interface BotColors {
  main: number;
  success: number;
  danger: number;
  warning: number;
}

export interface BotConfig {
  token: string;
  prefix: string;
  ownerIds: Set<string>;
  presence: {
    status: PresenceStatusData;
    text: string;
  };
  colors: BotColors;
  roles: {
    staff: string[];
    ban: string[];
    mute: string[];
    muteRoleId: string | null;
    guardPreserved: string[];
  };
  channels: {
    modLog: string | null;
    guardLog: string | null;
    automodLog: string | null;
    privateRoomLog: string | null;
    welcome: string | null;
  };
  privateRoom: {
    createChannelId: string | null;
    defaultLimit: number;
  };
  say: {
    serverTag: string;
  };
  trustedBotIds: Set<string>;
  dataDir: string;
}

export interface BotManagers {
  punishments: any;
  automod: any;
  guard: any;
  rooms: any;
  stats: any;
}

export interface CommandExecuteContext {
  client: BotClient;
  message: Message;
  args: string[];
  managers: BotManagers;
}

export interface CommandInteractionContext {
  client: BotClient;
  interaction: Interaction;
  managers: BotManagers;
}

export interface BotCommand {
  name: string;
  aliases?: string[];
  description?: string;
  usage?: string;
  category?: string;
  customIdPrefix?: string;
  execute: (ctx: CommandExecuteContext) => Promise<any>;
  handleInteraction?: (ctx: CommandInteractionContext) => Promise<any>;
}

export interface BotClient extends Client {
  commands: Collection<string, BotCommand>;
}
