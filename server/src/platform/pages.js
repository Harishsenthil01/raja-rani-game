import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import PRIVACY from './privacy.js';

/**
 * The few web pages of the server, in the look of the app's sign-in page:
 *
 *   /auth/action?…       opened by the links in Firebase's emails (firebase.js): a new password, typed twice, or an address
 *                        that is confirmed; and then back to the app
 *   /privacy             what the app keeps       } Google Play and the App Store ask for these two; their
 *   /delete-account      goodbye without the app  } addresses go into the store listings
 *
 * CONTACT_EMAIL is the address people can write to.
 */
const UPDATED = '25 December 2026';
const LOGO = fileURLToPath(new URL('./wordmark.png', import.meta.url)); // a copy of mobile/assets/logo/wordmark.png
const safe = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const STYLE = `
  :root { color-scheme: dark; }
  * { box-sizing: border-box; } [hidden] { display: none !important; }
  body { margin: 0; min-height: 100vh; background: radial-gradient(120% 70% at 50% 0, #11424a, #081b1f 62%) no-repeat #081b1f; color: #fff1d6; font: 17px/1.6 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
  main { max-width: 640px; margin: 0 auto; padding: 36px 20px 64px; } main.small { max-width: 460px; }
  .logo { display: block; width: 195px; height: 36px; margin: 0 0 22px; } .small .logo { margin: 0 auto 26px; }
  h1 { font-size: 28px; line-height: 1.25; margin: 0 0 8px; } h1:focus { outline: none; } h2 { font-size: 20px; margin: 32px 0 4px; }
  p { margin: 0 0 12px; } a { color: #ffb866; } .soft { color: #b4cbc8; }
  .card, form.box { padding: 24px 22px; border: 1px solid rgba(255,241,214,.18); border-radius: 22px; background: #0f2c32; }
  form { display: grid; gap: 16px; margin-top: 20px; }
  .field { display: grid; gap: 6px; } label { font-weight: 600; font-size: 15px; color: #b4cbc8; }
  input, select { width: 100%; font: inherit; color: inherit; padding: 13px 14px; border-radius: 14px; border: 1px solid rgba(255,241,214,.26); background: #061518; }
  input::placeholder { color: #82a09e; }
  .secret { position: relative; } .secret input { padding-right: 54px; } input::-ms-reveal { display: none; }
  .eye { position: absolute; right: 4px; top: 50%; transform: translateY(-50%); width: 46px; height: 46px; display: grid; place-items: center; padding: 0; border: 0; border-radius: 12px; background: none; color: #b4cbc8; cursor: pointer; }
  .eye svg { width: 22px; height: 22px; } .eye[aria-pressed=false] .off, .eye[aria-pressed=true] .on { display: none; }
  .go { display: block; width: 100%; text-align: center; text-decoration: none; font: inherit; font-weight: 700; color: #2b1300; background: linear-gradient(#ffb04a, #ff8430); border: 1px solid #ffcf93; border-radius: 999px; padding: 13px; cursor: pointer; }
  .go.danger { color: #ffe3de; background: linear-gradient(#7c2620, #5f1b17); border-color: rgba(255,141,127,.55); }
  .go:disabled { opacity: .5; cursor: default; } input:focus-visible, select:focus-visible, button:focus-visible, a:focus-visible { outline: 3px solid #ffb866; outline-offset: 2px; }
  [role=status], [role=alert] { min-height: 1.6em; margin: 0; } [role=alert] { color: #ff8d7f; }
  .list { display: grid; gap: 10px; }
  .mark { width: 54px; height: 54px; border-radius: 50%; display: grid; place-items: center; margin: 0 0 14px; color: #4fe0a2; background: rgba(79,224,162,.14); } .mark svg { width: 28px; height: 28px; }
  .mark.old { color: #ffb866; background: rgba(255,154,46,.14); }`;

const icon = (paths, more = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${more}>${paths}</svg>`;
const EYE = icon('<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>', ' class="on"')
  + icon('<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>', ' class="off"');
const CHECK = icon('<path d="M20 6 9 17l-5-5"/>');
const CLOCK = icon('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>');

/** A box for a password, with an eye to see what one is typing. */
const secret = (id, label, autocomplete, placeholder = '') => `<div class="field"><label for="${id}">${label}</label><div class="secret">
  <input id="${id}" name="${id}" type="password" autocomplete="${autocomplete}" autocapitalize="none" spellcheck="false" maxlength="100" placeholder="${placeholder}" required>
  <button type="button" class="eye" aria-label="Show password" aria-pressed="false">${EYE}</button></div></div>`;

const SHARED = `
  for (const eye of document.querySelectorAll('.eye')) eye.addEventListener('click', () => {
    const input = eye.previousElementSibling, show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    eye.setAttribute('aria-pressed', show);
    eye.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });
  const ask = async (path, body, token) => {
    let res;
    try { res = await fetch('/api' + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) }, body: JSON.stringify(body) }); } catch { throw new Error('No connection. Please try again.'); }
    const answer = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(answer.error || 'That didn’t work. Please try again.'), { status: res.status });
    return answer;
  };`;

const DELETE = `${SHARED}
  const form = document.querySelector('form'), said = document.querySelector('[role=status]'), button = document.querySelector('.go');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const { username, password } = Object.fromEntries(new FormData(form));
    button.disabled = true;
    said.textContent = 'One moment…';
    try {
      const { token } = await ask('/auth/login', { username, password });
      await ask('/me/delete', { password }, token);
      form.reset();
      said.textContent = 'Your account is deleted.';
    } catch (err) {
      said.textContent = err.message;
      button.disabled = false;
    }
  });`;

// Firebase puts what the link is for (`mode`) and its secret (`oobCode`) into the address. Our server asks Firebase about it.
const ACTION = `${SHARED}
  const asked = new URLSearchParams(location.search), code = asked.get('oobCode') || '', confirming = asked.get('mode') === 'verifyEmail';
  const form = document.querySelector('form'), said = form.querySelector('[role=alert]'), button = form.querySelector('.go'), which = document.querySelector('#which');
  const [first, second] = form.querySelectorAll('.secret input');
  const android = /Android/.test(navigator.userAgent), phone = android || /iPhone|iPad|iPod/.test(navigator.userAgent);
  const show = (id) => {
    for (const part of document.querySelectorAll('section')) part.hidden = part.id !== id;
    document.querySelector('#' + id + ' h1')?.focus();
  };
  const wrong = (text, input) => { said.textContent = text; button.disabled = false; input?.focus(); };
  const old = () => { document.querySelector(confirming ? '#why-reset' : '#why-confirm').hidden = true; show('old'); };
  const failed = (err) => (err.status === 400 ? old() : show('busy'));
  /** Shows that it worked, with the way back into the app. It opens by itself where the browser lets it. */
  const done = (id, page) => {
    history.replaceState(null, '', location.pathname);
    form.reset();
    const app = document.querySelector('#' + id + ' .go');
    app.href = android ? 'intent://' + page + '#Intent;scheme=rajarani;end' : 'rajarani://' + page;
    app.hidden = !phone;
    show(id);
    if (phone) setTimeout(() => { location.href = app.href; }, 1400);
  };
  const confirm = async (username) => {
    show('wait');
    try { await ask('/auth/link/use', { code, username }); done('confirmed', 'settings'); } catch (err) { failed(err); }
  };
  const start = async () => {
    show('wait');
    try {
      const { kind, email, usernames } = await ask('/auth/link', { code });
      if (kind === 'confirm' && usernames.length === 1) return confirm(usernames[0]);
      if (kind === 'confirm') {
        document.querySelector('#address').textContent = email;
        document.querySelector('#names').replaceChildren(...usernames.map((name) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'go'; b.textContent = name; b.addEventListener('click', () => confirm(name)); return b; }));
        return show('mine');
      }
      which.replaceChildren(...usernames.map((name) => new Option(name)));
      document.querySelector('#several').hidden = usernames.length < 2;
      document.querySelector('#one').hidden = usernames.length > 1;
      document.querySelector('#who').textContent = usernames[0];
      show('new');
      first.focus();
    } catch (err) { failed(err); }
  };
  document.querySelector('#again').addEventListener('click', start);
  second.addEventListener('blur', () => { if (second.value && first.value !== second.value) said.textContent = 'The two passwords are not the same.'; });
  for (const input of [first, second]) input.addEventListener('input', () => { said.textContent = ''; });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (first.value.length < 6) return wrong('Use at least 6 characters.', first);
    if (first.value !== second.value) return wrong('The two passwords are not the same.', second);
    button.disabled = true;
    said.textContent = '';
    try {
      const { username } = await ask('/auth/link/use', { code, username: which.value, password: first.value });
      done('done', 'login?reset=1&name=' + encodeURIComponent(username));
    } catch (err) {
      if (/link/.test(err.message)) old(); else wrong(err.message);
    }
  });
  start();`;

export function pages({ contact = process.env.CONTACT_EMAIL } = {}) {
  const write = contact ? `<p>Questions? Write to <a href="mailto:${safe(contact)}">${safe(contact)}</a>.</p>` : '';
  const show = (title, body, { script, small, store } = {}) => (req, res) => {
    const nonce = crypto.randomBytes(16).toString('base64');
    res.set({
      'Content-Security-Policy': `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; connect-src 'self'; img-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'`,
      'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': store ?? 'no-cache',
    });
    res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} · Retro Game</title><style>${STYLE}</style></head><body><main${small ? ' class="small"' : ''}><img class="logo" src="/wordmark.png" width="195" height="36" alt="Retro Game">${small ? '' : `<h1>${title}</h1>`}${body}</main>${script ? `<script nonce="${nonce}">${script}</script>` : ''}</body></html>`);
  };
  const en = (key) => safe(PRIVACY[key][0]);
  const parts = Object.keys(PRIVACY).filter((k) => k.endsWith('.title')).map((k) => k.slice(0, -6));

  const router = express.Router();
  router.get('/wordmark.png', (req, res) => res.sendFile(LOGO, { maxAge: '7d' }));
  router.get('/auth/action', show('Your account', `<div class="card">
    <section id="wait"><p class="soft">One moment…</p><noscript><p>This page needs JavaScript.</p></noscript></section>
    <section id="new" hidden>
      <h1 tabindex="-1">New password</h1>
      <p class="soft" id="one">For your account <b id="who"></b></p>
      <form novalidate>
        <div class="field" id="several" hidden><label for="which">Your account</label><select id="which" name="username" autocomplete="username"></select></div>
        ${secret('password', 'New password', 'new-password', 'At least 6 characters')}
        ${secret('confirm', 'Confirm new password', 'new-password', 'The same once more')}
        <p role="alert"></p><button class="go">Save new password</button>
      </form>
    </section>
    <section id="done" hidden>
      <div class="mark">${CHECK}</div>
      <h1 tabindex="-1">Your new password is saved</h1>
      <p>Now sign in with it in the Retro Game app. Every phone that was signed in has to sign in again.</p>
      <a class="go" href="rajarani://login">Go to sign in</a>
    </section>
    <section id="mine" hidden>
      <h1 tabindex="-1">Which account is yours?</h1>
      <p class="soft">More than one names <b id="address"></b>. The one you pick keeps it.</p>
      <div id="names" class="list"></div>
    </section>
    <section id="confirmed" hidden>
      <div class="mark">${CHECK}</div>
      <h1 tabindex="-1">Your email is confirmed</h1>
      <p>If you ever forget your password, we’ll send the way back in to this address.</p>
      <a class="go" href="rajarani://settings">Back to the app</a>
    </section>
    <section id="old" hidden>
      <div class="mark old">${CLOCK}</div>
      <h1 tabindex="-1">This link doesn’t work any more</h1>
      <p>Every link works once, and only for a short time.</p>
      <p id="why-reset">Open the app, tap <b>Forgot password?</b> and ask for a new one.</p>
      <p id="why-confirm">If the app’s Settings already say that your email is confirmed, all is well. If not, send a new link from there.</p>
    </section>
    <section id="busy" hidden>
      <h1 tabindex="-1">That didn’t work</h1>
      <p>Please check your internet and try again.</p>
      <button type="button" class="go" id="again">Try again</button>
    </section></div>`, { script: ACTION, small: true, store: 'no-store' }));
  router.get('/privacy', show(en('title'), `
    <p class="soft">${en('sub')}. Last changed on ${UPDATED}.</p>
    ${parts.map((p) => `<h2>${en(`${p}.title`)}</h2><p>${en(`${p}.text`)}</p>`).join('')}
    <p><a href="/delete-account">Delete an account without the app</a></p>${write}`));
  router.get('/delete-account', show('Delete your account', `
    <p>In the app: open <b>Settings</b> and tap <b>Delete account</b>. Without the app, use this form.</p>
    <p>Your name, email, password, picture, settings, scores and own cards are gone at once and can’t be brought back. Matches with others from older versions of the app stay stored, without your name.</p>
    <form class="box"><div class="field"><label for="username">Username or email</label><input id="username" name="username" autocomplete="username" autocapitalize="none" required></div>
    ${secret('password', 'Password', 'current-password')}
    <button class="go danger">Delete my account for good</button><p role="status"></p></form>
    <p class="soft" style="margin-top:20px">You only use Google to sign in? Delete the account in the app${contact ? ', or write to us from the email address of your Google account' : ''}.</p>
    ${write}<p><a href="/privacy">What we keep</a></p>`, { script: DELETE }));
  return router;
}
