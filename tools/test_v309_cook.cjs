/* 3.0.9 創意廚房。用法：node tools/test_v309_cook.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('k','swordsman','m','kit1',Date.parse('2026-12-04T04:00:00Z'));STORY=null;RUN=null;B=null;S.lv=30;S.gold=1e5;
ok(new Set(KRCP37.map(r=>kitKey37(r[2]))).size===30,'30 recipes, all combos unique');ok(KRCP37.every(r=>r[2].every(k=>k<KING37.length)),'recipe ingredients valid');
KING37.forEach(id=>S.items[id]=20);openM('inn');ACT.inTab('kit');drawModal();let h=document.getElementById('modal').innerHTML;NPCTABS.inn=[['旅店',[['rest','休息'],['cook','料理'],['intel','旅人情報']]]];drawModal();h=document.getElementById('modal').innerHTML;ok(h.includes('創意廚房'),'kitchen tab survives tab reset');ok(h.includes('開火')&&h.includes('🥬')&&h.includes('料理圖鑑'),'kitchen renders pot, shelf, book');
ACT.kit37Sel(0);ACT.kit37Sel(0);ACT.kit37Sel(2);ACT.kit37Sel(3);ok(KSEL37.length===3,'3 slots max');const n0=S.items.ING01;ACT.kit37Cook();ok(S.items.CK370===1&&S.items.ING01===n0-2&&kit37().b[0],'田園沙拉 discovered');
ACT.kit37Sel(3);ACT.kit37Sel(3);ACT.kit37Sel(3);ACT.kit37Cook();ok(S.items.CKX37===1,'wrong combo makes dark dish');
S.life=S.life||{};S.life.c=0;ACT.kit37Sel(6);ACT.kit37Sel(7);ACT.kit37Sel(10);ACT.kit37Cook();ok(!kit37().b[24]&&S.items.CKX37===2,'tier 5 needs chef level');
S.life.c=1e5;ok(lifeLv6('c')>=25,'chef level up');ACT.kit37Sel(6);ACT.kit37Sel(7);ACT.kit37Sel(10);ACT.kit37Cook();ok(kit37().b[24]&&S.items.CK3724===2,'tier 5 dish at high level (x2)');
ok(kitHint37(25)>=1&&kitHint37(24)===3,'hints from chef level');
const O=kitCus37();ok(O.L.length===3,'3 customers');const o=O.L[0];S.items['CK37'+o.i]=1;const g0=S.gold;ACT.kit37Serve(0);ok(S.gold===g0+KPAY37[KRCP37[o.i][3]]&&kit37().cs===1,'serve customer pays by tier');ACT.kit37Serve(0);ok(kit37().cs===1,'same customer once');
for(let i=0;i<5;i++)kit37().b[i]=1;const g1=S.gold;ACT.kit37Rw(0);ok(S.gold===g1+3000,'book reward at 5');
drawModal();ok(document.getElementById('modal').innerHTML.includes('今天的客人'),'re-render');ok(AUTH_TOWNECO.test('kit37Cook'),'server gate');
ok(KRCP37.every((r,i)=>{if(r[3]>3)return true;const cost=r[2].reduce((t,k)=>t+(shopOffer8(KING37[k])||99),0);return ITEMS['CK37'+i].sell*2<cost}),'no buy-cook-sell loop for shop ingredients');
return {passed:checks.length}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
