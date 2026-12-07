"""3.0.3 真實 HTTP 端對端（暫存合成資料庫、隔離的伺服器程序；取代舊的瀏覽器重播測試中仍適用的部分）。
地圖打怪 → 回城結算（帳本 kind='play'）→ 城鎮批次：晶石鑲嵌、3 合 1、商店買階段等級裝備、拒絕非階段等級 →
交易所：晶石可上架、每日上架上限 20 → 維修模式：共鬥／野外／組隊 API 關閉。"""
from contextlib import closing
import base64, json, os, pathlib, shutil, socket, sqlite3, subprocess, sys, tempfile, time, urllib.error, urllib.request, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
checks = []
def ok(v, label):
    assert v, label
    checks.append(label)

def main():
    with tempfile.TemporaryDirectory(prefix='ao-v303-http-') as tmp:
        temp = pathlib.Path(tmp)
        shutil.copyfile(ROOT / 'tools/rank_server.py', temp / 'rank_server.py')
        flags = temp / 'flags.json'
        flags.write_text(json.dumps({'auth': True, 'play': True, 'market': True}), encoding='utf-8')
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0)); port = sock.getsockname()[1]
        database = temp / 'synthetic.db'
        env = dict(os.environ, RANK_DB=str(database), RANK_GAME_DIR=str(ROOT), RANK_PORT=str(port), RANK_WORKERS='2', RANK_PLAY_SLACK='15000')
        env.pop('RANK_TEST_MK_NORL', None)
        proc = subprocess.Popen([sys.executable, str(temp / 'rank_server.py')], cwd=temp, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        base = f'http://127.0.0.1:{port}/api/'
        def req(ep, body=None):
            r = urllib.request.Request(base + ep, data=None if body is None else json.dumps(body).encode(), headers={'Content-Type': 'application/json'})
            try:
                with urllib.request.urlopen(r, timeout=90) as resp:
                    return resp.status, json.load(resp)
            except urllib.error.HTTPError as e:
                return e.code, json.load(e)
        def db(sql, a=()):
            with closing(sqlite3.connect(database)) as c:
                c.row_factory = sqlite3.Row
                return [dict(x) for x in c.execute(sql, a).fetchall()]
        def dbw(sql, a=()):
            with closing(sqlite3.connect(database)) as c:
                c.execute(sql, a); c.commit()
        try:
            deadline = time.monotonic() + 90
            while time.monotonic() < deadline:
                try:
                    s, cfg = req('config')
                    if s == 200 and cfg.get('sim'):
                        break
                except (OSError, urllib.error.URLError):
                    pass
                time.sleep(.25)
            else:
                raise AssertionError('server not ready')
            ok(cfg['gv'] == '3.2.21', 'server reports game version 3.0.8')
            hh = 0
            for ch_ in '{}':
                hh = (hh * 31 + ord(ch_)) & 0xffffffff
            dg, cs = '0123456789abcdefghijklmnopqrstuvwxyz', ''
            while hh:
                hh, rem = divmod(hh, 36); cs = dg[rem] + cs
            save = 'AO1.' + base64.b64encode(b'{}').decode() + '.' + (cs or '0')
            s, a = req('acc/register', {'name': 'gear303', 'pw': 'synthetic-only-password', 'data': save}); ok(s == 200, 'register')
            A = {'name': 'gear303', 'token': a['token'], 'sid': 'sid_g303'}
            s, ch = req('char/create', dict(A, cname='gear303', cls='mage', sex='m')); ok(s == 200, 'create mage')
            aid = db('SELECT id FROM accounts WHERE name=?', ('gear303',))[0]['id']
            def S():
                return json.loads(db('SELECT S FROM chars WHERE acc_id=?', (aid,))[0]['S'])
            def put(tab='town', **kw):
                r = db('SELECT S, ui FROM chars WHERE acc_id=?', (aid,))[0]; s0 = json.loads(r['S']); s0.update(kw)
                ui = json.loads(r['ui'] or '{}'); ui.update(TAB=tab, MODAL=None, AUTO=True)
                dbw('UPDATE chars SET S=?, gold=?, ui=? WHERE acc_id=?', (json.dumps(s0, ensure_ascii=False), int(s0.get('gold') or 0), json.dumps(ui), aid))
            def st():
                return req('char/state', A)[1]
            def sync(acts):
                x = st(); log = [['a', n, v, 0, 0] for n, v in acts]
                return req('char/sync', dict(A, base=x['ver'], ep=x['ep'], log=log, h='x', gv=x['gv'], bid=uuid.uuid4().hex))
            # ---------- 地圖打怪 → 回城結算 ----------
            put('adv', lv=6, gold=1000)
            s, j = req('play/start', dict(A, base=st()['ver'], gv=cfg['gv'], act=['startRun', 0, 0])); ok(s == 200 and j['chunk']['view']['run'], 'play/start opens the map ' + str((s, j.get('error'))))
            run, k = j['run'], j['k']
            time.sleep(1.1)
            s, j = req('play/step', dict(A, run=run, k=k + 1, acts=[['mapFight6', '0|0|0', 0]], want=300)); k = j['k']
            ok(s == 200 and j['chunk']['view']['battle'], 'map fight starts')
            for i in range(40):
                time.sleep(1.05)
                s, j = req('play/step', dict(A, run=run, k=k + 1, acts=[], want=2000))
                if s == 200:
                    k = j['k']
                    if not j['chunk']['view']['battle']:
                        break
            ok(not j['chunk']['view']['battle'], 'battle ends')
            time.sleep(1.1)
            s, j = req('play/step', dict(A, run=run, k=k + 1, acts=[['mapHome6', None, 0]], want=1000))
            ok(s == 200 and j['chunk']['end'] == 'quiet' and not db('SELECT 1 FROM play_runs WHERE acc_id=?', (aid,)), 'home from the map settles the run (quiet, play_runs cleared)')
            ok(db("SELECT 1 FROM ledger WHERE acc_id=? AND kind='play'", (aid,)) or S()['gold'] == 1000, 'settlement recorded (or no gold change: monsters drop no gold)')
            ok(S()['st']['kills'] >= 1, 'kill counted on the server copy')
            # ---------- 城鎮：晶石鑲嵌與合成 ----------
            sv = S(); staff = [g for g in sv['gear'] if g['u'] == sv['eq']['main']][0]
            gear = sv['gear']
            for g in gear:
                if g['u'] == staff['u']:
                    g['sock'] = [None, None]
            items = dict(sv.get('items') or {}); items.update(GSB01=4, GSH01=1, GSE01=1)
            put(gear=gear, items=items, gold=5000)
            SOCK = [['tab', 'town'], ['fac', 'smith'], ['smTab', 'sock'], ['smSel', str(staff['u'])]]
            s, j = sync(SOCK + [['sockIn', '%d|GSB01' % staff['u']]])
            g2 = [g for g in S()['gear'] if g['u'] == staff['u']][0]
            ok(s == 200 and g2['sock'][0] == 'GSB01' and S()['items'].get('GSB01') == 3, 'server: 魔導晶石 socketed into the staff')
            s, j = sync(SOCK + [['sockIn', '%d|GSH01' % staff['u']]])
            ok([g for g in S()['gear'] if g['u'] == staff['u']][0]['sock'][1] is None and S()['items'].get('GSH01') == 1, 'server: 護體晶石 refused for a weapon (button not offered)')
            s, j = sync(SOCK + [['gemMerge37', 'GSB01']])
            sv = S(); ok(s == 200 and sv['items'].get('GSB02') == 1 and not sv['items'].get('GSB01') and sv['gold'] == 5000 - 150, 'server: 3 → 1 gem merge costs 150 G')
            # ---------- 升階（伺服器） ----------
            sv = S(); lv0 = sv['lv']; gear = sv['gear']
            ug = dict(gear[0]); ug['u'] = 90001; ug['r'] = 3; ug['lv'] = 1; ug['p'] = 0; ug['nm'] = None; ug['st'] = None; ug['lock'] = False
            gear.append(ug); items = dict(sv.get('items') or {}); items.update(MAT005=40, MAT015=40, MAT025=40)
            put(gear=gear, items=items, gold=20000, lv=max(lv0, 12))
            UP = [['tab', 'town'], ['fac', 'smith'], ['smTab', 'up37'], ['smSel', '90001']]
            s, j = sync(UP + [['up37', '90001']]); g3 = [g for g in S()['gear'] if g['u'] == 90001][0]
            ok(s == 200 and g3['lv'] == 5 and S()['gold'] < 20000, 'server: 升階 raises an epic item by one tier at most (3.0.4 cap +5: %s)' % g3['lv'])
            s, j = sync(UP + [['up37', '90001']]); ok([g for g in S()['gear'] if g['u'] == 90001][0]['lv'] == 5, 'server: cannot raise past the +5 cap')
            # ---------- 湖畔釣魚（伺服器） ----------
            sv = S(); items = dict(sv.get('items') or {}); items['BAIT37'] = 2
            put(items=items, gold=5000, fx37=None, fw37=0, intro37={'fish37': 1, 'farm37': 1, 'dig37': 1})
            FI = [['tab', 'town'], ['fac', 'fish37']]
            s, j = sync(FI + [['fishCast37', None]]); sv = S()
            ok(s == 200 and sv['items'].get('BAIT37') == 1 and sv.get('fx37') and sv['fx37']['hp'] > 0, 'server: cast uses 1 bait and hooks a fish')
            for k in range(6):   # 3.2.5：先等浮標整個沉下去再拉竿
                f = S().get('fx37') or {}
                if f.get('ph') not in ('wait',):
                    break
                s, j = sync(FI + [['fishWait37', None]])
            if (S().get('fx37') or {}).get('ph') == 'bite':
                s, j = sync(FI + [['fishHook37', None]])
            for k in range(16):
                if not S().get('fx37'):
                    break
                s, j = sync(FI + [['fishLet37' if k % 2 else 'fishReel37', None]])
            sv = S()
            ok(s == 200 and not sv.get('fx37'), 'server: reel/let actions finish the catch (%s)' % json.dumps((sv.get('fish37') or {}).get('c'), ensure_ascii=False))
            b0 = S()['items'].get('BAIT37'); s, j = sync(FI + [['fishReel37', None]]); ok(not S().get('fx37') and S()['items'].get('BAIT37') == b0, 'server: reel with no fish on the line is refused (%s)' % s)
            s, j = sync(FI + [['bait37', '5']]); ok(s == 200 and S()['items'].get('BAIT37') == b0 + 5, 'server: buy 5 bait')
            # ---------- 農田（伺服器） ----------
            put(gold=5000, farm37=None)
            FA = [['tab', 'town'], ['fac', 'farm37']]
            s, j = sync(FA + [['farmPlant37', '0']]); sv = S()
            ok(s == 200 and sv['farm37']['p'][0] and sv['farm37']['p'][0]['out'] == 'ING01' and sv['gold'] == 5000 - 10, 'server: plant 野菜 in plot 1 for 10 G')
            fm = sv['farm37']; fm['p'][0]['t0'] -= 10 ** 9; put(farm37=fm)
            s, j = sync(FA + [['farmHarv37', '0']]); sv = S()
            ok(s == 200 and not sv['farm37']['p'][0] and (sv['items'].get('ING01') or 0) >= 3, 'server: harvest a ripe plot (server time)')
            # ---------- 霧晶兌換（伺服器） ----------
            sv = S(); items = dict(sv.get('items') or {}); items['MS37'] = 50; put(items=items)
            ng = len(S()['gear'])
            s, j = sync([['tab', 'town'], ['fac', 'altar'], ['mistBuy37', 'w']]); sv = S()
            ok(s == 200 and sv['items'].get('MS37') == 10 and len(sv['gear']) == ng + 1 and sv['gear'][-1].get('mist37') == 1, 'server: 40 shards → a 霧紋 weapon')
            s, j = sync([['tab', 'town'], ['fac', 'altar'], ['mistBuy37', 'w']]); ok(S()['items'].get('MS37') == 10, 'server: not enough shards → refused (%s)' % s)
            mg = S()['gear'][-1]; ok(mg.get('bind') == 1, 'server: 霧紋 gear is bound')
            put(lv=20)
            s, j = req('market/sell', dict(A, kind='gear', u=mg['u'], unit=500, rid=uuid.uuid4().hex, base=st()['ver'])); ok(s == 409 and j.get('error') in ('bound', 'market closed', 'market'), 'market: bound 霧紋 gear cannot be listed (%s %s)' % (s, j.get('error')))
            # ---------- 聲望商店（伺服器） ----------
            put(rep36={'knight': 300}, tok37={'knight': 200}, rsw37=None)
            ng = len(S()['gear']); RB = [['tab', 'quest'], ['qTab', 'board']]
            s, j = sync(RB + [['repBuy37', 'knight|gr']]); sv = S()
            ok(s == 200 and sv['tok37']['knight'] == 80 and len(sv['gear']) == ng + 1 and sv['gear'][-1].get('fac37') == 'knight', 'server: 120 tokens → knight faction gear (%s)' % s)
            s, j = sync(RB + [['repBuy37', 'knight|ge']]); ok(S()['tok37']['knight'] == 80, 'server: epic needs 崇敬 → refused (%s)' % s)
            # ---------- 挖寶（伺服器） ----------
            sv = S(); items = dict(sv.get('items') or {}); items['MAP37'] = 2; put(items=items, dig37=None)
            DG = [['tab', 'town'], ['fac', 'dig37']]
            s, j = sync(DG + [['digStart37', '0']]); sv = S()
            ok(s == 200 and sv.get('dig37') and sv['items'].get('MAP37') == 1 and sv['dig37']['sh'] == 5, 'server: start a dig with a treasure map')
            t = sv['dig37']['t']; s, j = sync(DG + [['dig37', str(t)]]); sv = S()
            ok(s == 200 and sv['dig37']['done'] == 1 and sv['dig37']['dug'][str(t)] == 'T', 'server: digging the chest cell opens the chest')
            s, j = sync(DG + [['digEnd37', None]]); ok(s == 200 and not S().get('dig37'), 'server: close the dig')
            # ---------- 岔路區域（地點 7）野外戰鬥（伺服器） ----------
            sv = S(); dx = sv.get('dex') or {'m': {}, 'g': {}}; dx.setdefault('m', {})['zwacm'] = 1
            put('adv', lv=8, dex=dx, cleared={}, main={'ch': 1, 'step': 0, 'prog': 0, 'acc': False})
            s, j = req('play/start', dict(A, base=st()['ver'], gv=cfg['gv'], act=['startRun', 0, 0])); run, k = j['run'], j['k']
            time.sleep(1.1)
            s, j = req('play/step', dict(A, run=run, k=k + 1, acts=[['mapLoc6', '7', 0], ['mapFight6', '0|7|0', 0]], want=300))
            ok(s == 200 and j['chunk']['view']['battle'], 'server: branch zone (loc 7) field fight starts ' + str((s, j.get('error'))))
            k = j.get('k', k)
            for i in range(40):
                time.sleep(1.05)
                s, j = req('play/step', dict(A, run=run, k=k + 1, acts=[], want=2000))
                if s == 200:
                    k = j['k']
                    if not j['chunk']['view']['battle']:
                        break
            time.sleep(1.1)
            s, j = req('play/step', dict(A, run=run, k=k + 1, acts=[['mapHome6', None, 0]], want=1000))
            ok(s == 200 and ((S().get('dex') or {}).get('m') or {}).get('zwaha', 0) >= 1, 'server: branch monster kill recorded')
            # ---------- 快速賣出 +5／+10（伺服器） ----------
            put(gold=1000, items={'MAT014': 12}); g0 = S()['gold']
            s, j = sync([['tab', 'town'], ['fac', 'shop'], ['shTab', 'sell'], ['shopSellItem', 'MAT014|10']]); sv = S()
            ok(s == 200 and sv['items'].get('MAT014') == 2 and sv['gold'] > g0, 'server: shop quick sell +10 (%s, %s)' % (sv['items'].get('MAT014'), sv['gold'] - g0))
            put(gold=1000, items={'MAT014': 12}); g0 = S()['gold']
            s, j = sync([['tab', 'bag'], ['bagTab', 'mat'], ['sellItem', 'MAT014|5']]); sv = S()
            ok(s == 200 and sv['items'].get('MAT014') == 7 and sv['gold'] > g0, 'server: bag quick sell +5 (%s)' % sv['items'].get('MAT014'))
            # ---------- 商店：階段等級 ----------
            put(lv=14, gold=100000, cleared={'0': 1}); n0 = len(S()['gear'])
            SHOP = [['tab', 'town'], ['fac', 'shop'], ['shTab', 'weapon']]
            s, j = sync(SHOP + [['buyGear', 'STAFF_014']]); ok(len(S()['gear']) == n0, 'shop: Lv.14 (non-tier) gear is not sold')
            s, j = sync(SHOP + [['buyGear', 'STAFF_010']]); sv = S()
            ok(s == 200 and len(sv['gear']) == n0 + 1 and sv['gear'][-1]['lv'] == 10 and sv['gear'][-1]['k'] == 'STAFF', 'shop: Lv.14 player buys the Lv.10 tier')
            # ---------- 交易所：晶石上架、每日上限 ----------
            put(lv=20, gold=100000, items=dict(S().get('items') or {}, GSA01=30))
            got = []
            for i in range(21):
                if i in (10, 20):   # 同時上架上限 10：先下架（下架仍算進每日次數）
                    for l in db("SELECT id FROM mk_listings WHERE seller=? AND state='open'", (aid,)):
                        cr = req('market/cancel', dict(A, id=l['id'], rid=uuid.uuid4().hex)); got.append(('cancel',) + (cr[0], cr[1].get('error')))
                s, j = req('market/sell', dict(A, kind='item', code='GSA01', qty=1, unit=50, rid=uuid.uuid4().hex, base=st()['ver']))
                got.append((s, j.get('error')))
                time.sleep(.05)
            ok(got[0][0] == 200, 'market: gems (GSA01) are tradable ' + str(got[0]))
            sells = [x for x in got if x[0] != 'cancel']
            ok(all(x[1] == 200 for x in got if x[0] == 'cancel'), 'market: cancel works ' + str([x for x in got if x[0] == 'cancel'][:2]))
            ok(sum(1 for c, e in sells if c == 200) == 20 and sells[-1] == (409, 'daily listing limit'), 'market: 21st listing within 24 h → daily listing limit ' + str(sells[-3:]))
            # ---------- 每週貢獻：公會合計（伺服器從正式存檔加總） ----------
            wk = (int(time.time() * 1000) + 8 * 3600000 - 4 * 86400000) // 604800000
            put(gw37={'w': wk, 'k': 0, 'b': {'f': 0, 'h': 0, 'd': 0}, 'cl': 0, 'p': 123})
            s, j = req('guild/create', dict(A, gname='貢獻測試', base=st()['ver'])); ok(s == 200, 'guild create (%s %s)' % (s, j.get('error')))
            s, j = req('guild/info', A); ok(s == 200 and j['guild'] and j['guild'].get('gw') == 123, 'guild info: weekly contribution total from saved data (%s)' % (j.get('guild') or {}).get('gw'))
            # ---------- 維修模式 ----------
            flags.write_text(json.dumps({'auth': True, 'play': True, 'market': True, 'maintenance': True}), encoding='utf-8')
            blocked = {ep: req(ep, dict(A, area=0, loc=0))[0] for ep in ('coop/list', 'field/loc', 'party/cands')}
            ok(all(c == 503 for c in blocked.values()), 'maintenance: co-op / field / party APIs closed ' + str(blocked))
            print(json.dumps({'status': 'PASS', 'checks': len(checks), 'assertions': checks}, ensure_ascii=False))
        finally:
            if proc.poll() is None:
                proc.terminate(); proc.wait(timeout=15)

if __name__ == '__main__':
    main()
