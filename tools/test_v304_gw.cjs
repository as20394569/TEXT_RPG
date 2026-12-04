/* 3.0.4 每週貢獻：打怪／生活累積、領取、週次重算、稱號。用法：node tools/test_v304_gw.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('g','swordsman','m','gw1',Date.parse('2026-12-04T04:00:00Z'));STORY=null;S.lv=8;S.ach=S.ach||{};for(const a of ACH)if(/^(lf_|ev_|gr_|vw_|rp_)/.test(a.id))S.ach[a.id]=1;
gwSt37();ok(gwPts37()===0,'week starts at 0');
TAB='adv';startRun(0);STORY=null;const e=mapSlots6(0,2).find(x=>x.k==='E');ACT.mapLoc6('2');if(ACT.fieldOk)ACT.fieldOk('0|2|'+e.s+'|961');ACT.mapFight6('0|2|'+e.s);B.hp=0;try{win()}catch(x){};ok(gwPts37()===3,'elite kill gives 3 ('+gwPts37()+')');B=null;RUN=null;
S.cnt37=S.cnt37||{};S.cnt37.h=(S.cnt37.h||0)+2;S.cnt37.d=(S.cnt37.d||0)+1;ok(gwPts37()===3+4+5,'harvest 2 + dig 5 counted');
MODAL={k:'guild'};const h=MV.guild().b;ok(h.includes('每週貢獻')&&h.includes('data-a="gwClaim37"'),'guild shows weekly contribution');MODAL=null;
ACT.gwClaim37('0');ok(S.gold>=0&&gwPts37()<100&&!(S.gw37.cl&1),'cannot claim below 100');
S.gw37.k+=300;const g0=S.gold;ACT.gwClaim37('0');ok(S.gold===g0+400*(zoneOf(S.lv)+1)&&(S.gw37.cl&1),'claim 100-point reward');const g1=S.gold;ACT.gwClaim37('0');ok(S.gold===g1,'claim only once a week');
ACT.gwClaim37('1');ok(S.gw37.cl&2,'claim 250-point reward');
S.gw37.k+=900;save();ok(S.gw37.p>=1000&&S.gwTop37&&S.ach.gw_1000,'1000 points → title achievement');
S.gw37.w=-5;ok(gwPts37()===0&&!S.gw37.cl,'new week resets points and claims');
ok(/gwClaim37/.test(AUTH_TOWNECO.source),'server gate allows gwClaim37');
return {passed:checks.length,checks}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
