/* 3.0.7 農場經營。用法：node tools/test_v307_farm.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('h','swordsman','m','frm1',Date.parse('2026-12-04T04:00:00Z'));STORY=null;RUN=null;B=null;S.lv=30;S.gold=1e6;
let T=Date.parse('2026-12-06T04:00:00Z');Date.now=()=>T;authEconomyNow=()=>T;openM('farm37');ACT.frTab37('field');drawModal();
const F=farm37();ok(soil37(0)===70,'default fertility 70 (old yield unchanged)');
F.sel=0;drawModal();ACT.farmPlant37(0);ok(F.p[0]&&F.p[0].c===0,'plant 野菜');T+=3600e3;drawModal();const n0=S.items.ING01||0;Math.random=()=>0;ACT.farmHarv37(0);const got=(S.items.ING01||0)-n0;
ok(got>=3&&soil37(0)===62,'harvest at fertility 70 gives at least the old amount, fertility -8 ('+got+')');
S.items.ING03=10;ACT.farmComp37(0);ok(soil37(0)===100,'compost from 5 crops: fertility +40 (capped 100)');
F.sel=0;drawModal();ACT.farmPlant37(0);T+=3600e3;drawModal();Math.random=()=>0.99;F.p[0].w=1;const n1=S.items.ING01||0;ACT.farmHarv37(0);ok((S.items.ING01||0)-n1>=3+1+1+2,'fertility 100 + top quality gives more (+1 soil, +2 極品)');ok((F.qc||[])[3]>=1,'quality record');
/* 雜交 */
F.sel=0;drawModal();ACT.farmPlant37(0);F.sel=1;drawModal();ACT.farmPlant37(1);T+=3*3600e3;drawModal();Math.random=()=>0.01;const h0=S.items.HS370||0;ACT.farmHarv37(0);ok((S.items.HS370||0)>h0,'adjacent mature 野菜＋香草 can give 翠玉菜 seeds');
const hi=CROP37.findIndex(c=>c.hy===0);F.sel=hi;drawModal();const s0=S.items.HS370;ACT.farmPlant37(2);ok(F.p[2]&&(S.items.HS370||0)===s0-1,'plant a hybrid (uses a seed)');T+=4*3600e3;drawModal();ACT.farmHarv37(2);ok((S.items.HC370||0)>=3&&F.hy[0],'harvest hybrid, recorded in the dex');
/* 加工坊 */
ACT.frTab37('ws');S.items.ING01=20;S.items.ING03=20;drawModal();ACT.fwsStart37(0);ok(F.ws[0]&&F.ws[0].r===0,'workshop: start 野菜沙拉');ACT.fwsTake37(0);ok(F.ws[0],'cannot take before done');T+=3600e3;drawModal();ACT.fwsTake37(0);ok((S.items.FP370||0)===1&&!F.ws[0],'take 野菜沙拉');
/* 訂單 */
ACT.frTab37('ord');drawModal();const O=ford37();ok(O.L.length===3&&JSON.stringify(ford37())===JSON.stringify(O),'3 deterministic daily orders');
for(const k in O.L[0].it)S.items[k]=(S.items[k]||0)+O.L[0].it[k];drawModal();const g0=S.gold;ACT.fordDo37(0);ok(S.gold===g0+O.L[0].g&&S.items.FTK37===O.L[0].t,'deliver order: gold + farm badges');ACT.fordDo37(0);ok(F.od===1,'order only once a day');
S.items.FTK37=5;drawModal();ACT.ftkBuy37('cmp');ok(S.items.CMP37===2,'badges → compost');
for(const t of ['field','ws','ord','dex']){ACT.frTab37(t);drawModal();ok(document.getElementById('modal').innerHTML.includes('農田')||document.getElementById('modal').innerHTML.includes('farm'),'tab '+t+' renders')}
ACT.frTab37('field');drawModal();ok(document.getElementById('modal').innerHTML.includes('肥力'),'field shows the plot grid with fertility');
ok(AUTH_TOWNECO.test('fordDo37')&&AUTH_TOWNECO.test('fwsStart37'),'server gate covers farm actions');
return {passed:checks.length,checks}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
