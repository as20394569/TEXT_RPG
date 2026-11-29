import json,subprocess,sys
ROOT='/home/claude/text_rpg';f=sys.argv[1]
d=json.load(open(f));j=d['job'];c=d['client']
print('client h',c['h'],'srv h',d['res']['h'],'hc',c['hc'],'srv hc',d['res']['hcore'],'res',d['res']['res'])
W=subprocess.Popen(['node',ROOT+'/tools/sim_worker.js',ROOT],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True);W.stdout.readline()
jj=dict(j,id=1,op='job',trace=1,rtrAll=1);W.stdin.write(json.dumps(jj)+'\n');W.stdin.flush();r=json.loads(W.stdout.readline())
st=r['res']['trace'];ct=c['dbgT'] or [];L=j['log']
print('entries',len(L),'srv trace',len(st),'client trace',len(ct),'replay hcore same as recorded',r['hcore']==d['res']['hcore'])
k=next((i for i in range(min(len(st),len(ct))) if st[i]!=ct[i]),None)
print('first diff index',k)
if k is not None:
    for i in range(max(0,k-3),min(len(L),k+2)): print(i,L[i],'\n   C',ct[i],'\n   S',st[i])
    ra=r['res']['rtrAll'];print('server RNG calls during entry',k-1,':',ra[k-1][:12] if k-1<len(ra) else None)
W.kill()
W=subprocess.Popen(['node',ROOT+'/tools/sim_worker.js',ROOT],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True);W.stdout.readline()
W.stdin.write(json.dumps(dict(j,id=2,op='job'))+'\n');W.stdin.flush();r=json.loads(W.stdout.readline())
O=json.loads(r['S']);C=json.loads(c['S'])
print('offline vs client diff keys:',[k for k in set(O)|set(C) if json.dumps(O.get(k),sort_keys=True)!=json.dumps(C.get(k),sort_keys=True)])
for k in set(O)|set(C):
    if json.dumps(O.get(k),sort_keys=True)!=json.dumps(C.get(k),sort_keys=True) and k not in ('gear','uid','dex','pity','gbox'):
        print(k,'\n O',str(O.get(k))[:300],'\n C',str(C.get(k))[:300])
W.kill()
print('offline hcore',r['hcore'],'client hc',c['hc'],'server hcore',d['res']['hcore'])
