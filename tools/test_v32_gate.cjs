'use strict';
/* 3.2.19：線上功能（onl*）與公告列（bc*）不做按鈕比對；其他城鎮操作仍要對應畫面上的按鈕 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n+' '+JSON.stringify(window.__r||null));checks.push(n)}
 const now=Date.parse('2026-12-07T05:00:00Z');AUTH.newChar('gt','swordsman','m','gt1',now);STORY=null;RUN=null;B=null;MODAL=null;
 const run=L=>{const r=authApply(L,{gate:'enforce'});window.__r=r;return r};
 let r=run([['a','onlSend','world',0,now+1000],['a','onlDm','ABCDE',0,now+2000],['a','bcNews',null,0,now+3000],['a','bcClose',null,0,now+4000]]);
 ok(r.bad===0&&!(r.gate&&r.gate.length),'onl*/bc* pass the button gate');
 r=run([['a','enh','1',0,now+5000]]);ok(r.bad>0||(r.gate&&r.gate.length),'non-free town action without a visible button is still gated');
 return {passed:checks.length,checks}})()`);W.close();console.log(JSON.stringify(out))})().catch(e=>{console.error(e);process.exit(1)});
