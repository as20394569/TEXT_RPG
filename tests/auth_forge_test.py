"""操作紀錄偽造測試（只用伺服器重播程式，不開瀏覽器）：拿一份真實客戶端紀錄（auth_det_test 產生的 /tmp/cap0.json），
改造成各種偽造版本，確認伺服器重播能擋下或不給好處。用法：python3 tests/auth_forge_test.py"""
import json, os, subprocess, sys, copy
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
cap = json.load(open('/tmp/cap0.json'))
cap['log'] = [e for e in cap['log'] if not (e[0] == 'a' and e[1] == 'smSel' and e[2] in (None, 'null'))]   # 測試腳本的假點擊（沒有選中裝備），不是玩家操作
W = subprocess.Popen(['node', os.path.join(ROOT, 'tools', 'sim_worker.js'), ROOT], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
W.stdout.readline()
n = [0]
def job(log, **kw):
    n[0] += 1
    j = {'id': n[0], 'op': 'job', 'S': cap['S0'], 'ui': cap['ui'], 'rng': cap['rng'], 'tseq': 0, 'log': log, 'tmin': 0, 'tmax': 9e15, 'gate': 'enforce', 'info': 1, 'dseed': 'dd'}
    j.update(kw); W.stdin.write(json.dumps(j) + '\n'); W.stdin.flush(); return json.loads(W.stdout.readline())
R = []
def rec(k, ok, info=''):
    R.append(ok); print(('PASS ' if ok else 'FAIL ') + k, str(info)[:260], flush=True)
base = job(cap['log']); S0 = json.loads(base['S'])
rec('原始紀錄重播成功（作為對照）', base['ok'] and base['res']['bad'] == 0, base['res'])
# 1 計時器提早觸發：把第一個在戰鬥裡登記的長計時器觸發時間改成登記當下
L = copy.deepcopy(cap['log'])
ti = [i for i, e in enumerate(L) if e[0] == 't']
lastA = 0; early = None
for i, e in enumerate(L):
    if e[0] == 'a': lastA = e[4]
    if e[0] == 't' and e[2] - lastA > 1500 and early is None:
        early = i; L[i] = ['t', e[1], lastA]
r = job(L)
rec('計時器提早觸發（時間早於登記＋延遲）被拒絕', early is not None and r['res'].get('early', 0) >= 1, {'idx': early, 'res': r['res']})
# 2 偽造計時器（沒登記過的編號）
L = copy.deepcopy(cap['log']); L.insert(ti[0], ['t', 9999, L[ti[0]][2]])
r = job(L); rec('沒登記過的計時器被忽略', r['res']['bad'] >= 1 and json.loads(r['S'])['gold'] == S0['gold'], r['res'])
# 3 重複觸發同一個計時器
L = copy.deepcopy(cap['log']); L.insert(ti[0] + 1, copy.deepcopy(L[ti[0]]))
r = job(L); rec('同一個計時器重複觸發被忽略', r['res']['bad'] >= 1, r['res'])
# 4 多塞戰鬥時間步（戰鬥結束後）
L = copy.deepcopy(cap['log']) + [['s', 5000]]
r = job(L); rec('戰鬥外的時間步不產生效果', json.loads(r['S'])['exp'] == S0['exp'] and json.loads(r['S'])['gold'] == S0['gold'], r['res'])
# 5 卡住保險（w）在 9 秒內觸發
L = copy.deepcopy(cap['log']); si = next(i for i, e in enumerate(L) if e[0] == 's'); L.insert(si + 1, ['w', L[0][4] if L[0][0] == 'a' else 0])
r = job(L); rec('卡住保險不能在 9 秒內觸發', r['res']['bad'] >= 1, r['res'])
# 6 偽造按鈕：直接送高級藥水購買、GM、刪除角色
r = job([['a', 'buyItem', 'IT104', 0, 0], ['a', 'gmGold', '99999', 0, 0], ['a', 'reset', None, 0, 0]])
rec('畫面上沒有的購買、GM、重置都被拒絕', r['res']['bad'] == 3 and json.loads(r['S'])['gold'] == json.loads(cap['S0'])['gold'], r['res'])
# 7 擲骰操作偽裝成一般操作
r = job([['a', 'fac', 'smith', 0, 0], ['a', 'smTab', 'enh', 0, 0], ['a', 'enh', str(json.loads(cap['S0'])['eq']['main']), 0, 0]])
rec('擲骰操作偽裝成一般操作被拒絕', 'roll:enh' in (r['res'].get('gate') or []), r['res'])
# 8 擲骰操作沒有伺服器種子
r = job([['a', 'fac', 'smith', 0, 0], ['x', 'enh', str(json.loads(cap['S0'])['eq']['main']), 0, 0]], xseeds=[])
rec('擲骰操作沒有伺服器種子時不執行', r['res']['bad'] >= 1, r['res'])
# 9 掉落秘密種子：換種子 → 掉落不同、其餘結果相同
r1 = job(cap['log'], dseed='aa' * 16); r2 = job(cap['log'], dseed='bb' * 16)
g1 = json.loads(r1['S'])['gear']; g2 = json.loads(r2['S'])['gear']
rec('掉落改由伺服器秘密種子決定：換種子掉落不同，戰鬥與其他結果相同', r1['hcore'] == r2['hcore'] and json.dumps(g1) != json.dumps(g2), {'gear': [len(g1), len(g2)], 'hcore': r1['hcore'] == r2['hcore']})
rec('掉落不影響戰鬥亂數（主亂數最後狀態相同）', r1['rng'] == r2['rng'], '')
# 10 指紋必須對應回傳的資料（排行榜資訊計算不能影響指紋）
ra = job(cap['log'], info=1, dseed='cc' * 16); rb = job(cap['log'], info=0, dseed='cc' * 16)
rec('伺服器指紋與回傳資料一致（計算排行資訊前取指紋）', ra['hcore'] == rb['hcore'] and ra['S'] == rb['S'], [ra['hcore'], rb['hcore']])
W.kill()
print(f'{sum(R)}/{len(R)}')
