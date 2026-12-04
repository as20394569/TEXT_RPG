/* 3.0.4 岔路區域：資料接上（魔物、素材、委託、具名套裝）、解鎖、地圖分頁、戰鬥、主線插曲。用法：node tools/test_v304_map.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('m','swordsman','m','mp1',Date.parse('2026-12-04T04:00:00Z'));STORY=null;
for(let i=0;i<10;i++){const A=brA304(i);ok(A&&A.a===7,'region '+i+' has a branch zone ('+(A&&A.n)+')');const pre='zw'+'abcdefghij'[i]+'h';
  ok(['a','b','c','k','j','m'].every(s=>MOBS[pre+s]&&MOB36.some(m=>m.id===pre+s)),'region '+i+' branch monsters registered');ok(ITEMS['P'+pre+'a']&&ITEMS['P'+pre+'m'],'region '+i+' monster materials registered');
  ok(Q36.filter(q=>q.r===i&&q.a===7).length>=4,'region '+i+' branch commissions');ok((NM36SRC[pre+'m']||[]).length>=2&&SETX['SET'+(21+i)],'region '+i+' branch set gear and set bonus');
  const sl=mapSlots6(i,7);ok(sl.length===32&&sl.filter(x=>x.k==='N').every(x=>x.id)&&sl.find(x=>x.k==='E').id===pre+'k'&&sl.find(x=>x.k==='B').id===pre+'m','region '+i+' field slots match the server layout')}
ok(!mapLocs6(0).some(x=>x.j===7),'branch hidden before the unlock boss');dexInit();S.dex.m.zwacm=1;const L=mapLocs6(0);ok(L.some(x=>x.j===7&&x.n==='蘆葦濕地'),'branch appears after 盜賊頭目');ok(L.findIndex(x=>x.j===7)<L.findIndex(x=>x.j===4),'branch tab sits before the main-boss zone');
S.lv=8;S.main={ch:1,step:0,prog:0,acc:false};TAB='adv';startRun(0);STORY=null;ACT.mapLoc6('7');ok(RUN.map.loc===7,'can travel to the branch');const h=mapHtml6();ok(h.includes('蘆葦'),'branch map renders');
const e=mapSlots6(0,7).find(x=>x.k==='E');if(ACT.fieldOk)ACT.fieldOk('0|7|'+e.s+'|951');ACT.mapFight6('0|7|'+e.s);ok(B&&B.id==='zwahk'&&B.el36,'branch elite fight starts with elite scaling');B=null;RUN=null;
const q0=NST.find(q=>q.id==='br00');ok(q0&&nstState(q0)==='new','branch interlude offered after unlock');const _pl=play;play=function(L,k,t,cb){STORY=null;cb&&cb()};nstStart('br00');for(let i=0;i<6;i++)track('kill','zwaha');ok(nstState(q0)==='ready','kill 6 → ready');nstEnd('br00');ok(nstState(NST.find(q=>q.id==='br01'))==='new','next interlude unlocks');play=_pl;
const g=mkNamed36(NM36SRC.zwahm[0],'B');ok(g.set==='SET21'&&g.lv===10,'branch set piece is Lv10 with the 蘆葦 set');
const bn=NST.filter(q=>/^bn[0-9][ab]$/.test(q.id));ok(bn.length===10,'10 branch NPC stories');S.dex.m={};S.main.ch=4;ok(nstState(NST.find(q=>q.id==='bn0a'))==='lock','branch NPC story hidden before unlock');S.dex.m.zwacm=1;ok(nstState(NST.find(q=>q.id==='bn0a'))==='new','branch NPC story offered after unlock');
const _p2=play;play=function(L,k,t,cb){STORY=null;cb&&cb()};nstStart('bn0a');S.items.Pzwahb=4;nstEnd('bn0a');ok(nstState(NST.find(q=>q.id==='bn0a'))==='done'&&nstState(NST.find(q=>q.id==='bn0b'))==='new','小葦 part 1 done, part 2 offered');play=_p2;
return {passed:checks.length,checks}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
