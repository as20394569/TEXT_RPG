"""play12.js 客戶端測試（子代理 B）：自製假伺服器（靜態檔＋假 /api/*），驗證
攔截操作、預取時機、503 冪等重送、confirm 重送、h 不一致恢復、結算採用、重新登入接續、旗標關閉不介入。
用法：python3 tests/play_client_test.py
"""
import asyncio, json, os, sys, threading, time
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.environ.get('PLAY_CLIENT_PORT', '8791'))
os.environ['TEST_PORT'] = str(PORT)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import page  # noqa: E402

ST = {'flags': {'auth': True, 'play': True}, 'S': None, 'ver': 1, 'play': None,
      'start': None, 'step': None, 'pstate': None, 'reqs': []}
LOCK = threading.Lock()

class H(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def _j(self, code, o):
        b = json.dumps(o).encode()
        self.send_response(code); self.send_header('Content-Type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Content-Length', str(len(b)))
        self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        if self.path.startswith('/api/config'):
            return self._j(200, {'ok': True, 'time': int(time.time() * 1000), 'day': 'd', 'ver': 1, 'flags': ST['flags']})
        if self.path.startswith('/api/'):
            return self._j(200, []) if self.path.startswith('/api/top') else self._j(404, {'error': 'nf'})
        return super().do_GET()
    def do_OPTIONS(self):
        self.send_response(204); self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type'); self.end_headers()
    def do_POST(self):
        n = int(self.headers.get('Content-Length') or 0); body = json.loads(self.rfile.read(n) or b'{}')
        p = self.path[len('/api/'):]; rec = {'p': p, 'b': body, 'tin': time.time()}
        with LOCK: ST['reqs'].append(rec)
        code, o = 404, {'error': 'nf'}
        if p == 'char/state':
            code, o = 200, {'exists': True, 'ver': ST['ver'], 'S': ST['S'], 'ui': {'TAB': 'town'}, 'rng': [1, 2, 3, 4], 'tseq': 0, 'ep': 1}
            if ST['play']: o['play'] = ST['play']
        elif p == 'char/ticket': code, o = 200, {'ep': 2, 'seed': 'abcdef01'}
        elif p == 'play/start' and ST['start']: code, o = ST['start'](body)
        elif p == 'play/step' and ST['step']: code, o = ST['step'](body)
        elif p == 'play/state' and ST['pstate']: code, o = 200, ST['pstate']
        rec['tout'] = time.time(); rec['code'] = code
        self._j(code, o)

def serve():
    srv = ThreadingHTTPServer(('127.0.0.1', PORT), partial(H, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start(); return srv

R = {}
def rec(k, ok, info=None):
    R[k] = bool(ok); print(('PASS ' if ok else 'FAIL ') + k, json.dumps(info, ensure_ascii=False, default=str)[:300], flush=True)
def reqs(p, k=None):
    with LOCK: return [r for r in ST['reqs'] if r['p'] == p and (k is None or r['b'].get('k') == k)]
K = lambda i: ['k', '%032x' % (i + 1), '%032x' % (i + 100)]
def chunk(log, end, vt, h, **kw):
    return dict({'log': log, 'tm': [0] * len(log), 'vt': vt, 'end': end, 'h': h, 'hcore': '', 'res': {}, 'view': {'run': True}}, **kw)

ORACLE = """(log)=>{const s0=JSON.stringify(S),ui=authUiGet(),rng=AUTH.rng&&{s:AUTH.rng.s.slice()},rd=AUTH.rngD&&{s:AUTH.rngD.s.slice()},ts=AUTH.tseq,now=AUTH.now,la=AUTH.lastA;
 authApply(log);const h=authHash(JSON.stringify(S));
 S=JSON.parse(s0);EFC=null;B=null;RUN=null;STORY=null;MODAL=null;AUTH.T={};authUiSet(ui);AUTH.rng=rng;AUTH.rngD=rd;AUTH.tseq=ts;AUTH.now=now;AUTH.lastA=la;
 try{cancelAnimationFrame(RTK.raf);RTK.raf=0}catch(e){}const tp=document.getElementById('tip');if(tp)tp.hidden=true;render();return h}"""

async def main():
    srv = serve()
    try:
        async with page(seed=3) as pg:
            S0 = await pg.evaluate("""()=>{const m=document.getElementById('maint');if(m)m.remove();MAINT=false;localStorage.clear();MUTE=true;
              newGame('測試','swordsman','m');S.tut=Object.fromEntries(Object.keys(TIPS).map(k=>[k,1]));STORY=null;MODAL=null;TAB='town';save();render();return JSON.stringify(S)}""")
            # 單機（未登入）：完全不介入
            r = await pg.evaluate("()=>{ACT.startRun(0);const o={run:!!RUN,pr:!!AUTH.pr};RUN=null;B=null;S=JSON.parse(localStorage.getItem(KEY));TAB='town';render();return o}")
            rec('單機模式：startRun 本機直接開局、無 AUTH.pr、沒有任何 API 請求', r['run'] and not r['pr'] and not ST['reqs'], r)
            ST['S'] = S0
            await pg.evaluate("""async(api)=>{localStorage.setItem('ao_api',api);window.__cf=[];window.confirm=m=>{__cf.push(m);return true};
              ACC={n:'t1',tk:'x',ts:0,dirty:0};ONL.cfg=null;await onlCfg(true);await authBoot()}""", f'http://127.0.0.1:{PORT}')
            r = await pg.evaluate("()=>({on:AUTH.on,st:AUTH.st,ver:AUTH.ver,play:ONL.flags&&ONL.flags.play})")
            rec('假伺服器登入：線上角色啟用、play 旗標開', r['on'] and r['st'] == 'ok' and r['ver'] == 1 and r['play'], r)
            gold0 = await pg.evaluate("()=>S.gold")
            L0 = [K(0), ['a', 'startRun', 0, 0, 1700000000000]]
            h0 = await pg.evaluate(ORACLE, L0)
            Sset = json.loads(S0); Sset['gold'] = gold0 + 123
            seen = {'k2': 0}
            def start(b): return 200, {'run': 'r1', 'k': 0, 'chunk': chunk(L0, 'input', 200, h0)}
            def step(b):
                k = b.get('k'); A = b.get('acts') or []
                if k == 1: time.sleep(0.8); return 200, {'run': 'r1', 'k': 1, 'chunk': chunk([K(1)], 'more', 1000, h0)}
                if k == 2:
                    seen['k2'] += 1
                    if seen['k2'] == 1: return 503, {'error': 'busy'}
                    return 200, {'run': 'r1', 'k': 2, 'chunk': chunk([K(2)], 'more', 1000, h0)}
                if k == 3:
                    if not A or not A[-1][3]: return 200, {'run': 'r1', 'k': 3, 'chunk': chunk([], 'confirm', 0, '', ask='要繼續嗎？')}
                    return 200, {'run': 'r1', 'k': 3, 'chunk': chunk([K(3)], 'more', 1000, 'deadbeef')}
                if k == 4:
                    return 200, {'run': 'r1', 'k': 4, 'chunk': chunk([K(4)], 'quiet', 300, '', settled={'ver': 2, 'S': json.dumps(Sset), 'ui': {'TAB': 'town'}, 'rng': [5, 6, 7, 8], 'tseq': 0, 'ep': 3})}
                return 409, {'error': 'order'}
            ST['start'] = start; ST['step'] = step
            ST['pstate'] = {'run': {'id': 'r1', 'k': 3, 'S0': S0, 'ui0': {'TAB': 'town'}, 'rng0': [1, 2, 3, 4], 'seed0': '', 'tseq0': 0, 'lastT0': 0,
                                    'log': L0 + [K(1), K(2), K(3)], 'tm': []}}
            await pg.evaluate("()=>{ACT.startRun(0)}"); await pg.wait_for_timeout(1200)
            r = await pg.evaluate("()=>({pr:!!AUTH.pr,k:AUTH.pr&&AUTH.pr.k,run:!!RUN,log:AUTH.log.length,end:AUTH.pr&&AUTH.pr.end})")
            st = reqs('play/start')
            rec('開局：改呼叫 play/start（帶 base 與 RUNSTART 操作），不領票券；播放第 0 段後 RUN 存在', len(st) == 1 and st[0]['b']['act'][0] == 'startRun' and st[0]['b']['base'] == 1
                and not reqs('char/ticket') and r['pr'] and r['k'] == 0 and r['run'] and r['log'] == 0, [r, st and st[0]['b']])
            rec('第 0 段 h 一致：沒有觸發恢復', not reqs('play/state'), None)
            r = await pg.evaluate("()=>{ACT.tab('char');const t=TAB;ACT.tipOk('zz');return {tab:t,zz:!!S.tut.zz,pend:AUTH.pr.pend.length,inf:AUTH.pr.inf}}")
            await pg.wait_for_timeout(300)
            ind = await pg.evaluate("()=>{const e=document.getElementById('prwait');return e&&!e.hidden?e.textContent:''}")
            rec('探索中操作：tab 本機執行；tipOk 不在本機執行，等 input 時立即送出；顯示等待指示', r['tab'] == 'char' and not r['zz'] and '等待伺服器' in ind, [r, ind])
            await pg.wait_for_timeout(900)
            s1 = reqs('play/step', 1)
            rec('k=1 請求只帶 tipOk（純介面 tab 不送出）', len(s1) == 1 and [a[0] for a in s1[0]['b']['acts']] == ['tipOk'] and s1[0]['b']['acts'][0][1] == 'zz', s1 and s1[0]['b'])
            # 等 k=2 成功，然後排入下一個操作（應該跟著 k=3 送出）
            for _ in range(80):
                if seen['k2'] >= 2: break
                await pg.wait_for_timeout(50)
            await pg.evaluate("()=>ACT.tipOk('yy')")
            s2 = reqs('play/step', 2)
            if s1 and s2:
                gap = s2[0]['tin'] - s1[0]['tout']
                rec('預取：門檻 PR_PREFETCH=1300ms 大於 1000ms 段 → 收到一段就立刻預取下一段（經通道往返數百毫秒，避免停格）', 0 <= gap <= 0.25, round(gap, 3))
            rec('503：以同一 k、相同內容退避重送', len(s2) == 2 and s2[0]['b'] == s2[1]['b'] and s2[1]['tin'] - s2[0]['tout'] >= 0.5, [len(s2), s2 and round(s2[-1]['tin'] - s2[0]['tout'], 2)])
            await pg.wait_for_timeout(3500)
            s3 = reqs('play/step', 3); cf = await pg.evaluate("()=>__cf")
            rec('confirm：顯示 ask 後帶 cq 重送同一段', len(s3) == 2 and s3[0]['b']['acts'][-1][3] == [] and s3[1]['b']['acts'][-1][3] == [1]
                and s3[1]['b']['acts'][-1][:2] == ['tipOk', 'yy'] and cf == ['要繼續嗎？'], [[x['b']['acts'] for x in s3], cf])
            rec('h 不一致：呼叫 play/state 從 S0 重播恢復，接著要 k=4', len(reqs('play/state')) == 1 and len(reqs('play/step', 4)) >= 1, [len(reqs('play/state')), len(reqs('play/step', 4))])
            r = await pg.evaluate("()=>({pr:!!AUTH.pr,gold:S.gold,ver:AUTH.ver,run:!!RUN,b:!!B,err:AUTH.prx.lastErr||null})")
            rec('quiet 段播完：authAdopt(settled)、清除 AUTH.pr', not r['pr'] and r['gold'] == gold0 + 123 and r['ver'] == 2 and not r['run'], r)
            # 重新登入接續
            ST['ver'] = 2; ST['S'] = json.dumps(Sset); ST['play'] = {'run': 'r2', 'k': 1}
            ST['pstate'] = {'run': {'id': 'r2', 'k': 1, 'S0': S0, 'ui0': {'TAB': 'town'}, 'rng0': [1, 2, 3, 4], 'seed0': '', 'tseq0': 0, 'lastT0': 0, 'log': L0 + [K(1)], 'tm': []}}
            ST['step'] = lambda b: (200, {'run': 'r2', 'k': b['k'], 'chunk': chunk([K(b['k'])], 'input', 0, None)})
            n0 = len(reqs('play/state'))
            await pg.evaluate("async()=>{AUTH.on=false;await authBoot()}"); await pg.wait_for_timeout(700)
            r = await pg.evaluate("()=>({pr:!!AUTH.pr,run:AUTH.pr&&AUTH.pr.run,k:AUTH.pr&&AUTH.pr.k,R:!!RUN,end:AUTH.pr&&AUTH.pr.end})")
            s = [x for x in reqs('play/step', 2) if x['b'].get('run') == 'r2']
            rec('重新登入：char/state 帶 play → play/state 重建 → 接續要下一段', len(reqs('play/state')) == n0 + 1 and r['pr'] and r['run'] == 'r2' and r['R'] and r['k'] == 2 and len(s) == 1, r)
            # 戰鬥手動操作優先送出：緩衝還有 2 秒（> 預取門檻 600ms）時，rtAuto 不等門檻立即送 step
            await pg.wait_for_timeout(300)
            r = await pg.evaluate("()=>{const pr=AUTH.pr;pr.end='more';pr.q.push({i:0,t:0,sd:0,log:[],tm:[],vt:2000,end:'more'});return {k:pr.k,busy:pr.busy,inf:!!pr.inf}}")
            kq = r['k'] + 1; n0 = len(reqs('play/step', kq))
            await pg.wait_for_timeout(300)
            idle = len(reqs('play/step', kq)) - n0
            t0 = time.time(); await pg.evaluate("()=>ACT.rtAuto()")
            for _ in range(40):
                if len(reqs('play/step', kq)) > n0 + idle: break
                await pg.wait_for_timeout(25)
            sq = reqs('play/step', kq)[n0 + idle:]
            dt = sq and sq[0]['tin'] - t0
            rec('手動戰鬥操作（rtAuto）：不等預取門檻，立刻送出 step（帶該操作）', idle == 0 and len(sq) >= 1 and [a[0] for a in sq[0]['b']['acts']] == ['rtAuto'] and dt < 0.35,
                [r, idle, dt and round(dt, 3), sq and sq[0]['b']['acts']])
            ST['play'] = None; ST['flags'] = {'auth': True, 'play': False}
            r = await pg.evaluate("""async()=>{AUTH.pr=null;B=null;RUN=null;STORY=null;MODAL=null;AUTH.T={};S=JSON.parse(localStorage.getItem(KEY));TAB='town';ONL.flags.play=false;render();
              const n=0;ACT.startRun(0);await new Promise(r=>setTimeout(r,1500));return {pr:!!AUTH.pr,run:!!RUN,log:AUTH.log.length}}""")
            nst = len(reqs('play/start'))
            rec('play 旗標關閉：走既有票券流程，不呼叫 play/start、不建立 AUTH.pr', len(reqs('char/ticket')) == 1 and nst == 1 and not r['pr'] and r['run'] and r['log'] >= 1, r)
            rec('沒有頁面錯誤', not pg.errs, pg.errs[:3])
    finally:
        srv.shutdown()
    bad = [k for k, v in R.items() if not v]
    print('RESULT', 'ALL PASS' if not bad else 'FAIL: ' + ', '.join(bad), f'{len(R) - len(bad)}/{len(R)}')
    return 0 if not bad else 1

if __name__ == '__main__':
    sys.exit(asyncio.run(main()))
