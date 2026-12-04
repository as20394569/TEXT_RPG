"""測試用假 play_worker（與 tools/play_worker.js 相同的 JSON 行協定，結果可重現）。
open 以 S0＋log 重播；step 以 ['k'] 重設亂數，acts：RUNSTART 開始探索、goHome 回城（end=quiet）、
needConfirm 需要確認（cq 不足→end=confirm 並回復）；want=0→end=input；其餘推進 ['s',n]，每步金幣 +(rng%3+1)。
環境變數 FAKE_BAD_OPEN＝檔案路徑：存在時 open 回傳錯誤的 h（模擬重建不一致）。"""
import sys, json, os, copy, hashlib

RUNSTART = {'startRun', 'startDg', 'startTower', 'trial', 'nstStart'}
G = {}

def h_of():
    return hashlib.sha256((json.dumps(G['S'], sort_keys=True) + str(G['rng']) + str(G['inrun']) + str(G['home'])).encode()).hexdigest()[:12]

def apply(e):
    k = e[0]
    if k == 'k':
        G['rng'] = [int(e[1][:8], 16), int(e[2][:8], 16)]
    elif k == 'a':
        if e[1] in RUNSTART:
            G['inrun'] = 1
        elif e[1] == 'goHome':
            G['home'] = 1
        G['lastT'] = e[4]
    elif k == 's':
        for _ in range(e[1]):
            G['S']['gold'] = int(G['S'].get('gold') or 0) + G['rng'][0] % 3 + 1
            G['rng'][0] = (G['rng'][0] * 1103515245 + 12345) & 0xffffffff

def op_open(j):
    G.update(S=json.loads(j['S']), rng=list(j.get('rng') or [1, 2]), tseq=j.get('tseq') or 0, lastT=j.get('lastT') or 0, inrun=0, home=0, log=[])
    for e in j.get('log') or []:
        apply(e); G['log'].append(e)
    bad = os.environ.get('FAKE_BAD_OPEN')
    h = 'bad' if bad and os.path.exists(bad) else h_of()
    return {'ok': True, 'h': h, 'hcore': h, 'quiet': not G['inrun'], 'vt': 0, 'inRun': bool(G['inrun']), 'rulesVersion': j.get('rulesVersion') or '24.6'}   # v24.5 起伺服器要求回報實際使用的規則版本

def op_step(j):
    snap = copy.deepcopy(G)
    log, tm = [], []
    res = {'a': 0, 's': 0, 't': 0, 'bad': 0, 'gate': 0, 'err': 0}
    def rec(e):
        apply(e); log.append(e); tm.append(0)
    rec(['k', j['seed'], j['dseed']])
    now = j.get('now') or 0
    for a in j.get('acts') or []:
        name, v, inp, cq = a[0], a[1], a[2], (a[3] if len(a) > 3 else [])
        if name == 'needConfirm' and not cq:
            G.clear(); G.update(snap)
            return {'ok': True, 'end': 'confirm', 'ask': '確定嗎？', 'res': res}
        if (name in RUNSTART and G['inrun']) or name == 'illegal':
            res['gate'] += 1; continue
        rec(['a', name, v, inp, now]); res['a'] += 1
    vt = 0
    if G['home']:
        end = 'quiet'
    elif not j.get('want'):
        end = 'input'
    else:
        n = int(j['want']) // 50
        if n:
            rec(['s', n]); res['s'] += n; vt = n * 50
        end = 'more'
    G['log'] += log
    h = h_of()
    out = {'ok': True, 'log': log, 'tm': tm, 'vt': vt, 'end': end, 'h': h, 'hcore': h, 'res': res,
           'view': {'run': bool(G['inrun']) and not G['home'], 'battle': False}}
    if end == 'quiet':
        out['state'] = {'S': json.dumps(G['S'], ensure_ascii=False, separators=(',', ':')), 'ui': {}, 'rng': G['rng'],
                        'tseq': G['tseq'], 'lastT': now + vt, 'info': None}
    return out

print(json.dumps({'id': 0, 'ready': True, 'ver': 'fake1'}), flush=True)
for line in sys.stdin:
    try:
        j = json.loads(line)
        op = j.get('op')
        if op == 'open':
            r = op_open(j)
        elif op == 'step':
            r = op_step(j)
        elif op == 'ping':
            r = {'ok': True}
        elif op == 'close':
            break
        else:
            r = {'ok': False, 'err': 'op'}
    except Exception as e:
        r = {'ok': False, 'err': str(e)[:200]}
    r['id'] = j.get('id') if isinstance(j, dict) else None
    print(json.dumps(r, ensure_ascii=False), flush=True)
