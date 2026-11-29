import json, os, shutil, subprocess, sys, tempfile, time, base64, urllib.request
ROOT='/home/claude/text_rpg';tmp=tempfile.mkdtemp();shutil.copy(ROOT+'/tools/rank_server.py',tmp)
open(tmp+'/flags.json','w').write('{"auth": true}')
API='http://127.0.0.1:8790'
def h36(j):
    h = 0; b = j.encode('utf-16-le')
    for i in range(0, len(b), 2): h = (h * 31 + (b[i] | (b[i + 1] << 8))) & 0xffffffff
    o = ''
    while True:
        h, r = divmod(h, 36); o = '0123456789abcdefghijklmnopqrstuvwxyz'[r] + o
        if not h: return o
def code(o, bad_sum=False):
    j = json.dumps(o, ensure_ascii=False, separators=(',', ':'))
    return 'AO1.' + base64.b64encode(j.encode()).decode() + '.' + ('zz' if bad_sum else h36(j))
def post(p,b):
    r=urllib.request.Request(API+p,data=json.dumps(b).encode(),headers={'Content-Type':'application/json'})
    try:
        with urllib.request.urlopen(r,timeout=60) as x: return x.status,json.loads(x.read())
    except urllib.error.HTTPError as e: return e.code,json.loads(e.read() or b'{}')
P=subprocess.Popen([sys.executable,tmp+'/rank_server.py'],env=dict(os.environ,RANK_PORT='8790',RANK_GAME_DIR=ROOT,RANK_WORKERS='1'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
for _ in range(60):
    time.sleep(.5)
    try:
        if json.loads(urllib.request.urlopen(API+'/api/config',timeout=3).read()).get('sim'):break
    except Exception:pass
try:
    tok=post('/api/acc/register',{'name':'tkuser','pw':'secret1','data':code({'name':'tkuser','lv':1})})[1].get('token')
    if not tok: print('reg failed');raise SystemExit
    post('/api/char/create',{'name':'tkuser','token':tok,'cname':'票','cls':'swordsman','sex':'m'})
    st=post('/api/char/state',{'name':'tkuser','token':tok})[1]
    s,tk=post('/api/char/ticket',{'name':'tkuser','token':tok,'base':st['ver']});print('ticket',s,tk.get('ep'))
    # 不開局，直接用票的種子送一般批次 → 放棄
    s,j=post('/api/char/sync',{'name':'tkuser','token':tok,'base':st['ver'],'ep':tk['ep'],'log':[['a','tab','town',0,0]],'h':'x','gv':st['gv'],'bid':'q1'})
    st2=post('/api/char/state',{'name':'tkuser','token':tok})[1]
    print('no-run with ticket ->',s,j.get('error'),'gold',json.loads(st['S'])['gold'],'->',st2['gold'],'ver',st['ver'],'->',st2['ver'])
    # 再拿票 → 用一般種子開局 → 拒絕
    s,tk2=post('/api/char/ticket',{'name':'tkuser','token':tok,'base':st2['ver']})
    s3,j3=post('/api/char/sync',{'name':'tkuser','token':tok,'base':st2['ver'],'ep':st2['ep'],'log':[['a','tab','adv',0,0],['a','startRun','0',0,0]],'h':'x','gv':st2['gv'],'bid':'q2'})
    print('run without ticket seed ->',s3,j3.get('error'))
    st3=post('/api/char/state',{'name':'tkuser','token':tok,'fresh':1})[1];print('fresh with open ticket -> ver',st3['ver'],'gold',st3['gold'])
finally:
    P.terminate();shutil.rmtree(tmp,ignore_errors=True)
