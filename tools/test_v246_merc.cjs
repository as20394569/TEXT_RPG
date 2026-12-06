'use strict';
/* v24.6 半 MMO 節奏：露娜／蓋爾傭兵定位（治療／坦克、傷害降低）與 Lv.26 起升級需求加倍；24.5 規則完全不變。 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n);checks.push(n)}
 const now=Date.parse('2026-12-02T06:40:00Z');AUTH.newChar('merc','swordsman','m','merc246',now);STORY=null;RUN=null;B=null;
 AUTH.ruleVersion='24.6';const n6={},n5={};for(const L of [9,10,25,26,40,60,70,99])n6[L]=Math.round(need(L)/wallMul303(L)/PACE304/paceF319(L));AUTH.ruleVersion='24.5';for(const L of [9,10,25,26,40,60,70,99])n5[L]=need(L);
 ok(n6[9]===n5[9]*2&&n6[10]===n5[10]*4&&n6[25]===n5[25]*4,'3.0: Lv.1-9 x2, Lv.10-25 x4 (before 3.0.3 wall multiplier)');
 ok(n6[40]===n5[40]*12&&n6[60]===n5[60]*20&&n6[70]===n5[70]*24&&n6[99]===n5[99]*24,'3.0: Lv.40 x12, Lv.60 x20, Lv.70+ x24');
 const L68=(()=>{let a=0,b=0;for(let l=1;l<68;l++){AUTH.ruleVersion='24.5';a+=need(l);AUTH.ruleVersion='24.6';b+=need(l)/wallMul303(l)/PACE304/paceF319(l)}return b/a})();ok(L68>16&&L68<20,'total EXP to Lv.68 about x18 ('+L68.toFixed(2)+')');
 S.lv=40;S.main.ch=3;S.flags.galeBack=1;S.party='luna';AUTH.ruleVersion='24.5';const l5=mkAlly();AUTH.ruleVersion='24.6';const l6=mkAlly();
 ok(l5.pw>0&&Math.abs(l6.pw/l5.pw-0.6)<1e-9&&l6.heal===l5.heal&&l6.merc,'Luna 24.6: damage 60% of old, healing unchanged');
 S.party='gale';AUTH.ruleVersion='24.5';const g5=mkAlly();AUTH.ruleVersion='24.6';const g6=mkAlly();
 ok(g6.pw<g5.pw*0.6&&g6.max>g5.max&&g6.def>g5.def,'Gale 24.6: tankier, much less damage');
 ok(/治療/.test(ALLY.luna.role)&&/坦克/.test(ALLY.gale.role),'24.6 role labels: healer / tank');AUTH.ruleVersion='24.5';ok(ALLY.luna.role==='燈術士','24.5 labels unchanged');
 AUTH.ruleVersion='24.6';
 return {passed:checks.length,checks}})()`);W.close();console.log(JSON.stringify(out))})().catch(e=>{console.error(e);process.exit(1)});
