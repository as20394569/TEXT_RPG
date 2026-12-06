/* 3.2.8 火候挑戰。用法：node tools/test_v328_cook.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('k','swordsman','m','kh1',Date.parse('2026-12-04T04:00:00Z'));AUTH.on=false;STORY=null;RUN=null;B=null;S.lv=30;S.gold=1e5;KING37.forEach(id=>S.items[id]=50);openM('inn');ACT.inTab('kit');
const cook=()=>{ACT.kit37Sel(0);ACT.kit37Sel(0);ACT.kit37Sel(2);ACT.kit37Cook()};cook();const C=kit37();ok(C.ck&&C.ck.s===0,'valid dish starts the heat challenge');
ok(NPCBODY.inn.kit().includes('火候挑戰')&&NPCBODY.inn.kit().includes('kitHeat37'),'panel shows');
const id='CK37'+C.ck.i,n0=S.items[id];for(let s=0;s<3;s++)ACT.kitHeat37(KEV37[C.ck.e].a);ok(!C.ck&&C.lk.ok===3&&S.items[id]===n0+1,'perfect heat gives +1 dish');
cook();const n1=S.items[id];for(let s=0;s<3;s++){const a=KEV37[C.ck.e].a;ACT.kitHeat37(a==='up'?'down':'up')}ok(!C.ck&&S.items[id]===n1,'wrong answers cost nothing');
cook();ok(C.ck,'again');cook();ok(C.ck&&C.ck.s===0,'cooking again auto-finishes the previous challenge');ACT.kitSkip37();ok(!C.ck,'skip');
ok(AUTH_TOWNECO.test('kitHeat37')&&AUTH_TOWNECO.test('kitSkip37'),'gate');
return checks})()`);console.log(JSON.stringify({passed:r.length,checks:r}));process.exit(0)})().catch(e=>{console.error(e.message);process.exit(1)});
