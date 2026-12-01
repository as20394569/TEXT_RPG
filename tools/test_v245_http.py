import re
"""Focused real-HTTP smoke test. Creates only an ephemeral, synthetic database."""
from contextlib import closing
import base64
import hashlib
import json
import os
import pathlib
import shutil
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
GV = re.search(r"NEWS=\[\s*\{v:'([^']+)'", open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html'), encoding='utf8').read()).group(1)   # 目前遊戲版本（NEWS 第一筆），避免每次發版都要改測試

ROOT = pathlib.Path(__file__).resolve().parent.parent
checks = []


def ok(condition, label):
    assert condition, label
    checks.append(label)


def main():
    with tempfile.TemporaryDirectory(prefix='ao-v245-http-') as tmp:
        temp = pathlib.Path(tmp)
        shutil.copyfile(ROOT / 'tools/rank_server.py', temp / 'rank_server.py')
        (temp / 'flags.json').write_text(json.dumps({'auth': True, 'play': True, 'market': False}), encoding='utf-8')
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            port = sock.getsockname()[1]
        database = temp / 'synthetic.db'
        env = dict(os.environ, RANK_DB=str(database), RANK_GAME_DIR=str(ROOT), RANK_PORT=str(port), RANK_WORKERS='1')
        proc = subprocess.Popen([sys.executable, str(temp / 'rank_server.py')], cwd=temp, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        base_url = f'http://127.0.0.1:{port}/api/'

        def request(endpoint, body=None):
            req = urllib.request.Request(base_url + endpoint, data=None if body is None else json.dumps(body).encode(), headers={'Content-Type': 'application/json'})
            try:
                with urllib.request.urlopen(req, timeout=30) as response:
                    return response.status, json.load(response)
            except urllib.error.HTTPError as error:
                return error.code, json.load(error)

        def snapshot():
            with closing(sqlite3.connect(database)) as conn:
                row = conn.execute('SELECT S,ver,ep,rng,tseq FROM chars').fetchone()
            return row

        try:
            deadline = time.monotonic() + 45
            while time.monotonic() < deadline:
                try:
                    status, config = request('config')
                    if status == 200 and config.get('sim'):
                        break
                except (OSError, urllib.error.URLError):
                    pass
                time.sleep(.25)
            else:
                raise AssertionError('isolated server readiness')
            ok(config['gv'] == GV and config['flags']['market'] is False, f'HTTP server runs v{GV} worker with market closed')
            raw = '{}'
            h = 0
            for char in raw:
                h = (h * 31 + ord(char)) & 0xffffffff
            digits = '0123456789abcdefghijklmnopqrstuvwxyz'
            checksum = ''
            while h:
                h, rem = divmod(h, 36)
                checksum = digits[rem] + checksum
            save = 'AO1.' + base64.b64encode(raw.encode()).decode() + '.' + (checksum or '0')
            status, account = request('acc/register', {'name': 'v245smoke', 'pw': 'synthetic-only-password', 'data': save})
            ok(status == 200, 'HTTP account registration')
            auth = {'name': 'v245smoke', 'token': account['token'], 'sid': 'isolated245'}
            status, character = request('char/create', dict(auth, cname='Smoke245', cls='swordsman', sex='m'))
            ok(status == 200 and character['gv'] == GV, 'HTTP authoritative character creation')
            # Seed resources only in this test's disposable database, never a production account.
            state = json.loads(character['S'])
            state['lv'] = 10
            state['gold'] = 1000000
            state['items'].update({'MAT016': 60, 'MAT011': 16, 'MAT014': 8})
            ui = dict(character['ui'], TAB='town', MODAL={'k': 'smith'}, SMTAB='bcraft', SMCK='SWORD', SMBL=10)
            with closing(sqlite3.connect(database)) as conn:
                conn.execute('UPDATE chars SET S=?,ui=?,lv=10,gold=1000000', (json.dumps(state), json.dumps(ui)))
                conn.commit()
            before = snapshot()
            body = dict(auth, base=before[1], ep=before[2], gv=GV, bid='boss245', rulesVersion='24.1', originVersion='24.1', rules='legacy', expectedH='forged-profile-hash', log=[['x', 'bcraft6', 'SWORD|10', 0, int(time.time() * 1000)]])
            status, crafted = request('char/sync', body)
            ok(status == 200, 'HTTP boss craft accepted through secret-roll settlement')
            after = snapshot()
            result = json.loads(after[0])
            ok(result['items']['MAT016'] == 30 and result['items']['MAT011'] == 8 and result['items']['MAT014'] == 4, 'HTTP craft deducts exactly 30 marks 8 ore 4 beast')
            ok(result['items']['MAT016'] != 50, 'HTTP ignores client-forged historical profile and checkpoint hash')
            ok(result['gold'] == 1000000 - 812 and len(result['gear']) == len(state['gear']) + 1, 'HTTP craft preserves gold recipe and creates exactly one item')
            new_gear = result['gear'][-1]
            ok(new_gear['craft8'] == 1 and not new_gear.get('bind'), 'HTTP output trade-eligible and NPC-order excluded marker retained')
            status, duplicate = request('char/sync', body)
            ok(status == 200 and duplicate.get('dup') and snapshot() == after, 'HTTP duplicate batch does not charge or create gear again')
            for action in ['setTitle', 'craft', 'lbuy', 'bAtk', 'bGuard', 'bFlee', 'bSkill', 'bItem', 'bMenu', 'bAuto']:
                bad = dict(auth, base=after[1], ep=after[2], gv=GV, log=[['a', action, None, 0, int(time.time() * 1000)]])
                status, response = request('char/sync', bad)
                ok(status == 409 and response.get('error') == 'retired action', 'HTTP town rejects ' + action)
                status, response = request('play/start', dict(auth, base=after[1], gv=config['gv'], act=[action, None, 0]))
                ok(status == 400 and response.get('error') == 'retired action', 'HTTP play rejects ' + action)
            status, response = request('char/sync', dict(auth, base=after[1], ep=after[2], gv=GV, log=[['k', 'seed', 'drop', 0, 'legacy']]))
            ok(status == 409, 'HTTP client cannot inject replay-rule marker')
            status, response = request('char/sync', dict(auth, base=after[1], ep=after[2], gv='99.0', log=[]))
            ok(status == 426, 'HTTP wrong game version rejected')
            status, response = request('market/search', dict(auth))
            ok(status >= 400, 'HTTP market remains closed')
            ok(snapshot() == after, 'All rejected requests preserve character assets version RNG state epoch and timer sequence')
            with closing(sqlite3.connect(database)) as conn:
                ok(conn.execute('SELECT count(*) FROM accounts').fetchone()[0] == 1, 'Only synthetic test account exists')
            report = {'status': 'PASS', 'checks': len(checks), 'apis': ['GET /api/config', 'POST /api/acc/register', 'POST /api/char/create', 'POST /api/char/sync', 'POST /api/play/start', 'POST /api/market/search'], 'assertions': checks, 'database': 'temporary synthetic-only database; removed after test', 'productionDatabaseAccessed': False, 'productionServerChanged': False}
            (ROOT / 'docs/v245-http-test.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
            print(json.dumps({'status': 'PASS', 'checks': len(checks), 'productionDatabaseAccessed': False}))
        finally:
            if proc.poll() is None:
                if os.name == 'nt':
                    subprocess.run(['taskkill', '/PID', str(proc.pid), '/T', '/F'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
                else:
                    proc.terminate()
                proc.wait(timeout=15)


if __name__ == '__main__':
    main()
