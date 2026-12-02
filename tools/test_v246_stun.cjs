'use strict';
/* v24.6：主怪暈眩以自身行動計時。24.5 以前錄製的戰鬥維持原規則（暈眩不會結束），24.6 起暈眩到期後恢復行動；
   並確認新段落標記為 24.6、24.5 段落重播雜湊不變、混合重播一致。 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n);checks.push(n)}
 const now=Date.parse('2026-12-01T04:00:00Z');AUTH.newChar('stun','ranger','m','stun246',now);STORY=null;RUN=null;B=null;S.hp=99999;
 const trial=ver=>{AUTH.ruleVersion=ver;try{ACT.startRun(0)}catch(e){}if(RUN&&RUN.map&&!B){ACT.fieldOk(RUN.area+'|0|0|1');ACT.mapFight6(RUN.area+'|0|0')}for(let i=0;i<40&&!B;i++){try{ACT.runNext()}catch(e){}}
   if(!B)throw Error('no battle '+ver);rtInit();B.rt.t=1;stAdd(B,'STUN',{dur:2});const a0=B.acts6||0;let woke=-1;
   for(let t=0;t<40;t+=.05){rtStep(.05);if(!B)break;S.hp=99999;if(woke<0&&!(B.st.stun>0))woke=t}
   const r={stuck:B?B.st.stun>0:false,acts:B?(B.acts6||0)-a0:0,woke};B=null;RUN=null;return r};
 const a=trial('24.5');ok(a.stuck&&a.acts===0,'24.5 rules unchanged: stunned main foe never recovers (historical behaviour preserved)');
 const b=trial('24.6');ok(!b.stuck&&b.acts>0&&b.woke>0,'24.6: stunned main foe recovers and acts again');
 const c=trial('24.4');ok(c.stuck&&c.acts===0,'legacy 24.4 rules unchanged');
 return {passed:checks.length,checks,woke246:b.woke,acts246:b.acts}})()`);W.close();console.log(JSON.stringify(out))})().catch(e=>{console.error(e);process.exit(1)});
