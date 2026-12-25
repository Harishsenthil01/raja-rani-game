/** The rules last used for Pass & Play, kept on this phone. */
import { getSetting, setSetting } from '../../../db/repo';
import { localGame } from './match';

export const createRulesStore = (gameId, { defaultConfig }) => ({
  readRules: async () => ({ ...defaultConfig, ...(await getSetting(`${gameId}.pass.config`)) }),
  saveRules: (rules) => { setSetting(`${gameId}.pass.config`, rules).catch(() => {}); },
});

export const { readRules, saveRules } = createRulesStore('wwe', localGame);
