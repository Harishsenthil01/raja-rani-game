// The four steps on GitHub's upload page, for the browser's console. See references/publishing.md.

// ---------- A: a field for the package. Then set the package on it with file_upload.
for (let i = 0; i < 40 && typeof document.querySelector('file-attachment')?.attach !== 'function'; i++) await new Promise((r) => setTimeout(r, 150));
const box = Object.assign(document.createElement('input'), { type: 'file', id: 'package-of-files' });
box.setAttribute('aria-label', 'Package of files');
box.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9999;width:220px;height:30px;background:#fff';
box.addEventListener('change', async (e) => { e.stopPropagation(); if (box.files[0]) window.__pack = JSON.parse(await box.files[0].text()); });
document.body.appendChild(box);
[document.querySelector('meta[name="user-login"]')?.content, document.querySelector('input[name="target_branch"]')?.value]; // who is signed in, and where it goes

// ---------- B: hand the files over
for (let i = 0; i < 40 && !window.__pack; i++) await new Promise((r) => setTimeout(r, 100));
const el = document.querySelector('file-attachment');
let Kind = null; // the page's own kind of attachment keeps the folder of a file; learn it without uploading anything
const peek = (e) => { Kind = e.detail.attachments[0].constructor; e.preventDefault(); e.stopImmediatePropagation(); };
el.addEventListener('file-attachment-accept', peek, { capture: true, once: true });
await el.attach([new File(['x'], 'x.txt')]);
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
window.__all = Object.entries(window.__pack).map(([path, b64]) => {
  const at = path.lastIndexOf('/');
  return new Kind(new File([bytes(b64)], path.slice(at + 1), { type: 'application/octet-stream' }), at < 0 ? undefined : path.slice(0, at));
});
window.__names = () => new Set([...document.querySelectorAll('.js-manifest-file-entry')].map((e) => e.innerText.trim().replace(/\s+/g, ' ')).filter(Boolean));
el.attach(window.__all);
window.__all.length;

// ---------- C: how far it is. Ready when all are listed and nothing is uploading
({ listed: window.__names().size, of: window.__all.length, uploading: /is-uploading/.test(document.querySelector('file-attachment').className) });

// ---------- D: commit. A name in `branch` makes a new branch
const message = 'What has changed', branch = '';
document.getElementById('package-of-files')?.remove();
const put = (i, v) => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(i), 'value').set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); };
if (branch) document.querySelector('input[name="commit-choice"][value="quick-pull"]').click();
await new Promise((r) => setTimeout(r, 500));
put(document.querySelector('input[name="message"]'), message);
put(document.querySelector('textarea[name="description"]'), 'Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>');
if (branch) document.querySelector('input[name="target_branch"]').value = branch;
[...document.querySelectorAll('main button[type="submit"]')].find((b) => /Commit changes|Propose changes/.test(b.innerText)).click();
