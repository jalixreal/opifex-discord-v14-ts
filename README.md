<div align="center">

<img src="./assets/hero-banner.svg" alt="Opifex Discord v14 TypeScript Starter Banner" width="100%" />

<br />

<p>
  <img src="https://img.shields.io/badge/TypeScript-5.8-0f0c29?style=for-the-badge&logo=typescript&logoColor=b9adff" alt="TypeScript" />
  <img src="https://img.shields.io/badge/discord.js-v14%20Components%20V2-0f0c29?style=for-the-badge&logo=discord&logoColor=b9adff" alt="discord.js v14" />
  <img src="https://img.shields.io/badge/Canvas-@napi--rs/canvas-0f0c29?style=for-the-badge&color=7c6cff" alt="Canvas" />
  <img src="https://img.shields.io/badge/License-MIT-0f0c29?style=for-the-badge&color=3ddc97" alt="MIT License" />
</p>

**A modular, all-in-one TypeScript `discord.js v14` bot with Moderation, Anti-Raid Guard, AutoMod, Private Voice Rooms, Activity Analytics, Rich Canvas Cards, and Discord Components V2 UI.**

</div>

---

## Features

- **Moderation & Records** — `.ban`, `.unban`, `.mute` (timed timeout or mute role), `.unmute`, and `.sicil` punishment history.
- **Anti-Raid Guard System** — Real-time protection against unauthorized channel, role, ban, kick, bot-add, and guild changes with interactive `.guard` & `.whitelist` controls.
- **Interactive AutoMod Panel** — Button-driven `.automod` dashboard for flood, caps, links, bad words, and exempt roles/channels.
- **Private Voice Rooms** — Join-to-create voice channels with an interactive `.oda` management panel (lock, rename, limit, kick, transfer).
- **Rich Canvas Cards (`@napi-rs/canvas`)** — Custom-rendered `.say` live server overview, `.profil`, `.stat`, `.top`, `.ship` compatibility cards, `.spo` Spotify Now Playing cards, and Welcome/Goodbye cards.
- **Interactive `.setup` Wizard** — Configure staff roles, log channels, private rooms, and guard whitelist directly inside Discord menus (overrides `config.json`).
- **Discord Components V2** — Built natively with `ContainerBuilder`, `SectionBuilder`, `SeparatorBuilder`, and `TextDisplayBuilder`.

---

## Quick Start

### 1. Prerequisites

- **Node.js 20+**
- A Discord Bot application from the [Discord Developer Portal](https://discord.com/developers/applications) with the following **Privileged Gateway Intents** enabled:
  - `Presence Intent`
  - `Server Members Intent`
  - `Message Content Intent`

### 2. Installation

```bash
git clone https://github.com/jalixreal/opifex-discord-v14-ts.git
cd opifex-discord-v14-ts
npm install
```

### 3. Configuration

1. Copy `.env.example` to `.env` and add your bot token:
   ```env
   DISCORD_TOKEN=YOUR_DISCORD_BOT_TOKEN_HERE
   ```
2. Edit `config.json` (see `config.example.json` for descriptions of every field) — **or** leave IDs empty and configure everything interactively in Discord using `.setup`.

| Field | Description |
| :--- | :--- |
| `prefix` | Command prefix (default: `.`) |
| `ownerIds` | Array of Discord user IDs with full bot owner privileges |
| `roles.staffRoleIds` | Roles allowed to use `.say`, `.sicil`, `.mute` |
| `roles.banRoleIds` / `muteRoleIds` | Roles allowed to ban / mute members |
| `roles.muteRoleId` | Optional mute role ID (leave empty to use native Discord timeout) |
| `roles.guardPreservedRoleIds` | Roles preserved when Guard strips roles from an offender |
| `channels.*` | Log channel IDs for moderation, guard, automod, private rooms, and welcome cards |
| `privateRoom.createChannelId` | Voice channel ID that triggers Join-to-Create private rooms |
| `trustedBotIds` | Bot IDs exempted from Guard actions |

### 4. Build & Run

```bash
# Verify TypeScript compilation & all 17 commands without connecting to Discord
npm run check

# Development mode (hot reload with tsx)
npm run dev

# Production build & start
npm run build
npm start
```

---

## Commands

| Command | Description |
| :--- | :--- |
| `.setup` | Interactive menu to configure roles, log channels, private rooms & guard |
| `.yardim` | Categorized help panel |
| `.say` | Live server analytics canvas card |
| `.profil [@member]` | Member profile card |
| `.stat [@member]` | Voice & message activity analytics |
| `.top` | Server activity leaderboard |
| `.ship [@member]` | Compatibility card (random partner if omitted) |
| `.spo [@member]` | Live Spotify Now Playing card |
| `.ban @member [reason]` / `.unban <id>` | Ban or unban a user |
| `.mute @member <duration> [reason]` / `.unmute @member` | Timed mute / unmute |
| `.sicil @member` | View moderation history |
| `.automod` | Interactive AutoMod filter panel |
| `.guard` | Interactive Anti-Raid Guard panel (owner only) |
| `.whitelist add/remove @member/@role` | Manage Guard whitelist |
| `.oda` | Send the Private Voice Room control panel |

---

## Project Structure

```text
opifex-discord-v14-ts/
├── src/
│   ├── index.ts              # Bot bootstrap, command loader & event wiring
│   ├── config.ts             # Typed configuration loader
│   ├── types.ts              # Shared TypeScript interfaces
│   ├── commands/             # 17 modular commands
│   ├── services/             # Guard, AutoMod, Private Rooms, Stats & Canvas card services
│   └── utils/                # Components V2 UI, Canvas engine, atomic JSON storage, emojis
├── scripts/
│   └── check.ts              # Offline verification script (loads all compiled modules & commands)
├── config.json               # Clean default config (zero hardcoded IDs)
├── config.example.json       # Fully documented config reference
├── .env.example              # Environment variable template
└── tsconfig.json
```

---

<div align="center">
  <sub>Made By <a href="https://github.com/jalixreal">Opifex Technologies</a> ❤️ Opifex</sub>
</div>
