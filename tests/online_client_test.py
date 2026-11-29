"""線上第一階段客戶端測試：本機伺服器＋瀏覽器。聊天、好友、私訊、公會介面、長輪詢即時更新、伺服器離線提示、排行榜暫停、存檔不受影響。
用法：python3 tests/online_client_test.py"""
import asyncio, json, os, shutil, subprocess, sys, tempfile, time, base64, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import page, setup_char, ROOT
def _h36(j):
    h = 0
    b = j.encode('utf-16-le')
    for i in range(0, len(b), 2):
        h = (h * 31 + (b[i] | (b[i + 1] << 8))) & 0xffffffff
    o = ''
    while True:
        h, r = divmod(h, 36); o = '0123456789abcdefghijklmnopqrstuvwxyz'[r] + o
        if not h: return o
def _code(o):
    j = json.dumps(o, ensure_ascii=False, separators=(',', ':'))
    return 'AO1.' + base64.b64encode(j.encode('utf-8')).decode() + '.' + _h36(j)

R = {}
def rec(k, ok, info=None):
    R[k] = {'ok': bool(ok), 'info': info}; print(('PASS ' if ok else 'FAIL ') + k, json.dumps(info, ensure_ascii=False, default=str)[:260], flush=True)
PORT = '8797'; API = f'http://127.0.0.1:{PORT}'
tmp = tempfile.mkdtemp(); shutil.copy(os.path.join(ROOT, 'tools', 'rank_server.py'), tmp)
open(os.path.join(tmp, 'flags.json'), 'w').write('{"auth": false, "rank": false, "market": false, "daily": false, "guildfee": false}')
def start():
    return subprocess.Popen([sys.executable, os.path.join(tmp, 'rank_server.py')], env=dict(os.environ, RANK_PORT=PORT, RANK_GAME_DIR=ROOT, RANK_WORKERS='1'), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
def post(path, body):
    req = urllib.request.Request(API + path, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=20) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b'{}')
code = lambda n, lv: _code({'name': n, 'lv': lv, 'v': 3})
async def main():
    srv = start(); time.sleep(1.2)
    _, a = post('/api/acc/register', {'name': 'alice01', 'pw': 'secret1', 'data': code('艾莉絲', 40)})
    _, b = post('/api/acc/register', {'name': 'bobby01', 'pw': 'secret1', 'data': code('鮑伯', 30)})
    tagB = post('/api/friend/list', {'name': 'bobby01', 'token': b['token']})[1]['me']['tag']
    try:
        async with page(seed=5) as pg:
            await setup_char(pg, 'swordsman', 'knight', 40, 3)
            await pg.evaluate("([api,tk])=>{localStorage.setItem('ao_api',api);const m=document.getElementById('maint');if(m)m.remove();window.confirm=()=>true;ACC={n:'alice01',tk,ts:0,dirty:0};ONL.cfg=null;onlCfg(true)}", [API, a['token']])
            await pg.wait_for_timeout(4500)
            r = await pg.evaluate("()=>({flags:ONL.flags,st:ONL.st,poll:ONL.poll})")
            rec('連上本機伺服器：讀到功能開關、啟動長輪詢', r['flags'] and r['flags']['chat'] and r['poll'], r)
            await pg.evaluate("()=>{TAB='town';render()}")
            r = await pg.evaluate("()=>!!document.querySelector('[data-a=\"onlOpen\"]')")
            rec('城鎮快捷列出現「線上」入口', r)
            await pg.evaluate("()=>ACT.onlOpen('world')"); await pg.wait_for_timeout(800)
            await pg.fill('#onlIn', '<b>大家好</b>'); await pg.click('[data-a="onlSend"]'); await pg.wait_for_timeout(1500)
            h = await pg.evaluate("()=>document.querySelector('#onlLog').innerHTML")
            rec('世界聊天：介面送出後經長輪詢顯示，文字已跳脫（無 HTML 注入）', '大家好' in h and '<b>大家好' not in h, h[-200:])
            post('/api/chat/send', {'name': 'bobby01', 'token': b['token'], 'text': '鮑伯來了'}); await pg.wait_for_timeout(1500)
            h = await pg.evaluate("()=>document.querySelector('#onlLog').innerHTML")
            rec('其他玩家的發言即時出現（長輪詢）', '鮑伯來了' in h, h[-120:])
            await pg.evaluate("()=>ACT.onlTab('friends')"); await pg.wait_for_timeout(800)
            await pg.fill('#onlFr', tagB); await pg.click('[data-a="onlFrAdd"]'); await pg.wait_for_timeout(800)
            post('/api/friend/accept', {'name': 'bobby01', 'token': b['token'], 'target': (await pg.evaluate("()=>ONL.me"))}); await pg.wait_for_timeout(1500)
            await pg.evaluate("()=>{ONL.fr=null;drawModal()}"); await pg.wait_for_timeout(800)
            h = await pg.evaluate("()=>document.querySelector('#modal').innerHTML")
            rec('好友：介面送出申請、對方接受後列在好友清單', '鮑伯' in h and 'onlDm' in h, None)
            post('/api/dm/send', {'name': 'bobby01', 'token': b['token'], 'target': await pg.evaluate("()=>ONL.me"), 'text': '悄悄話'}); await pg.wait_for_timeout(1500)
            r = await pg.evaluate("()=>({u:ONL.unread,dm:JSON.stringify(ONL.dm)})")
            rec('私訊：收到即時通知與未讀數', r['u'] >= 1 and '悄悄話' in r['dm'], r)
            await pg.evaluate(f"()=>ACT.onlDm('{tagB}')"); await pg.wait_for_timeout(600); await pg.fill('#onlIn', '回你'); await pg.click('[data-a="onlSend"]'); await pg.wait_for_timeout(800)
            s, j = post('/api/dm/history', {'name': 'bobby01', 'token': b['token'], 'target': await pg.evaluate("()=>ONL.me")})
            rec('私訊：介面回覆送達對方', s == 200 and j['msgs'][-1]['text'] == '回你', j['msgs'][-1:])
            await pg.evaluate("()=>ACT.onlTab('guild')"); await pg.wait_for_timeout(800); await pg.fill('#onlGn', '晨星騎士團'); await pg.click('[data-a="onlGCreate"]'); await pg.wait_for_timeout(1200)
            h = await pg.evaluate("()=>document.querySelector('#modal').innerHTML")
            rec('公會：介面建立公會、顯示公會頻道與成員', '晨星騎士團' in h and '會長' in h, None)
            await pg.evaluate("()=>{closeM();ACT.fac('inn')}"); h = await pg.evaluate("()=>document.querySelector('#modal').innerHTML")
            await pg.evaluate("()=>ACT.inTab('onl:friends')"); r = await pg.evaluate("()=>({k:MODAL.k,tab:ONL.tab,back:document.querySelector('#modal').innerHTML.includes('返回瑪莎')})")
            rec('瑪莎入口（好友・私訊、世界聊天）開啟線上頁並可返回', '好友・私訊' in h and r['k'] == 'online' and r['tab'] == 'friends' and r['back'], r)
            await pg.evaluate("()=>{ACT.fac('guild')}"); h = await pg.evaluate("()=>document.querySelector('#modal').innerHTML")
            rec('莉雅入口出現「玩家公會」', '玩家公會' in h, None)
            await pg.evaluate("()=>{closeM();openM('rank')}"); await pg.wait_for_timeout(500); h = await pg.evaluate("()=>document.querySelector('#modal').innerHTML")
            rec('競爭排行榜暫停（伺服器 rank 關閉）', '競爭排行榜暫停' in h, None)
            await pg.evaluate("()=>closeM()")
            # 伺服器離線
            srv.terminate(); srv.wait(); await pg.wait_for_timeout(500)
            gold0 = await pg.evaluate("()=>{S.gold=4242;save();return JSON.parse(localStorage.getItem(KEY)).gold}")
            await pg.evaluate("()=>ACT.onlOpen('world')"); await pg.wait_for_timeout(300)
            if await pg.evaluate("()=>!!document.querySelector('#onlIn')"):
                await pg.fill('#onlIn', '離線時送出'); await pg.click('[data-a="onlSend"]')
            await pg.wait_for_timeout(5000)
            await pg.evaluate("()=>drawModal()")
            r = await pg.evaluate("()=>({st:ONL.st,h:document.querySelector('#modal').innerHTML.includes('伺服器離線'),gold:S.gold,saved:JSON.parse(localStorage.getItem(KEY)).gold})")
            rec('伺服器離線：顯示離線提示；單機狀態與存檔不受影響', r['st'] == 'offline' and r['h'] and r['gold'] == 4242 and r['saved'] == 4242 and gold0 == 4242, r)
            await pg.evaluate("()=>{closeM();ACT.fac('shop');closeM();startRun(0);B=null;RUN=null;TAB='town';render()}")
            srv = start(); time.sleep(1.2); await pg.evaluate("()=>ACT.onlRetry()"); await pg.wait_for_timeout(3000)
            r = await pg.evaluate("()=>({st:ONL.st,poll:ONL.poll})")
            rec('伺服器恢復後自動重連', r['st'] == 'ok' and r['poll'], r)
            rec('頁面無 JS 錯誤', not pg.errs, pg.errs[:3])
    finally:
        srv.terminate(); shutil.rmtree(tmp, ignore_errors=True)
    ok = sum(v['ok'] for v in R.values()); print(f'{ok}/{len(R)}')
    json.dump(R, open('/tmp/online_client_test.json', 'w'), ensure_ascii=False, default=str)
asyncio.run(main())
