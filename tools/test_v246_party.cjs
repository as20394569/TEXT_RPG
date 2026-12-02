'use strict';
/* v24.6 組隊副本（遊戲端）：伺服器給的隊友快照（HELP6）→ 副本中取代傭兵、魔物 HP ×1.5、隊友依職業行動；24.5 規則與非副本無效。 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n);checks.push(n)}
 const now=Date.parse('2026-12-02T07:30:00Z');AUTH.newChar('party','swordsman','m','party246',now);STORY=null;B=null;S.lv=40;S.main.ch=3;S.party='luna';AUTH.ruleVersion='24.6';
 ok(AUTH_UIV.includes('HELP6')&&AUTH_FREE.has('helpSel6'),'HELP6 is server-restored UI state; picking a helper is not logged');
 ok(!helpOk6({n:'x',lv:200,cls:'knight',role:'tank'})&&!helpOk6({n:'x',lv:40,cls:'knight',role:'god'})&&helpOk6({n:'x',lv:40,cls:'knight',role:'tank'}),'snapshot validation');
 const mob=AREAS[1].mobs[0];const _r=Math.random;Math.random=()=>.5;   /* 固定亂數，讓兩次建立的魔物可比較 */
 RUN={area:1,dg:{diff:0},step:0,nodes:['battle'],loot:{gold:0,exp:0,items:[]},view:{}};startBattle(mob,'');const base=B.max,A0=B.ally;B=null;
 ok(A0&&A0.id==='luna','no helper: mercenary Luna as usual');
 RUN.help={n:'阿明',lv:44,cls:'knight',role:'tank'};startBattle(mob,'');
 ok(B.ally&&B.ally.id==='help'&&B.ally.role==='tank'&&B.ally.n==='阿明','helper replaces the mercenary in dungeons');
 ok(B.help6===1&&B.max===Math.round(base*1.5)&&B.hp===B.max,'party: monster HP x1.5 ('+base+'→'+B.max+')');
 const s=stats();ok(B.ally.max===Math.round(s.HP*1.2*Math.min(1.2,44/40)),'tank helper HP scales with level ratio');
 B.turn=1;S.hp=Math.round(s.HP*.3);const h0=S.hp;B.ally.role='heal';B.ally.heal=.12;allyAct();ok(S.hp>h0&&B.ally.cd===3,'heal helper heals when you are low');
 B.turn=2;B.ally.role='dps';const e0=B.hp;allyAct();ok(B.hp<e0&&B.allyDmg>0,'dps helper deals damage (counts for EXP share)');
 Math.random=_r;B=null;RUN.help={n:'低等',lv:10,cls:'mage',role:'dps'};startBattle(mob,'');ok(Math.abs(B.ally.pw/(Math.max(s.ATK,s.MAG)*.7)-0.6)<1e-9,'low-level helper floored at 60% strength');
 B=null;delete RUN.dg;startBattle(mob,'');ok(B.ally.id==='luna'&&!B.help6,'outside dungeons the snapshot is ignored');
 B=null;RUN.dg={diff:0};AUTH.ruleVersion='24.5';startBattle(mob,'');ok(B.ally.id!=='help','24.5 rules: no helper');
 AUTH.ruleVersion='24.6';B=null;RUN=null;HELPC6={list:[{id:2,n:'阿明',lv:44,cls:'knight',role:'tank',used:0}],day:5,t:Date.now()};
 ok(/阿明/.test(helpPick6())&&/data-a="helpSel6"/.test(helpPick6()),'dungeon page lists friends/guild mates to borrow');
 return {passed:checks.length,checks}})()`);W.close();console.log(JSON.stringify(out))})().catch(e=>{console.error(e);process.exit(1)});
