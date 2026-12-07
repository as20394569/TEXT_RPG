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
S.cleared=[1,1,1,1];const n0=need(59);S.cleared[5]=1;const n1=need(59);ok(Math.abs(n1/n0-1.5/2.3)<.01,'region wall eases to ×1.5 after its main boss is beaten');ok(NEWS[0].v==='3.2.12'&&NEWS.some(n=>n.v==='3.0.4')&&NEWS.some(n=>n.v==='3.0.3'),'news: latest on top, 3.0.4 and 3.0.3 kept');
S.lv=40;S.cleared=[1,1,1,1,1];S.rep36={knight:0};S.tok37={knight:0};const q=V6.QUEST.find(x=>x.id==='Q3002');q6Rw(q,true);ok(repOf36('knight')===20&&tokOf37('knight')===5,'low-region quest at Lv40: reputation full, tokens 1/4 ('+tokOf37('knight')+')');
S.lv=8;q6Rw(q,true);ok(tokOf37('knight')===25,'on-level quest: full tokens');
S.lv=40;B=null;RUN=null;TAB='adv';startRun(0);STORY=null;const e=mapSlots6(0,2).find(x=>x.k==='E');ACT.mapLoc6('2');if(ACT.fieldOk)ACT.fieldOk('0|2|'+e.s+'|971');ACT.mapFight6('0|2|'+e.s);const k0=gwSt37().k,m0=S.items.MS37||0;B.mist37=1;B.hp=0;try{win()}catch(x){};ok(gwSt37().k===k0&&(S.items.MS37||0)===m0,'Lv40 vs low elite: no contribution points or mist shards');B=null;RUN=null;
S.lv=14;TAB='adv';startRun(0);STORY=null;startBattle('zwwba','boss',0);B.wb36=1;const gw0=S.gold,ms0=S.items.MS37||0;B.hp=0;try{win()}catch(x){};ok((S.items.MS37||0)===ms0+3&&S.gold>=gw0+500,'world boss kill gives participation reward');B=null;RUN=null;
S.lv=40;TAB='adv';startRun(0);STORY=null;startBattle('zwwba','boss',0);B.wb36=1;const ms1=S.items.MS37||0;B.hp=0;try{win()}catch(x){};ok((S.items.MS37||0)===ms1,'no participation reward 15+ levels above');B=null;RUN=null;
return {passed:checks.length,checks}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
