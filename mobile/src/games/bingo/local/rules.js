/** The rules last used for Pass & Play, kept on this phone. */
import { getSetting, setSetting } from '../../../db/repo';
import { localGame } from './match';

const KEY = 'bingo.pass.config';

export const readRules = async () => ({ ...localGame.defaultConfig, ...(await getSetting(KEY)) });
export const saveRules = (rules) => { setSetting(KEY, rules).catch(() => {}); };
