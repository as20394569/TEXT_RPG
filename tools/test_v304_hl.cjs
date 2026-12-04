/* 3.0.4 後期密度：每日／每週金幣隨等級、星輝花。用法：node tools/test_v304_hl.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('h','swordsman','m','hl1',Date.parse('2026-12-04T04:00:00Z'));STORY=null;S.ach=S.ach||{};for(const a of ACH)S.ach[a.id]=1;
const D=DAILY.find(d=>d.k==='kill');S.lv=5;ok(D.rw.gold===800,'Lv5 daily gold unchanged (800)');S.lv=95;ok(D.rw.gold===2600,'Lv95 daily gold ×3.25 ('+D.rw.gold+')');
ok(rwText(D.rw).includes('2600 G'),'reward text shows scaled gold');
S.daily=S.daily||{};S.daily.kill=99;S.daily.got=S.daily.got||{};S.daily.got.kill=false;const g0=S.gold;ACT.dailyGet('kill');ok(S.gold===g0+2600,'claim pays scaled gold');
const i=CROP37.findIndex(c=>c.n==='星輝花');ok(i>=0,'new crop 星輝花');
S.npc=S.npc||{};S.life6=S.life6||{};try{for(let k=0;k<2000;k++)lifeGain6('h',5)}catch(e){}S.gold=1e6;S.cleared=[1,1,1,1];ACT.farmSel37(String(i));ACT.farmPlant37('0');ok(!farm37().p[0],'locked before clearing region 5');
S.cleared=[1,1,1,1,1];ACT.farmPlant37('0');const p=farm37().p[0];ok(p&&p.out===matId(5,5),'after region 5: plant 星輝花 → enhancement stones of the region');
S.cleared=[1,1,1,1];const n0=need(59);S.cleared[5]=1;const n1=need(59);ok(Math.abs(n1/n0-1.5/2.3)<.01,'region wall eases to ×1.5 after its main boss is beaten');ok(NEWS[0].v==='3.0.4'&&NEWS[1].v==='3.0.3','news: 3.0.4 entry on top, 3.0.3 kept');
return {passed:checks.length,checks}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
