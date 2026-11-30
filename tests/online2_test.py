"""線上第二階段測試：伺服器權威角色（重播驗證）、經濟、交易所、信箱、每日獎勵、公會費用、日期結算、安全與併發。
用法：python3 tests/online2_test.py（暫存資料夾啟動 tools/rank_server.py＋本機遊戲檔，瀏覽器操作）"""
import asyncio, json, os, shutil, subprocess, sys, tempfile, time, base64, sqlite3, urllib.request
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import page, ROOT
R = {}
def rec(k, ok, info=None):
    R[k] = {'ok': bool(ok), 'info': info}; print(('PASS ' if ok else 'FAIL ') + k, json.dumps(info, ensure_ascii=False, default=str)[:300], flush=True)
PORT = os.environ.get('O2_PORT', '8796'); API = f'http://127.0.0.1:{PORT}'
tmp = tempfile.mkdtemp()
for f in ('rank_server.py', 'db_admin.py'):
    shutil.copy(os.path.join(ROOT, 'tools', f), tmp)
DBF = os.path.join(tmp, 'game.db')
open(os.path.join(tmp, 'flags.json'), 'w').write('{"auth": true, "daily": true, "guildfee": true, "market": true, "rank": true}')   # 測試交易所與排行榜功能本身（正式預設關閉）
ENV = dict(os.environ, RANK_PORT=PORT, RANK_GAME_DIR=ROOT, RANK_WORKERS='2', RANK_KEEPLOG='/tmp/keeplog')
def start():
    p = subprocess.Popen([sys.executable, os.path.join(tmp, 'rank_server.py')], env=ENV, stdout=open(os.path.join(tmp, 'out.log'), 'a'), stderr=subprocess.STDOUT)
    for _ in range(60):
        time.sleep(.5)
        try:
            with urllib.request.urlopen(API + '/api/config', timeout=3) as r:
                if json.loads(r.read()).get('sim'): return p
        except Exception: pass
    return p
def post(path, body):
    req = urllib.request.Request(API + path, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=60) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b'{}')
def get(path):
    with urllib.request.urlopen(API + path, timeout=20) as r: return json.loads(r.read())
def q(sql, a=()):
    c = sqlite3.connect(DBF); c.row_factory = sqlite3.Row
    try: return c.execute(sql, a).fetchall()
    finally: c.close()
def dbw(sql, a=()):
    c = sqlite3.connect(DBF)
    try: c.execute(sql, a); c.commit()
    finally: c.close()
def h36(j):
    h = 0; b = j.encode('utf-16-le')
    for i in range(0, len(b), 2): h = (h * 31 + (b[i] | (b[i + 1] << 8))) & 0xffffffff
    o = ''
    while True:
        h, r = divmod(h, 36); o = '0123456789abcdefghijklmnopqrstuvwxyz'[r] + o
        if not h: return o
def code(n, lv):   # hotfix1 後註冊存檔需要正確校驗碼
    j = json.dumps({'name': n, 'lv': lv, 'v': 3}); return 'AO1.' + base64.b64encode(j.encode()).decode() + '.' + h36(j)
def reg(name, legacy=None):
    s, j = post('/api/acc/register', {'name': name, 'pw': 'secret1', 'data': legacy or code('x', 1)})
    return j['token']
def mkchar(name, tok, cls='swordsman'):
    s, j = post('/api/char/create', {'name': name, 'token': tok, 'cname': name[:6], 'cls': cls, 'sex': 'm'}); return s, j
def acc_id(name):
    return q('SELECT id FROM accounts WHERE name=?', (name,))[0]['id']
def fixture(name, **kw):
    """測試資料：直接改伺服器角色（只在測試用）"""
    aid = acc_id(name); r = q('SELECT S FROM chars WHERE acc_id=?', (aid,))[0]; S = json.loads(r['S']); S.update(kw)
    dbw('UPDATE chars SET S=?, gold=?, lv=?, ver=ver+1 WHERE acc_id=?', (json.dumps(S, ensure_ascii=False), int(S.get('gold') or 0), int(S.get('lv') or 1), aid))
    dbw("INSERT INTO ledger(acc_id,ver,kind,delta,gold,ref,ts) VALUES(?,?,?,?,?,?,?)", (aid, 0, 'fixture', 0, int(S.get('gold') or 0), 'test fixture', 0))
    for g in S.get('gear') or []:
        if not q("SELECT 1 FROM items WHERE acc_id=? AND u=? AND state='own'", (aid, g['u'])):
            dbw("INSERT INTO items VALUES(?,?,?,?,?,?,'own',?,0,0)", ('T%d-%d' % (aid, g['u']), aid, g['u'], g['id'], g.get('r', 0), g.get('lv', 1), 1 if g.get('bind') else 0))
def state(name, tok):
    return post('/api/char/state', {'name': name, 'token': tok})[1]
def sync(name, tok, log, st=None, **kw):
    st = st or state(name, tok)
    b = {'name': name, 'token': tok, 'base': st['ver'], 'ep': st['ep'], 'log': log, 'h': 'x', 'gv': st['gv']}; b.update(kw)
    return post('/api/char/sync', b)
SRV = start()
DRIVE = """()=>{const tp=document.querySelector('#tip');if(tp&&!tp.hidden){const b=tp.querySelector('[data-a="tipOk"]');if(b){b.click();return 'tip'}}if(typeof STORY!=='undefined'&&STORY){ACT.storyNext&&ACT.storyNext();return 'story'}
  if(MODAL){ACT.closeM();return 'modal'}
  if(B){if(!B.auto)ACT.rtAuto();return 'battle'}
  if(!RUN)return 'done';const v=RUN.view||{};
  if(v.type==='fork'){ACT.pickFork(0);return 'fork'}
  if(v.type==='camp'){ACT.camp('go');return 'camp'}
  if(v.type==='gate'){ACT.bossGo();return 'gate'}
  if(v.type==='ev6'){ACT.ev6(1);return 'ev6'}
  const b=document.querySelector('#main [data-a="evPick"],#main [data-a="runNext"],#main [data-a="finish"]');if(b){b.click();return 'click:'+b.dataset.a}
  if(RUN.step>=RUN.nodes.length-1){ACT.finish();return 'finish'}ACT.runNext();return 'next'}"""
async def until(pg, js, sec=20, step=200):
    t0 = time.time()
    while time.time() - t0 < sec:
        try:
            if await pg.evaluate(js): return True
        except Exception: pass
        await pg.wait_for_timeout(step)
    return False
async def settled(pg, sec=30):
    for _ in range(30):
        if not await pg.evaluate("()=>!!(typeof STORY!=='undefined'&&STORY)"): break
        await pg.evaluate("()=>{try{ACT.storySkip()}catch(e){ACT.storyNext()}}"); await pg.wait_for_timeout(200)
    return await until(pg, "()=>AUTH.on&&!AUTH.q.length&&!AUTH.log.length&&!AUTH.infl&&authQuiet()", sec)
async def srv_match(pg, name):
    st = state(name, TOKA)
    c = await pg.evaluate("()=>({h:authHash(JSON.stringify(S)),ver:AUTH.ver,bad:AUTH.bad,gold:S.gold,lv:S.lv,gear:S.gear.length,mism:AUTH.mism||null,srv:(AUTH.srvRes||[]).slice(-3),mon:(AUTH.monHits||[]).length,monS:(AUTH.monHits||[]).slice(0,2)})")
    return st['h'] == c['h'] and st['ver'] == c['ver'], dict(c, sver=st['ver'], sgold=st['gold'])
async def play_run(pg, lim=200):
    await pg.evaluate("()=>{ACT.tab('adv');ACT.startRun('0')}")
    t0 = time.time()
    while time.time() - t0 < lim:
        r = await pg.evaluate(DRIVE)
        if r == 'done': break
        await pg.wait_for_timeout(120 if r == 'battle' else 250)
    await pg.evaluate("()=>{if(!B&&!RUN)ACT.tab('town')}")
TOKA = reg('playerA', legacy=code('舊勇者', 42))
async def main():
    global SRV
    async with page(seed=7) as pg:
        await pg.evaluate("([api,tk])=>{localStorage.setItem('ao_api',api);const m=document.getElementById('maint');if(m)m.remove();MAINT=false;window.confirm=()=>true;MUTE=true;ACC={n:'playerA',tk,ts:0,dirty:0};accStore();AUTH.dbgS=1;AUTH.mon=1;AUTH.dbg=[];ONL.cfg=null;onlCfg(true)}", [API, TOKA])
        ok = await until(pg, "()=>AUTH.mode==='create'", 15)
        rec('登入後沒有線上角色：進入建立畫面（舊進度不轉入）', ok and await pg.evaluate("()=>!S&&!AUTH.on"), await pg.evaluate("()=>({mode:AUTH.mode,st:AUTH.st})"))
        await pg.evaluate("()=>{ACT.pickCls('swordsman')}"); await pg.fill('#nm', '晨星'); await pg.evaluate("()=>ACT.start()")
        ok = await until(pg, "()=>AUTH.on&&S&&S.name==='晨星'", 15)
        await settled(pg)
        m, info = await srv_match(pg, 'playerA')
        rec('建立線上角色（伺服器建立，客戶端採用）並同步一致', ok and m and info['lv'] == 1, info)
        lg = q('SELECT * FROM legacy WHERE acc_id=?', (acc_id('playerA'),))
        rec('舊雲端存檔只保存快照，不轉成線上資產', len(lg) == 1 and lg[0]['lv'] == 42 and info['gold'] < 1000, {'legacyLv': lg[0]['lv'] if lg else None, 'gold': info['gold']})
        # 每日登入獎勵（自動領取）
        ok = await until(pg, "()=>AUTH.daily!==''", 15); await settled(pg)
        d = q("SELECT * FROM ledger WHERE acc_id=? AND kind='daily'", (acc_id('playerA'),))
        m, info = await srv_match(pg, 'playerA')
        rec('每日登入獎勵：伺服器日期、伺服器發放、客戶端同步', len(d) == 1 and d[0]['delta'] > 0 and m, {'ledger': [dict(x) for x in d], **info})
        s, j = post('/api/daily/claim', {'name': 'playerA', 'token': TOKA, 'base': info['sver']})
        rec('每日獎勵同一天不能重複領取', s == 409 and j.get('error') == 'claimed', j)
        # 城鎮經濟操作
        await pg.evaluate("""async()=>{const c=sel=>{const b=document.querySelector(sel);if(b&&!b.disabled){b.click();return true}return false};ACT.tab('town');
          c('[data-a="fac"][data-v="shop"]');c('#modal [data-a="shTab"][data-v="item"]');c('#modal [data-a="buyItem"]');c('#modal [data-a="buyItem"]');ACT.closeM();
          c('[data-a="fac"][data-v="smith"]');c('#modal [data-a="smTab"][data-v="enh"]');const g0=S.gold,p0=(gearBy(S.eq.main)||{}).p;const eb=document.querySelector('#modal [data-a="enh"]');
          if(eb)await ACT.enh(eb.dataset.v);window.__ENH=[g0,p0,S.gold,(gearBy(S.eq.main)||{}).p,!!eb];ACT.closeM();ACT.tab('bag');ACT.tab('town')}""")
        enh = await pg.evaluate("()=>window.__ENH")
        await settled(pg)
        m, info = await srv_match(pg, 'playerA')
        rec('商店購買、強化（伺服器擲骰）：結果由伺服器決定並一致', m and info['bad'] == 0 and enh and (enh[2] < enh[0] or not enh[4] or enh[3] == enh[1]), dict(info, enh=enh, srv=await pg.evaluate('()=>AUTH.srvRes||null')))
        # 探索＋即時戰鬥
        if os.environ.get('DBGRUN'):
            print(await pg.evaluate("()=>{ACT.tab('adv');const r=ACT.startRun('0');return JSON.stringify({RUN:!!RUN,TAB,MODAL:MODAL&&MODAL.k,STORY:!!STORY,tip:!!(document.querySelector('#tip')&&!document.querySelector('#tip').hidden),st:AUTH.st,log:AUTH.log.slice(-3),q:AUTH.q.length,hp:S.hp,lv:S.lv,ch:S.main})}"), flush=True); return
        for i in range(0 if os.environ.get('ONLYR') else int(os.environ.get('NRUNS', '2'))):
            await play_run(pg)
            await settled(pg, 40)
            m, info = await srv_match(pg, 'playerA')
            rec(f'探索與即時戰鬥第 {i+1} 趟：伺服器重播與客戶端一致（正式獎勵由伺服器確認）', m and info['bad'] == 0, info)
        if os.environ.get('ONLYR'): info = (await srv_match(pg, 'playerA'))[1]
        if os.environ.get('ONLYRUNS'): return
        r = await pg.evaluate("()=>{AUTH.dropUsed=1;const g=S.gear.find(x=>!Object.values(S.eq).includes(x.u));const n=S.gear.length,gold=S.gold;if(g)ACT.sellGear(String(g.u));const out={had:!!g,n0:n,n1:S.gear.length,g0:gold,g1:S.gold};AUTH.dropUsed=0;return out}")
        rec('掉落待結算時不能出售、使用裝備', r['n0'] == r['n1'] and r['g0'] == r['g1'], r)
        L = q("SELECT kind, delta, ref FROM ledger WHERE acc_id=? ORDER BY id", (acc_id('playerA'),))
        it = q("SELECT COUNT(*) n FROM items WHERE acc_id=? AND state='own'", (acc_id('playerA'),))[0]['n']
        rec('金幣帳本與裝備唯一 ID 索引', any(x['kind'] == 'play' and x['delta'] > 0 for x in L) and it == info['gear'], {'ledger': len(L), 'items': it, 'gear': info['gear']})
        # 重新整理還原（戰鬥中）
        await pg.evaluate("()=>{ACT.tab('adv');ACT.startRun('0')}")
        await until(pg, "()=>{const tp=document.querySelector('#tip');if(tp&&!tp.hidden){const b=tp.querySelector('[data-a=tipOk]');if(b)b.click()}const r=(()=>{if(B){if(!B.auto)ACT.rtAuto();return 1}if(RUN){const b=document.querySelector('#main [data-a=\"runNext\"]');if(b)b.click();if(RUN.view&&RUN.view.type==='fork')ACT.pickFork(0)}return 0})();return r&&B&&B.rt&&B.rt.t>2}", 60, 300)
        before = await pg.evaluate("()=>({inB:!!B,log:AUTH.log.length,ver:AUTH.ver})")
        await pg.evaluate("()=>authStore()")
        await pg.reload(wait_until='commit'); await pg.wait_for_timeout(3500)
        await pg.evaluate("([api])=>{localStorage.setItem('ao_api',api);const m=document.getElementById('maint');if(m)m.remove();MAINT=false;window.confirm=()=>true;MUTE=true}", [API])
        ok = await until(pg, "()=>AUTH.on&&!!B", 20)
        after = await pg.evaluate("()=>({inB:!!B,log:AUTH.log.length,ver:AUTH.ver})")
        rec('戰鬥中重新整理：以紀錄在本機重播還原戰鬥並接續', ok and before['inB'] and after['log'] >= before['log'], {'before': before, 'after': after})
        t0 = time.time()
        while time.time() - t0 < 200:
            r = await pg.evaluate(DRIVE)
            if r == 'done': break
            await pg.wait_for_timeout(150)
        await pg.evaluate("()=>{if(!B&&!RUN)ACT.tab('town')}")
        await settled(pg, 40)
        m, info = await srv_match(pg, 'playerA')
        rec('還原後完成探索：伺服器重播一致', m, info)
        if os.environ.get('ONLYR'): return
        # 伺服器離線
        SRV.terminate(); SRV.wait()
        g0 = await pg.evaluate("()=>S.gold")
        await pg.evaluate("()=>{ACT.fac('shop');ACT.closeM()}")
        ok = await until(pg, "()=>AUTH.st==='offline'", 25)
        await pg.evaluate("()=>{const it=Object.keys(ITEMS).filter(k=>ITEMS[k].price>0&&ITEMS[k].price<=40&&ITEMS[k].use)[0];ACT.buyItem(it)}")
        r = await pg.evaluate("()=>({st:AUTH.st,bar:!!document.getElementById('authbar'),gold:S.gold,q:AUTH.q.length})")
        rec('伺服器離線：顯示離線提示、暫停操作、本機不產生正式資產', ok and r['bar'] and r['gold'] == g0, r)
        SRV = start()
        ok = await until(pg, "()=>AUTH.st==='ok'", 40)
        await settled(pg, 30)
        m, info = await srv_match(pg, 'playerA')
        rec('伺服器恢復：自動重連、送出暫存紀錄並一致', ok and m, info)
        # 交易所：玩家 B（純 API）上架，A 在介面購買
        tb = reg('playerB'); s, jb = mkchar('playerB', tb, 'mage')
        SB = json.loads(jb['S']); eqd = set(v for v in SB['eq'].values() if v)
        sl = [k for k, v in SB['eq'].items() if v][0]
        s, js = sync('playerB', tb, [['a', 'openGear', str(SB['eq'][sl]), 0, int(time.time() * 1000)], ['a', 'unequip', sl, 0, int(time.time() * 1000)]])
        stb = state('playerB', tb); SB = json.loads(stb['S'])
        free = [g for g in SB['gear'] if g['u'] not in set(v for v in SB['eq'].values() if v)]
        rec('純 API 角色用操作紀錄卸下裝備（伺服器重播）', s == 200 and len(free) >= 1, {'s': s, 'free': len(free)})
        u = free[0]['u']; eq_u = [v for v in SB['eq'].values() if v]
        # v24 冒險者交易所（/api/market/*：託管＋待領取；完整測試在 tests/market24_test.py，介面流程由交易所 UI 測試負責）
        fixture('playerB', lv=20); stb = state('playerB', tb)
        s, j = post('/api/market/sell', {'name': 'playerB', 'token': tb, 'base': stb['ver'], 'kind': 'gear', 'u': eq_u[0], 'unit': 50, 'rid': 'o2-eq'}) if eq_u else (409, {'error': 'equipped'})
        rec('穿戴中的裝備不能上架', s == 409 and j.get('error') == 'equipped', j)
        stb = state('playerB', tb)
        s, j = post('/api/market/sell', {'name': 'playerB', 'token': tb, 'base': stb['ver'], 'kind': 'gear', 'u': u, 'unit': 60, 'rid': 'o2-sell'})
        gidL = q("SELECT gid, id FROM mk_listings WHERE seller=?", (acc_id('playerB'),))
        rec('上架：裝備從賣家角色移到交易所（託管）', s == 200 and all(g['u'] != u for g in json.loads(j['S'])['gear']) and len(gidL) == 1, {'s': s})
        tm = reg('playerM'); mkchar('playerM', tm); fixture('playerM', lv=20, gold=1000)
        lid = q("SELECT id FROM mk_listings WHERE state='open'")[0]['id']
        stm = state('playerM', tm); s1, j1 = post('/api/market/buy', {'name': 'playerM', 'token': tm, 'base': stm['ver'], 'id': lid, 'total': 60, 'ver': 1, 'rid': 'o2-buy'})
        stm = state('playerM', tm); s2, j2 = post('/api/market/buy', {'name': 'playerM', 'token': tm, 'base': stm['ver'], 'id': lid, 'total': 60, 'ver': 1, 'rid': 'o2-buy2'})
        ngear = len(json.loads(stm['S'])['gear']); s3, j3 = post('/api/market/claim', {'name': 'playerM', 'token': tm, 'base': stm['ver'], 'ids': 'all', 'rid': 'o2-claim'})
        stm = state('playerM', tm)
        own = q("SELECT acc_id, state FROM items WHERE gid=?", (gidL[0]['gid'],))[0]
        rec('購買：金幣扣款、裝備進背包、唯一 ID 轉移給買家', s1 == 200 and s2 == 409 and s3 == 200 and stm['gold'] == 1000 - 60 and len(json.loads(stm['S'])['gear']) == ngear + 1 and own['acc_id'] == acc_id('playerM') and own['state'] == 'own', {'s': [s1, s2, s3], 'gold': stm['gold'], 'own': dict(own)})
        stb = state('playerB', tb); g0 = stb['gold']
        s, j = post('/api/market/claim', {'name': 'playerB', 'token': tb, 'base': stb['ver'], 'ids': 'all', 'rid': 'o2-claimB'})
        rec('賣家從待領取領取貨款（扣 5% 成交稅）', s == 200 and j['gold'] == g0 + 60 - 3, {'s': s, 'gold': j.get('gold'), 'before': g0})
        # 交易後 A 繼續玩（買到的裝備參與重播）
        await pg.evaluate("()=>{ACT.closeM();const g=S.gear[S.gear.length-1];ACT.fac('smith');ACT.closeM();ACT.tab('town')}")
        await settled(pg); m, info = await srv_match(pg, 'playerA')
        rec('交易後繼續遊玩仍一致', m, info)
        # 公會建立費用（B 用測試資料設成 Lv20）
        fixture('playerB', lv=20, gold=1000); stb = state('playerB', tb)
        s, j = post('/api/guild/create', {'name': 'playerB', 'token': tb, 'gname': '霧之盾', 'base': stb['ver']})
        rec('公會建立費用：金幣不足時拒絕', s == 409 and j.get('error') == 'not enough gold', j)
        fixture('playerB', gold=5000); stb = state('playerB', tb)
        s, j = post('/api/guild/create', {'name': 'playerB', 'token': tb, 'gname': '霧之盾', 'base': stb['ver']})
        rec('公會建立費用：伺服器扣 3000 G 並建立公會', s == 200 and j['char']['gold'] == 2000 and j['guild']['name'] == '霧之盾', {'s': s, 'gold': (j.get('char') or {}).get('gold')})
        # 排行榜：只列伺服器權威角色
        top = get('/api/top?n=10'); s, j = post('/api/submit', {'acc': 'playerA', 'token': TOKA, 'power': 999999})
        rec('排行榜只列伺服器權威角色，拒絕客戶端上傳戰力', s == 403 and all(x.get('auth') for x in top) and len(top) >= 2, {'top': [(x['name'], x['power']) for x in top], 'submit': s})
        rec('頁面無 JS 錯誤', not pg.errs, pg.errs[:3])
    # ---------- 安全 ----------
    tc = reg('playerC'); mkchar('playerC', tc); st = state('playerC', tc); g0 = st['gold']
    s, j = sync('playerC', tc, [['a', 'gmGive', 'gold', 0, 0], ['a', 'importSave', 'AO1.x', 0, 0], ['a', 'reset', None, 0, 0]], st)
    rec('偽造／禁止的操作被忽略，角色不變', s == 200 and j['gold'] == g0 and j['res']['bad'] == 3, {'s': s, 'res': j.get('res')})
    st = state('playerC', tc); SCc = json.loads(st['S'])
    s, j = sync('playerC', tc, [['a', 'fac', 'smith', 0, 0], ['a', 'enh', str(SCc['eq']['main']), 0, 0]], st)
    rec('擲骰操作不能當一般操作送（必須伺服器擲骰）', s == 200 and 'roll:enh' in (j['res'].get('gate') or []) and j['gold'] == st['gold'], j.get('res'))
    st = state('playerC', tc)
    rare = None
    s, j = sync('playerC', tc, [['a', 'buyItem', 'IT091', 0, 0]], st)
    rec('畫面上沒有的按鈕（偽造購買）被拒絕', s == 200 and j['gold'] == st['gold'] and any(str(g).startswith('buyItem') for g in (j['res'].get('gate') or [])), j.get('res'))
    st = state('playerC', tc)
    row = q('SELECT * FROM chars WHERE acc_id=?', (acc_id('playerC'),))[0]
    xs = []
    for _ in range(3):
        dbw('UPDATE chars SET S=?, ui=?, rng=?, tseq=?, ver=?, ep=?, seeds=?, lastT=? WHERE acc_id=?', (row['S'], row['ui'], row['rng'], row['tseq'], row['ver'], row['ep'], row['seeds'], row['lastT'], acc_id('playerC')))
        s, j = sync('playerC', tc, [['a', 'fac', 'smith', 0, 0], ['a', 'smTab', 'enh', 0, 0], ['x', 'enh', str(SCc['eq']['main']), 0, 0]], state('playerC', tc))
        xs.append((s, str(j.get('rng'))))
    rec('伺服器擲骰：同樣的狀態重送，每次用新的秘密種子', all(x[0] == 200 for x in xs) and len(set(x[1] for x in xs)) == 3, xs)
    a1 = post('/api/char/state', {'name': 'playerC', 'token': tc, 'resume': 1})[1]['next']; a2 = post('/api/char/state', {'name': 'playerC', 'token': tc, 'fresh': 1})[1]['next']
    a3 = post('/api/char/state', {'name': 'playerC', 'token': tc, 'resume': 1})[1]['next']
    rec('重新進入（沒有待送紀錄）會作廢舊種子', a1['seed'] != a2['seed'] and a2 == a3, [a1['ep'], a2['ep'], a3['ep']])
    s, j = post('/api/char/mismatch', {'name': 'playerC', 'token': tc, 'ver': 1, 'S': json.dumps(dict(json.loads(state('playerC', tc)['S']), gold=123456))})
    mm = q('SELECT diff FROM mismatch')
    rec('不一致回報只記錄差異，不採用客戶端資料', s == 200 and j['n'] == 1 and state('playerC', tc)['gold'] != 123456 and len(mm) == 1, j)
    st = state('playerC', tc)
    s, j = sync('playerC', tc, [['s', 400000]], st)
    rec('戰鬥時間步超過實際經過時間（加速）被拒絕', s == 429, {'s': s, 'e': j.get('error')})
    st = state('playerC', tc); s1, _ = sync('playerC', tc, [['a', 'tab', 'bag', 0, 0]], st); s2, j2 = sync('playerC', tc, [['a', 'tab', 'bag', 0, 0]], st)
    rec('同一批紀錄重送（舊版本）被拒絕', s1 == 200 and s2 == 409 and j2.get('error') == 'stale', [s1, s2])
    st = state('playerC', tc); s, j = sync('playerC', tc, [], st, ep=st['ep'] + 99)
    rec('不存在的亂數期別被拒絕', s == 409 and j.get('error') == 'bad epoch', s)
    s, j = sync('playerC', tc, [], None, gv='0.1')
    rec('遊戲版本不符要求重新整理', s == 426, s)
    s, j = sync('playerC', tc, [['x', 1]])
    rec('格式錯誤的紀錄被拒絕', s == 400, s)
    try:
        s, j = sync('playerC', tc, [['a', 'tab', 'town', 0, 0]] * 90000)
    except Exception as e:
        s = 'closed'
    rec('超大紀錄被拒絕', s in (400, 413, 'closed'), s)
    s, j = post('/api/char/sync', {'name': 'playerC', 'token': 'bad', 'base': 1, 'ep': 0, 'log': []})
    rec('未登入不能同步', s == 403, s)
    s, j = post('/api/char/create', {'name': 'playerC', 'token': tc, 'cname': 'x2', 'cls': 'mage'})
    rec('一個帳號只能有一個線上角色', s == 409, s)
    stc = state('playerC', tc); SC = json.loads(stc['S']); fixture('playerC', lv=20, gear=SC['gear'] + [dict(SC['gear'][0], u=999, bind=1)]); stc = state('playerC', tc)
    s, j = post('/api/market/sell', {'name': 'playerC', 'token': tc, 'base': stc['ver'], 'kind': 'gear', 'u': 999, 'unit': 10, 'rid': 'o2-bind'})
    rec('綁定裝備不能上架', s in (409, 404), {'s': s, 'e': j.get('error')})
    # ---------- 併發 ----------
    names = ['racer%d' % i for i in range(6)]; toks = {}
    for n in names:
        toks[n] = reg(n); mkchar(n, toks[n]); fixture(n, gold=1000, lv=20)
    td = reg('dealer'); s, jd = mkchar('dealer', td); SD = json.loads(jd['S'])
    sl = [k for k, v in SD['eq'].items() if v][0]; sync('dealer', td, [['a', 'openGear', str(SD['eq'][sl]), 0, int(time.time() * 1000)], ['a', 'unequip', sl, 0, int(time.time() * 1000)]])
    fixture('dealer', lv=20); std = state('dealer', td); SD = json.loads(std['S']); fu = [g['u'] for g in SD['gear'] if g['u'] not in set(v for v in SD['eq'].values() if v)][0]
    post('/api/market/sell', {'name': 'dealer', 'token': td, 'base': std['ver'], 'kind': 'gear', 'u': fu, 'unit': 500, 'rid': 'o2-dealer'})
    lid = q("SELECT id FROM mk_listings WHERE seller=? AND state='open'", (acc_id('dealer'),))[0]['id']
    def buy(n):
        st = state(n, toks[n]); return post('/api/market/buy', {'name': n, 'token': toks[n], 'base': st['ver'], 'id': lid, 'total': 500, 'ver': 1, 'rid': 'o2-race-' + n})[0]
    with ThreadPoolExecutor(6) as ex:
        res = list(ex.map(buy, names))
    golds = [state(n, toks[n])['gold'] for n in names]
    rec('6 人同時搶購同一件：只有 1 人成功、金幣守恆', res.count(200) == 1 and sorted(golds) == [500] + [1000] * 5, {'res': res, 'golds': golds})
    def daily(_):
        st = state('racer0', toks['racer0']); return post('/api/daily/claim', {'name': 'racer0', 'token': toks['racer0'], 'base': st['ver']})[0]
    with ThreadPoolExecutor(5) as ex:
        res = list(ex.map(daily, range(5)))
    rec('同時領每日獎勵 5 次：只成功 1 次', res.count(200) == 1, res)
    st = state('racer1', toks['racer1'])
    def ps(_):
        return sync('racer1', toks['racer1'], [['a', 'tab', 'bag', 0, 0]], st)[0]
    with ThreadPoolExecutor(4) as ex:
        res = list(ex.map(ps, range(4)))
    rec('同一版本同時送 4 批紀錄：只接受 1 批', res.count(200) == 1 and all(x == 409 for x in res if x != 200), res)
    # ---------- 日期結算與稽核 ----------
    stx = state('racer2', toks['racer2']); SX = json.loads(stx['S']); sl = [k for k, v in SX['eq'].items() if v][0]
    sync('racer2', toks['racer2'], [['a', 'openGear', str(SX['eq'][sl]), 0, int(time.time() * 1000)], ['a', 'unequip', sl, 0, int(time.time() * 1000)]]); stx = state('racer2', toks['racer2']); SX = json.loads(stx['S'])
    fu = [g['u'] for g in SX['gear'] if g['u'] not in set(v for v in SX['eq'].values() if v)][0]
    post('/api/market/sell', {'name': 'racer2', 'token': toks['racer2'], 'base': stx['ver'], 'kind': 'gear', 'u': fu, 'unit': 77, 'rid': 'o2-exp'})
    dbw("UPDATE mk_listings SET expires=? WHERE seller=? AND state='open'", (int(time.time() * 1000) - 1000, acc_id('racer2')))
    out = subprocess.run([sys.executable, os.path.join(tmp, 'db_admin.py'), 'settle'], env=dict(ENV, RANK_DB=DBF), capture_output=True, text=True)
    ml = post('/api/market/pending', {'name': 'racer2', 'token': toks['racer2']})[1]
    rec('伺服器日期結算：到期商品退回賣家待領取', '"expired": 1' in out.stdout and any(m['reason'] == 'expired' and m['kind'] == 'gear' for m in ml['list']), {'out': out.stdout.strip()[:120], 'err': out.stderr[-200:]})
    stx = state('racer2', toks['racer2']); ng = len(json.loads(stx['S'])['gear']); s, j = post('/api/market/claim', {'name': 'racer2', 'token': toks['racer2'], 'base': stx['ver'], 'ids': 'all', 'rid': 'o2-expclaim'})
    rec('領回到期商品（同一個唯一 ID）', s == 200 and len(json.loads(j['S'])['gear']) == ng + 1 and any(g['u'] for g in json.loads(j['S'])['gear']), s)
    out = subprocess.run([sys.executable, os.path.join(tmp, 'db_admin.py'), 'audit'], env=dict(ENV, RANK_DB=DBF), capture_output=True, text=True)
    rec('資產稽核：帳本金幣＝角色金幣、裝備索引一致、無重複', out.returncode == 0 and 'audit ok' in out.stdout, out.stdout[-300:] + out.stderr[-200:])
    dup = q("SELECT gid, COUNT(*) n FROM items WHERE state IN ('own','market','pending') GROUP BY gid HAVING n>1")
    rec('全服沒有重複的裝備唯一 ID', not dup, [dict(x) for x in dup])
asyncio.run(main())
SRV.terminate()
ok = sum(v['ok'] for v in R.values()); print(f'{ok}/{len(R)}')
json.dump(R, open('/tmp/online2_test.json', 'w'), ensure_ascii=False, default=str)
