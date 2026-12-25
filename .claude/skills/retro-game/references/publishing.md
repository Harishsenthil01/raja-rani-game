# On GitHub and Render

Only when the user says so. The repository is [Harishsenthil01/retro-game](https://github.com/Harishsenthil01/retro-game) (public; `raja-rani-game` until 24 December 2026). The Render service is `raja-rani-game`, built from the `Dockerfile`; its address is built into the phone app, so the service keeps its name.

`npm test` passes first. Never public: `mobile/credentials/`, `server/data/`, `.env`, APKs. `.gitignore` leaves them out; look at the list of files anyway. The repository is public, so also look through the files for the user's own name, e-mail addresses and paths of this Mac.

**"Git" alone means GitHub alone.** Render is set to deploy whatever arrives on `main` (*Auto-Deploy: On Commit*), although it didn't start by itself on 23 and 24 December 2026. So upload into a branch, and merge it into `main` only when the user agrees that the new server may go online with it.

## 1. The code to GitHub

Try this first:

```bash
git push --dry-run origin main
```

If it is allowed, commit and push as the README says. If it says 403, git on this Mac is signed in with somebody else's GitHub account. Then it goes through GitHub's upload page, in the browser pane, where the user signs in as the owner (GitHub also asks for a code that it sends by e-mail). 955 files took ten minutes, with five tabs uploading side by side:

1. Make packages of the changed files:

   ```bash
   git fetch origin && python3 .claude/skills/retro-game/scripts/github-packages.py main
   ```

2. Open `https://github.com/Harishsenthil01/retro-game/upload/main` in a tab of your own and run part A of `scripts/github-upload.js` there. Give the first package to the field "Package of files" (`find`, then `file_upload`).
3. Run part B. It hands the files to GitHub's own uploader, each with its folder: about one file per second. Ask with part C until all are listed.
4. Run part D with the message and, for the first package, the name of a new branch. GitHub then works on it for some seconds: `git fetch` until the commit is there. Don't leave the page before.
5. The other packages go to `/upload/<that branch>`. Several tabs can upload at the same time; commit them one after the other.
6. A file that is gone here has to be deleted there, too. The tool lists them as *Only on GitHub*; each has a page for it: `https://github.com/Harishsenthil01/retro-game/delete/<that branch>/<file>`.
7. Compare: `github-packages.py <that branch>` has to say that 0 files are left. Open a pull request, merge it, and join this folder to it with `git fetch origin && git reset origin/main`. No file changes.

## 2. Render

`dashboard.render.com` → `raja-rani-game`. In **Settings** the source has to be `Harishsenthil01 / retro-game`, branch `main`. In **Events** see whether the deploy started by itself; if not, **Manual Deploy → Deploy latest commit**. It takes about three minutes. Then check:

- `https://raja-rani-game-r9p6.onrender.com/api/health` answers with `"db":"postgres"`,
- `/api/meta` lists every game,
- the website opens.

No test accounts there: real players are on it.
