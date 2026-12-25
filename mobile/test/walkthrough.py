#!/usr/bin/env python3
"""
Drives the installed app on a connected emulator/phone and fails on any crash.

  python3 mobile/test/walkthrough.py signin tabs room offline
Use a TEST build that talks to this computer (it creates accounts and games), with `npm start` running:

  EXPO_PUBLIC_SERVER_URL=http://10.0.2.2:4000 npm run apk
"""
import html, os, re, subprocess, sys, time, random

ADB = os.path.expanduser('~/Library/Android/sdk/platform-tools/adb')
APP = 'com.rajarani.game'
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
results = []

def adb(*a):
    return subprocess.run([ADB, *a], capture_output=True, text=True).stdout

def nodes():
    for _ in range(4):
        x = adb('exec-out', 'uiautomator', 'dump', '/dev/tty')
        if '<node' in x: break
        time.sleep(0.5)
    out = []
    for n in re.findall(r'<node [^>]*>', x):
        g = lambda k: html.unescape((re.search(rf' {k}="([^"]*)"', n) or [0, ''])[1])
        b = list(map(int, re.findall(r'\d+', g('bounds'))))
        if len(b) == 4: out.append((g('text'), g('content-desc'), ((b[0]+b[2])//2, (b[1]+b[3])//2), g('package')))
    return out

def find(q, exact=False):
    for t, d, xy, _ in nodes():
        if (q in (t, d)) if exact else (q.lower() in t.lower() or q.lower() in d.lower()): return xy
    return None

def alive():
    return APP in adb('shell', 'dumpsys window | grep mCurrentFocus') and 'FATAL EXCEPTION' not in adb('logcat', '-d', '-b', 'crash')

def wait(q, secs=12, exact=False):
    end = time.time() + secs
    while time.time() < end:
        xy = find(q, exact)
        if xy: return xy
        if not alive(): raise AssertionError(f'APP CRASHED while waiting for "{q}"')
    raise AssertionError(f'"{q}" never appeared; on screen: {[t for t, *_ in nodes() if t][:12]}')

def tap(q, exact=False, secs=12):
    xy = wait(q, secs, exact)
    adb('shell', 'input', 'tap', str(xy[0]), str(xy[1])); time.sleep(0.9)

def type_(s): adb('shell', 'input', 'text', s); time.sleep(0.4)
def back(): adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); time.sleep(1.2)

def check(name, fn):
    try:
        fn(); assert alive(), 'APP CRASHED'
        results.append(True); print('PASS', name, flush=True)
    except AssertionError as e:
        results.append(False); print('FAIL', name, '-', e, flush=True)

def launch():
    adb('shell', 'am', 'force-stop', APP); adb('logcat', '-b', 'crash', '-c')
    adb('shell', 'am', 'start', '-n', f'{APP}/.MainActivity'); time.sleep(5)

def signin():
    launch()
    def hidden():
        wait('CREATE ACCOUNT', 30)
        assert not [n for n in nodes() if re.search(r'server|http|onrender', n[0] + n[1], re.I)], 'server details are showing'
    def account():
        tap('CREATE ACCOUNT'); tap('raja_ravi'); type_(f'walk_{random.randrange(10**6)}')
        adb('shell', 'input', 'keyevent', 'KEYCODE_ESCAPE'); time.sleep(1)  # hide the keyboard so the page stops moving
        tap('At least 6 characters', True); time.sleep(0.6); type_('test-only-1')
        adb('shell', 'input', 'keyevent', 'KEYCODE_ENTER'); wait('Vanakkam')
    check('sign-in screen shows no server details', hidden); check('create an account', account)
    if not results[-1]: sys.exit('cannot sign in, stopping')

def tabs():
    def go(tab, expect): tap(tab, True); wait(expect)
    check('Home -> History', lambda: go('History', 'room ' if results and find('Recent games') else 'History'))
    check('History -> Profile', lambda: go('Profile', 'Playing since'))
    check('Profile shows no server details', lambda: (adb('shell', 'input', 'swipe', '540', '1800', '540', '500', '300'), wait('Sign out')) and assert_no_server())
    check('Profile -> Play', lambda: go('Play', 'Vanakkam'))
    def back_home(tab, expect): go(tab, expect); back(); wait('Vanakkam')
    check('phone Back from History returns Home', lambda: back_home('History', 'History'))
    check('phone Back from Profile returns Home', lambda: back_home('Profile', 'Playing since'))
    check('avatar opens Profile', lambda: (tap('Your profile'), wait('Playing since')))
    check('rename pop-up opens and closes', lambda: (tap('Change your name'), wait('Save name'), tap('Cancel'), wait('Playing since')))
    def hammer():
        for t in ['History', 'Play', 'Profile', 'History', 'Profile', 'Play'] * 2:
            xy = wait(t, exact=True); adb('shell', 'input', 'tap', *map(str, xy))
        wait('Vanakkam')
    check('switching tabs quickly', hammer)
    check('customize roles opens and goes back', lambda: (adb('shell', 'input', 'swipe', '540', '1700', '540', '900', '300'), tap('Customize roles'), wait('Save as my default'), tap('Back', True), wait('Play', exact=True)))

def assert_no_server():
    assert not [n for n in nodes() if re.search(r'server|http|onrender', n[0] + n[1], re.I)], 'server details are showing'

def room():
    bots = None
    def create():
        nonlocal bots
        launch_home(); tap('CREATE ROOM' if find('CREATE ROOM') else 'Create room'); wait('LOBBY')
        code = re.search(r'Room ID ([A-Z0-9]{6})', ' '.join(d for _, d, *_ in nodes()))[1]
        bots = subprocess.Popen(['node', 'server/scripts/bots.js', code, '3', 'http://localhost:4000'], cwd=ROOT, stdout=subprocess.DEVNULL)
        wait('4 players', 15)
    def launch_home():
        adb('shell', 'input', 'swipe', '540', '900', '540', '1900', '200')
        if not find('Create room'): adb('shell', 'input', 'swipe', '540', '1700', '540', '1100', '300'); time.sleep(0.6)
    try:
        check('create a room, 3 bots join', create)
        shot('lobby')
        check('open settings from the lobby and return', lambda: (adb('shell', 'input', 'swipe', '540', '1700', '540', '900', '300'), tap('Edit', True), wait('Save settings'), back(), wait('LOBBY')))
        check('History and Profile while in a room', lambda: (tap('Back', True), wait('Back to room'), tap('History', True), wait('History'), tap('Profile', True), wait('Playing since'), tap('Play', True), tap('Back to room'), wait('LOBBY')))
        # The table animates all the time, so its text can't be read; the phone turning sideways shows the game is on.
        def sideways():
            png = subprocess.run([ADB, 'exec-out', 'screencap', '-p'], capture_output=True).stdout
            return int.from_bytes(png[16:20], 'big') > int.from_bytes(png[20:24], 'big')
        def start():
            tap('Start game'); time.sleep(4)
            assert alive(), 'APP CRASHED'
            assert sideways(), 'the game table did not open'
            shot('deal'); time.sleep(4); shot('game')
        check('start the game', start)
        check('leave the table for History, then return to it', lambda: (tap('Back', True, 40), wait('Back to room'), tap('History', True), tap('Play', True), tap('Back to room'), wait('Round 1', 40)))
        def finish():
            end = time.time() + 75
            while time.time() < end and not find('Deal round'):
                for n in [n for n in nodes() if re.search(r'bot_\d', n[1])]:
                    adb('shell', 'input', 'tap', *map(str, n[2]))
                assert alive(), 'APP CRASHED'
            wait('Deal round', 3)
        check('play round 1 to its results', finish)
        shot('result')
        check('host ends the game', lambda: (tap('Leave room'), tap('End the game'), wait('GAME OVER')))
        shot('final')
        check('home, then the game shows in History and opens', lambda: (tap('Leave room'), tap('Leave', True), wait('Vanakkam'), tap('History', True), tap('rounds'), wait('SCOREBOARD'), back(), wait('History')))
        check('phone Back after a game goes Home, not to an old copy', lambda: (back(), wait('Vanakkam')))
    finally:
        if bots: bots.terminate()

def offline():
    check('Pass & Play opens', lambda: (tap('Pass & Play'), wait('One phone')))
    check('Pass & Play roles screen', lambda: (adb('shell', 'input', 'swipe', '540', '1700', '540', '600', '300'), tap('Roles & money'), wait('saved on this phone', 15), back(), wait('One phone')))
    check('back to Home', lambda: (wait('One phone'), back(), wait('Vanakkam')))

def shot(name):
    d = os.environ.get('SHOTS')
    if d: open(f'{d}/walk_{name}.png', 'wb').write(subprocess.run([ADB, 'exec-out', 'screencap', '-p'], capture_output=True).stdout)

for part in sys.argv[1:] or ['signin', 'tabs', 'room', 'offline']: globals()[part]()
print(f'{sum(results)}/{len(results)} passed'); sys.exit(0 if all(results) else 1)
