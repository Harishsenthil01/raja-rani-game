// The two things the rules (engine.js) need from wherever they run. This is the server's version;
// the phone has its own for Pass & Play (mobile/src/games/wwe/local/host.js).

import { randomInt as secure } from 'node:crypto';

export { PlayError } from '../../platform/errors.js';

/** A fair random whole number from 0 up to, not including, n. */
export const randomInt = (n) => secure(n);
