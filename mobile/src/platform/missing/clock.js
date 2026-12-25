/** The server's clock, for everything that counts down to a moment the server has named. */
let offset = 0;
export const setServerTime = (serverNow) => { offset = serverNow - Date.now(); };
export const serverNow = () => Date.now() + offset;
