'use strict';
/* 3.2.19：線上功能（onl*）與公告列（bc*）不做按鈕比對；其他城鎮操作仍要對應畫面上的按鈕 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n+' '+JSON.stringify(window.__r||null));checks.push(n)}
 const now=Date.parse('2026-12-07T05:00:00Z');AUTH.newChar('gt','swordsman','m','gt1',now);STORY=null;RUN=null;B=null;MODAL=null;
 const run=L=>{const r=authApply(L,{gate:'enforce'});window.__r=r;return r};
 let r=run([['a','onlSend','world',0,now+1000],['a','onlDm','ABCDE',0,now+2000],['a','bcNews',null,0,now+3000],['a','bcClose',null,0,now+4000]]);
 ok(r.bad===0&&!(r.gate&&r.gate.length),'onl*/bc* pass the button gate');
 r=run([['a','enh','1',0,now+5000]]);ok(r.bad>0||(r.gate&&r.gate.length),'non-free town action without a visible button is still gated');
 /* 3.2.25：時間到才出現的按鈕（澆水）：用操作自己的時間比對；成就只在邏輯內判定 */
 S.gold=99999;MODAL=null;r=run([['a','openM','farm37',0,now+6000],['a','farmPlant37','0',0,now+7000]]);ok(r.bad===0&&farm37().p[0],'plant ok');
 const P0=farm37().p[0];r=run([['a','farmWater37','0',0,P0.t0+Math.ceil(P0.ms*0.6)]]);ok(r.bad===0&&P0.w===1,'water after half-grow passes the gate (rendered at the action time)');
 const W=AUTH.worker,ON=AUTH.on,IL=AUTH.inL,RP=AUTH.replay;AUTH.worker=false;AUTH.on=true;AUTH.inL=0;AUTH.replay=false;S.lv=10;delete S.ach.lv10;save();const outside=!!S.ach.lv10;AUTH.inL=1;save();const inside=!!S.ach.lv10;AUTH.worker=W;AUTH.on=ON;AUTH.inL=IL;AUTH.replay=RP;
 ok(!outside&&inside,'achievements are only granted inside game logic for online characters');
 return {passed:checks.length,checks}})()`);W.close();console.log(JSON.stringify(out))})().catch(e=>{console.error(e);process.exit(1)});
