/** The same in a browser: only Google may draw its button there, so it comes up in a small window of the page. */
import { language } from '../language';

let library = null;
const load = () => (library ??= new Promise((resolve, reject) => {
  const el = document.createElement('script');
  el.src = 'https://accounts.google.com/gsi/client';
  el.async = true;
  el.onload = () => resolve(globalThis.google.accounts.id);
  el.onerror = () => { library = null; reject(Object.assign(new Error('google'), { reason: 'failed' })); };
  document.head.append(el);
}));

export async function askGoogle({ clientId, nonce }) {
  if (globalThis.retroGoogle) return globalThis.retroGoogle({ clientId, nonce }); // the tests answer for Google
  const id = await load();
  return new Promise((resolve) => {
    const cover = document.createElement('div');
    cover.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.66)';
    const slot = document.createElement('div');
    slot.style.cssText = 'padding:26px;border-radius:18px;background:#fff';
    cover.append(slot);
    const end = (token) => { cover.remove(); resolve(token); };
    cover.onclick = (e) => { if (e.target === cover) end(null); };
    id.initialize({ client_id: clientId, nonce, callback: (answer) => end(answer.credential) });
    id.renderButton(slot, { theme: 'outline', size: 'large', text: 'continue_with', locale: language() });
    document.body.append(cover);
  });
}
export async function forgetGoogle() { globalThis.google?.accounts?.id?.disableAutoSelect?.(); }
export const googleHere = true;
