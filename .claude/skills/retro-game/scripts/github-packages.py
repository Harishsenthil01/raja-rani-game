#!/usr/bin/env python3
"""Packs every file that is new or changed against GitHub, for its upload page. See references/publishing.md.

    python3 .claude/skills/retro-game/scripts/github-packages.py [branch] [folder]

branch  what to compare with, main by default (run `git fetch origin` first)
folder  where the packages go, a new temporary folder by default
"""
import base64
import json
import os
import re
import subprocess
import sys
import tempfile

MOST_FILES, MOST_BYTES = 90, 4_200_000  # GitHub takes at most 100 files at a time
NEVER = re.compile(r'credentials/|\.keystore$|keystore\.properties$|\.jks$|\.p12$|\.pem$|server/data/|(^|/)\.env|\.apk$|node_modules/')


def git(*args, **more):
    return subprocess.run(['git', *args], capture_output=True, text=True, check=True, **more).stdout


branch = sys.argv[1] if len(sys.argv) > 1 else 'main'
folder = sys.argv[2] if len(sys.argv) > 2 else tempfile.mkdtemp(prefix='retro-game-packages-')
os.chdir(git('rev-parse', '--show-toplevel').strip())
os.makedirs(folder, exist_ok=True)

here = sorted({f for f in git('ls-files', '-co', '--exclude-standard', '-z').split('\0') if f and os.path.isfile(f)})
private = [f for f in here if NEVER.search(f)]
if private:
    sys.exit(f'Stopped. These must never be public, so .gitignore has to leave them out: {private}')

there = {}
for line in git('ls-tree', '-r', '-z', f'origin/{branch}').split('\0'):
    if line:
        about, name = line.split('\t', 1)
        there[name] = about.split()[2]
hashes = git('hash-object', '--stdin-paths', input='\n'.join(here) + '\n').split()
todo = [f for f, h in zip(here, hashes) if there.get(f) != h]

packages, size = [{}], 0
for name in todo:
    with open(name, 'rb') as f:
        text = base64.b64encode(f.read()).decode()
    if len(packages[-1]) >= MOST_FILES or (packages[-1] and size + len(text) > MOST_BYTES):
        packages.append({})
        size = 0
    packages[-1][name] = text
    size += len(text)

print(f'{len(todo)} of {len(here)} files are new or changed against origin/{branch}')
gone = [f for f in there if f not in here]
if gone:
    print('Only on GitHub (delete them there by hand, if that is meant):', gone)
if todo:
    for i, package in enumerate(packages, 1):
        path = os.path.join(folder, f'{i}.json')
        with open(path, 'w') as f:
            json.dump(package, f)
        print(f'{path}  {len(package)} files')
