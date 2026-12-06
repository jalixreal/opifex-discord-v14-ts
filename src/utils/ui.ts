import {
  ActionRowBuilder,
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageActionRowComponentBuilder,
  MessageFlags,
  SectionBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  TextDisplayBuilder,
  ThumbnailBuilder,
} from 'discord.js';
import { config } from '../config';
import { e } from './emojis';

export type CardType = 'main' | 'success' | 'danger' | 'warning';

export interface CardSectionObject {
  text?: string;
  rows?: ActionRowBuilder<any>[];
}

export interface CardOptions {
  type?: CardType | string;
  accent?: number;
  title?: string;
  emoji?: string;
  description?: string;
  thumbnail?: string;
  sections?: (string | CardSectionObject | null | undefined)[];
  image?: string;
  rows?: ActionRowBuilder<any>[];
  footer?: string;
  ephemeral?: boolean;
}

const text = (content: unknown): TextDisplayBuilder =>
  new TextDisplayBuilder().setContent(String(content).slice(0, 3900));

const separator = (divider = true): SeparatorBuilder =>
  new SeparatorBuilder().setDivider(divider).setSpacing(SeparatorSpacingSize.Small);

const BRAND_FOOTER = 'Made By [Opifex Technologies](https://github.com/jalixreal) ❤️ Opifex';

export function card(o: CardOptions = {}) {
  const container = new ContainerBuilder().setAccentColor(
    o.accent ?? config.colors[o.type ?? 'main'] ?? config.colors.main,
  );
  const icon = o.emoji && e(o.emoji) ? `${e(o.emoji)} ` : '';
  const header = [o.title ? `### ${icon}${o.title}` : null, o.description].filter(Boolean).join('\n');

  if (header) {
    if (o.thumbnail) {
      container.addSectionComponents(
        new SectionBuilder()
          .addTextDisplayComponents(text(header))
          .setThumbnailAccessory(new ThumbnailBuilder().setURL(o.thumbnail)),
      );
    } else {
      container.addTextDisplayComponents(text(header));
    }
  }

  for (const section of (o.sections ?? []).filter(Boolean)) {
    if (header || container.components.length) container.addSeparatorComponents(separator());
    const body = typeof section === 'string' ? section : section?.text;
    if (body) container.addTextDisplayComponents(text(body));
    if (typeof section !== 'string' && section?.rows?.length) {
      container.addActionRowComponents(...section.rows);
    }
  }

  if (o.image) {
    container.addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(o.image)),
    );
  }

  if (o.rows?.length) {
    container.addSeparatorComponents(separator(false));
    container.addActionRowComponents(...o.rows);
  }

  if (o.footer) container.addTextDisplayComponents(text(`-# ${o.footer}`));

  if (container.components.length) container.addSeparatorComponents(separator(true));
  container.addTextDisplayComponents(text(`-# ${BRAND_FOOTER}`));

  const flags = o.ephemeral
    ? MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
    : MessageFlags.IsComponentsV2;
  return { components: [container], flags };
}

const ICONS: Record<CardType, string> = {
  success: 'yes',
  danger: 'no',
  warning: 'warn',
  main: 'info',
};

export function notice(
  type: CardType | string,
  description: string,
  title?: string | null,
  extra: Partial<CardOptions> = {},
) {
  const key = (type in ICONS ? type : 'main') as CardType;
  return card({
    type: key,
    emoji: title ? ICONS[key] : undefined,
    title: title ?? undefined,
    description: title ? description : `${e(ICONS[key])} ${description}`,
    ...extra,
  });
}

export const field = (emojiKey: string, label: string, value: unknown): string =>
  `${e(emojiKey)} **${label}:** ${value}`;
