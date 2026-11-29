import json, os, shutil, subprocess, sys, tempfile, time, base64, urllib.request
ROOT='/home/claude/text_rpg';tmp=tempfile.mkdtemp();shutil.copy(ROOT+'/tools/rank_server.py',tmp)
open(tmp+'/flags.json','w').write('{"auth": true, "daily": true}')
API='http://127.0.0.1:8792'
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
P=subprocess.Popen([sys.executable,tmp+'/rank_server.py'],env=dict(os.environ,RANK_PORT='8792',RANK_GAME_DIR=ROOT,RANK_WORKERS='1'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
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
    def ok(n,c,i=''):c=bool(c);R.append(c);print('PASS' if c else 'FAIL',n,i)
    A=lambda sid,**k:dict({'name':'tkuser','token':tok,'sid':sid},**k)
    sa=post('/api/char/state',A('tabA'))[1];ok('A 分頁取得操作權',not sa.get('sbusy'))
    c1,j1=post('/api/char/sync',A('tabA',base=sa['ver'],ep=sa['ep'],log=[['a','tab','bag',0,0]],h='x',gv=sa['gv'],bid='a1'));ok('A 正常提交',c1==200,c1)
    sb=post('/api/char/state',A('tabB'))[1];ok('B 分頁看到角色使用中',sb.get('sbusy') is True)
    c2,j2=post('/api/char/sync',A('tabB',base=sb['ver'],ep=sb['ep'],log=[['a','tab','town',0,0]],h='x',gv=sb['gv'],bid='b1'));ok('B 未接管不能提交',c2==409 and j2.get('error')=='session',j2.get('error'))
    c2b,_=post('/api/char/ticket',A('tabB',base=sb['ver']));ok('B 未接管不能領票券',c2b==409)
    sb=post('/api/char/state',A('tabB',claim=1))[1];ok('B 確認後接管',not sb.get('sbusy'))
    g0=sb['gold']
    c3,j3=post('/api/char/sync',A('tabA',base=sb['ver'],ep=sb['ep'],log=[['a','tab','town',0,0]],h='x',gv=sb['gv'],bid='a2'));ok('A 被接管後提交被拒（不套用）',c3==409 and j3.get('error')=='session',j3.get('error'))
    c4,j4=post('/api/char/sync',A('tabA',base=sa['ver'],ep=sa['ep'],log=[['a','tab','bag',0,0]],h='x',gv=sa['gv'],bid='a1'));ok('A 舊批次重送仍回已提交結果（冪等）',c4==200 and j4.get('dup'),c4)
    c5,j5=post('/api/char/sync',A('tabB',base=sb['ver']-1,ep=sb['ep'],log=[['a','tab','bag',0,0]],h='x',gv=sb['gv'],bid='b2'));ok('版本衝突防護保留',c5==409 and j5.get('error')=='stale',j5.get('error'))
    c6,j6=post('/api/char/sync',A('tabB',base=sb['ver'],ep=sb['ep'],log=[['a','tab','bag',0,0]],h='x',gv=sb['gv'],bid='b3'));ok('B 接管後可提交',c6==200,c6)
    st2=post('/api/char/state',A('tabB'))[1]
    tk=post('/api/char/ticket',A('tabB',base=st2['ver']))[1];st3=post('/api/char/state',A('tabB',fresh=1))[1];tk2=post('/api/char/ticket',A('tabB',base=st2['ver']))[1]
    ok('票券恢復：重新整理後同一張、不扣金',tk2.get('seed')==tk.get('seed') and tk2.get('resume') and st3['gold']==st2['gold'])
    d1=post('/api/daily/claim',A('tabB',base=st3['ver'],rid='r1'));d2=post('/api/daily/claim',A('tabB',base=st3['ver'],rid='r1'));d3=post('/api/daily/claim',A('tabB',base=st3['ver']+9,rid='r1'))
    ok('run_econ 冪等：重送回原結果、不同內容拒絕',d1[0]==200 and d2[0]==200 and d2[1].get('replay') and d3[0]==409 and d3[1].get('error')=='rid reused',[d1[0],d2[0],d3[0]])
    st4=post('/api/char/state',A('tabB'))[1];ok('每日只入帳一次',st4['gold']-st3['gold']==d1[1].get('reward'),[st3['gold'],st4['gold'],d1[1].get('reward')])
    print('%d/%d'%(sum(R),len(R)))
finally:
    P.terminate();shutil.rmtree(tmp,ignore_errors=True)
