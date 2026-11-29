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
    R=[]
    def ok(n,c,i=''):R.append(c);print('PASS' if c else 'FAIL',n,i)
    g0=st['gold']
    s,tk=post('/api/char/ticket',{'name':'tkuser','token':tok,'base':st['ver']});ok('發票',s==200,tk.get('ep'))
    st1=post('/api/char/state',{'name':'tkuser','token':tok,'fresh':1})[1];ok('重新整理不扣金',st1['gold']==g0 and st1['ver']==st['ver'])
    s,tk2=post('/api/char/ticket',{'name':'tkuser','token':tok,'base':st['ver']});ok('重領同一張',s==200 and tk2['seed']==tk['seed'] and tk2.get('resume'))
    s,j=post('/api/char/sync',{'name':'tkuser','token':tok,'base':st['ver'],'ep':tk['ep'],'log':[['a','tab','town',0,0]],'h':'x','gv':st['gv'],'bid':'q1'});ok('票券種子不能先做別的事',s==409 and j.get('error')=='illegal')
    s,j=post('/api/char/sync',{'name':'tkuser','token':tok,'base':st['ver'],'ep':st['ep'],'log':[['a','startRun','0',0,0]],'h':'x','gv':st['gv'],'bid':'q2'});ok('開局沒用票券種子',s==409 and j.get('error')=='illegal')
    st2=post('/api/char/state',{'name':'tkuser','token':tok})[1];ok('全程不扣金',st2['gold']==g0)
    print('%d/%d'%(sum(R),len(R)))
finally:
    P.terminate();shutil.rmtree(tmp,ignore_errors=True)
