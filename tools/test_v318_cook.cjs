/* 3.1.8 料理精通＋美食評鑑。用法：node tools/test_v318_cook.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('k','swordsman','m','kj1',Date.parse('2026-12-04T04:00:00Z'));STORY=null;RUN=null;B=null;S.lv=30;S.gold=1e5;S.life=S.life||{};S.life.c=0;
KING37.forEach(id=>S.items[id]=200);openM('inn');ACT.inTab('kit');
for(let n=0;n<5;n++){ACT.kit37Sel(0);ACT.kit37Sel(0);ACT.kit37Sel(2);ACT.kit37Cook()}ok(kMast37(0)===1&&kit37().m[0]===5,'5 cooks → bronze mastery');
for(let n=0;n<25;n++){ACT.kit37Sel(0);ACT.kit37Sel(0);ACT.kit37Sel(2);ACT.kit37Cook()}ok(kMast37(0)===3,'30 cooks → gold');const c0=S.items.CK370;ACT.kit37Sel(0);ACT.kit37Sel(0);ACT.kit37Sel(2);ACT.kit37Cook();ok(S.items.CK370===c0+2,'gold mastery makes 2');
drawModal();let h=document.getElementById('modal').innerHTML;ok(h.includes('每週美食評鑑')&&h.includes('🥇'),'judge panel + mastery badge');
const T=kjTheme37();ok(T.L.length===3&&new Set(T.L).size===3,'3 distinct theme slots');
const O=kitCus37();const j=O.L.findIndex(o=>o.i===0);if(j>=0){const g0=S.gold;ACT.kit37Serve(String(j));ok(S.gold===g0+KPAY37[1]+Math.round(KPAY37[1]*.75),'signature dish bonus +75%')}else checks.push('skip serve');
S.life.c=1e5;for(let i=0;i<30;i++)S.items['CK37'+i]=3;KRCP37.forEach((_,i)=>{kit37().m[i]=30});const g1=S.gold;ACT.kjGo37();const C=kit37();ok(C.kj&&C.kj.rk===2&&S.gold>=g1+7500,'gold rank in contest 3.2.22 halved ('+C.kj.sc+' rk '+(C.kj&&C.kj.rk)+' dg '+(S.gold-g1)+')');const g2=S.gold;ACT.kjGo37();ok(S.gold===g2,'once a week');
{const T=kjTheme37(),off=KRCP37.map((_,i)=>i).filter(i=>T.L.every(rq=>!KJREQ37[rq].f(i)));ok(off.length===0||off.slice(0,3).concat(off,off).slice(0,3).reduce((s,i)=>s+kjScore37(i,false),0)<KJRK37[2][0],'off-theme dishes cannot reach gold')}
ok(ACH.find(a=>a.id==='ck_m10').c()&&ACH.find(a=>a.id==='ck_judge').c(),'achievements');ok(AUTH_TOWNECO.test('kjGo37'),'gate');
return {passed:checks.length}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
