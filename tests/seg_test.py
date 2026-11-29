import json, os, shutil, subprocess, sys, tempfile, time, base64, urllib.request
ROOT='/home/claude/text_rpg';tmp=tempfile.mkdtemp();shutil.copy(ROOT+'/tools/rank_server.py',tmp)
open(tmp+'/flags.json','w').write('{"auth": true, "daily": true}')
API='http://127.0.0.1:8791'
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
P=subprocess.Popen([sys.executable,tmp+'/rank_server.py'],env=dict(os.environ,RANK_PORT='8791',RANK_GAME_DIR=ROOT,RANK_WORKERS='1'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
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
    A={'name':'tkuser','token':tok}
    s,j=post('/api/char/seg',dict(A,n=0,log=[['x','camp','go',0,0]],bid='s0'));ok('沒有票券不能分段',s==409 and j.get('error')=='no run',j.get('error'))
    s,tk=post('/api/char/ticket',dict(A,base=st['ver']))
    s,j=post('/api/char/seg',dict(A,n=3,log=[['x','camp','go',0,0]],bid='s1'));ok('段號錯誤拒絕',s==409 and j.get('error')=='seg order',j.get('error'))
    s,j=post('/api/char/seg',dict(A,n=0,log=[['a','tab','town',0,0],['x','camp','go',0,0]],bid='s2'));ok('開局前不能分段',s==409 and j.get('error')=='illegal',j.get('error'))
    s,j=post('/api/char/seg',dict(A,n=0,log=[['a','tab','town',0,0],['a','camp','go',0,0]],bid='s3'));ok('最後一筆必須是伺服器擲骰',s==400,j.get('error'))
    st2=post('/api/char/state',A)[1];ok('進行中探索資料由伺服器提供',st2.get('run',{}).get('ep')==tk['ep'] and st2['run']['log']==[],str(st2.get('run'))[:80])
    import sqlite3
    s1,j1=post('/api/daily/claim',dict(A,base=st2['ver'],rid='r1'));s2,j2=post('/api/daily/claim',dict(A,base=st2['ver'],rid='r1'))
    ok('經濟操作冪等重送',s1==s2 and (s1!=200 or j2.get('replay')),'%s %s'%(s1,s2))
    s3,j3=post('/api/daily/claim',dict(A,base=st2['ver']+5,rid='r1'));ok('同 rid 不同內容拒絕',s1!=200 or (s3==409 and j3.get('error')=='rid reused'),'%s %s'%(s3,j3.get('error')))
    rows=sqlite3.connect(tmp+'/game.db').execute('SELECT api,bh FROM idem WHERE rid=?',('r1',)).fetchall()
    ok('idem 具名欄位寫入 api/bh',s1!=200 or (len(rows)==1 and rows[0][0]=='econ/daily/claim' and rows[0][1]),str(rows)+' daily=%s %s'%(s1,j1.get('error')))
    print('%d/%d'%(sum(R),len(R)))
finally:
    P.terminate();shutil.rmtree(tmp,ignore_errors=True)
