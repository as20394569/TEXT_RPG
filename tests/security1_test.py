"""security1 針對性安全測試（不跑戰鬥平衡模擬、不需要網路）
1. 伺服器操作紀錄格式驗證（log_check）
2. 戰鬥時間預算（tb_now／tb_cost）：寬限只給一次、有上限
3. 可信代理 IP（H.ip）
4. 重播端（auth10.js authApply）：浮點步數、無時間計時器、未知類型一律算 bad
執行：python tests/security1_test.py   （第 4 項需要 node）
"""
import json, os, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
os.environ.setdefault('RANK_DB', os.path.join(tempfile.mkdtemp(), 'sec1.db'))
os.environ.setdefault('RANK_GAME_DIR', ROOT)
sys.path.insert(0, os.path.join(ROOT, 'tools'))
import rank_server as R  # noqa: E402

OK = []; BAD = []
def rec(name, cond, info=''):
    (OK if cond else BAD).append(name)
    print(('PASS ' if cond else 'FAIL ') + name + ('' if cond else '  ' + str(info)[:200]))

def rejects(log):
    try:
        R.log_check(log); return False
    except R.Err:
        return True

# ---- 1. 格式驗證 ----
good = [['a', 'tab', 'town', 0, 1700000000000], ['a', 'buyItem', 3, {'mkP': '10', 'supKeep': True}, 1700000000001],
        ['s', 1], ['s', 200000], ['t', 5, 1700000000500], ['w', 1700000009000], ['c', 1], ['c', 0], ['c', None], ['c', '名字'], ['b'],
        ['x', 'enh', '12', 0, 1700000000600]]
try:
    st, nx = R.log_check(good); rec('合法紀錄通過，步數與擲骰數正確', st == 200001 and nx == 1, (st, nx))
except R.Err as e:
    rec('合法紀錄通過，步數與擲骰數正確', False, e.msg)
for name, e in [('浮點步數', ['s', 200000.0]), ('字串步數', ['s', '200000']), ('十六進位字串步數', ['s', '0x30D40']),
                ('前置空白步數', ['s', ' 200000']), ('科學記號步數', ['s', 1e5]), ('負數步數', ['s', -5]), ('零步', ['s', 0]),
                ('超限步數', ['s', 200001]), ('布林步數', ['s', True]), ('步數多欄位', ['s', 1, 2]),
                ('計時器缺時間', ['t', 5]), ('計時器時間為 null', ['t', 5, None]), ('計時器時間為字串', ['t', 5, '1700000000000']),
                ('計時器序號為浮點', ['t', 5.0, 1700000000000]), ('計時器負序號', ['t', -1, 1700000000000]),
                ('看門狗缺時間', ['w']), ('動作名非法', ['a', 'x;alert(1)', None, 0, 1]), ('動作缺欄位', ['a', 'tab', 'town', 0]),
                ('動作值超長', ['a', 'tab', 'x' * 81, 0, 1]), ('輸入欄非法值', ['a', 'tab', None, {'mkP': 5}, 1]),
                ('輸入欄為 false', ['a', 'tab', None, False, 1]), ('時間為負', ['a', 'tab', None, 0, -1]),
                ('確認值為 2', ['c', 2]), ('確認值為布林', ['c', True]), ('未知類型', ['z', 1]), ('非陣列', {'s': 1}), ('空陣列', [])]:
    rec('拒絕：' + name, rejects([e]))

# ---- 2. 戰鬥時間預算 ----
row = {'tbT': None, 'tbud': None, 'srvT': 1_000_000}
b0 = R.tb_now(row, 1_000_000); rec('首次同步只有一次寬限 30 秒', b0 == R.TB_GRACE, b0)
cost = R.tb_cost(1800)                  # 30 秒（3 倍速）
row2 = {'tbT': 1_000_000, 'tbud': int(b0 - cost), 'srvT': 1_000_000}
b1 = R.tb_now(row2, 1_001_000)          # 1 秒後再同步
rec('寬限用完後，1 秒後只剩約 1 秒預算（不再重給 30 秒）', b1 <= 1000 + 1, b1)
rec('1 秒後再送 30 秒戰鬥會被拒絕', R.tb_cost(1800) > b1, (R.tb_cost(1800), b1))
b2 = R.tb_now({'tbT': 0, 'tbud': 0, 'srvT': 0}, 10 ** 12)
rec('預算有上限（離線囤積最多 12 小時）', b2 == R.TB_CAP, b2)

# ---- 3. 可信代理 IP ----
class FakeH:
    def __init__(self, peer, hdr):
        self.client_address = (peer, 1); self.headers = {'CF-Connecting-IP': hdr} if hdr is not None else {}
ip = R.H.ip
rec('本機代理＋合法標頭：採用標頭', ip(FakeH('127.0.0.1', '203.0.113.9')) == '203.0.113.9')
rec('非本機連線：忽略偽造標頭', ip(FakeH('198.51.100.7', '1.2.3.4')) == '198.51.100.7')
rec('本機代理＋非法標頭：改用連線位址', ip(FakeH('127.0.0.1', 'evil-random-key')) == '127.0.0.1')
rec('監聽位址固定為 127.0.0.1', R.LISTEN == '127.0.0.1')

# ---- 4. 重播端（node） ----
JS = r"""
const fs=require('fs');const src=fs.readFileSync(process.argv[1],'utf8');
const m=src.match(/function authApply\(log,o\)\{[\s\S]*?return res\}/);if(!m){console.log(JSON.stringify({err:'no authApply'}));process.exit(0)}
let RUN=null,B=null,STORY=null,steps=0;const ACT={},AUTH={replay:false,T:{},worker:false};
const AUTH_BLOCK=new Set(),AUTH_NOLOG=/^$/,AUTH_NOLOG2=/^$/,AUTH_SROLL=new Set(),AUTH_FREE=new Set();
function rtStep(){steps++}function authLogic(f,s,a){return f.apply(s,a)}function authSetInputs(){}function authSeed(){return {s:[0,0,0,0]}}
const AUTH_TOWNECO=/^$/;function authGateOk(){return true}function wdAct(){}
eval(m[0]);
const out={};
B={rt:{done:false}};
for(const [k,e] of [['float',['s',200000.0]],['str',['s','200000']],['hex',['s','0x30D40']],['neg',['s',-3]],['ok',['s',3]]]){steps=0;const r=authApply([e],{});out[k]={s:steps,bad:r.bad}}
AUTH.T={7:{fn(){out.fired=1},a:[],ms:600000,rt:1000}};
const r2=authApply([['t',7]],{clampT:t=>t});out.tnotime={bad:r2.bad,fired:!!out.fired};
const r3=authApply([['zz',1]],{});out.unknown=r3.bad;
console.log(JSON.stringify(out));
"""
try:
    p = subprocess.run(['node', '-e', JS, os.path.join(ROOT, 'auth10.js')], capture_output=True, text=True, timeout=30)
    o = json.loads(p.stdout.strip().splitlines()[-1])
    rec('重播：浮點步數不執行（200000.0 已是整數值，JSON 送出時為 200000）', o['float']['s'] in (0, 200000), o)
    rec('重播：字串步數不執行', o['str']['s'] == 0 and o['str']['bad'] == 1, o)
    rec('重播：十六進位字串步數不執行', o['hex']['s'] == 0 and o['hex']['bad'] == 1, o)
    rec('重播：負數步數算 bad', o['neg']['s'] == 0 and o['neg']['bad'] == 1, o)
    rec('重播：合法步數照常執行', o['ok']['s'] == 3 and o['ok']['bad'] == 0, o)
    rec('重播：計時器缺時間不觸發、算 bad', o['tnotime']['bad'] == 1 and not o['tnotime']['fired'], o)
    rec('重播：未知類型算 bad', o['unknown'] == 1, o)
except Exception as e:
    rec('重播端測試可執行', False, repr(e)[:200])

# ---- 5. 客戶端閘門（靜態檢查） ----
A = open(os.path.join(ROOT, 'auth10.js'), encoding='utf-8').read()
rec('ordDo8、gboxTake 在待結算閘門內', 'AUTH_GEARACT=/^(ordDo8|gboxTake|' in A)
rec('待結算旗標 dropPend 進入閘門條件', 'AUTH.dropUsed||AUTH.dropPend||AUTH.q.some(b=>b.drop)' in A)
rec('重新整理還原的計時器帶時間', "authRec(['t',+id,authNow()])" in A and "authRec(['t',+id])" not in A)

print('\n通過 %d／失敗 %d' % (len(OK), len(BAD)))
sys.exit(1 if BAD else 0)
