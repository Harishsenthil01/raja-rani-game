import { COLORS, ICONS, LIMITS, WRONG_GUESS_RULES, defaultConfig } from '../game/config';

/** The same settings catalogue the server sends from /api/meta, built on the phone (works offline). */
export const localMeta = { defaultConfig: defaultConfig(), rules: WRONG_GUESS_RULES, icons: ICONS, colors: COLORS, limits: LIMITS };

export const OFFLINE_CONFIG_KEY = 'offline.config';
