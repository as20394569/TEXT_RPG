'use strict';
/* v24.6 隊友分經驗：露娜依傷害比例分走擊殺經驗（上限 50%），24.5 錄製的戰鬥不變；無隊友時不變。 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n);checks.push(n)}
 const now=Date.parse('2026-12-01T04:00:00Z');AUTH.newChar('ally','swordsman','m','ally246',now);STORY=null;RUN=null;B=null;
 const fight=(ver,party,allyPart)=>{AUTH.ruleVersion=ver;S.party=party;S.main.ch=Math.max(S.main.ch||0,1);S.lv=10;S.hp=stats().HP;
   try{ACT.startRun(0)}catch(e){}if(RUN&&RUN.map&&!B){ACT.fieldOk(RUN.area+'|0|0|1');ACT.mapFight6(RUN.area+'|0|0')}for(let i=0;i<40&&!B;i++){try{ACT.runNext()}catch(e){}}if(!B)throw Error('no battle');
   B.ally=party?mkAlly():null;B.kind='normal';B.rank6='N';B.L=10;B.nm=0;B.xmul=1;B.adds=[];B.allyDmg=0;const max=B.max;B.allyDmg=Math.round(max*allyPart);B.hp=0;
   const t0=(B.tot&&B.tot.exp)||0;const share=allyExpShare6();spoil();const got=B.tot.exp-t0;B=null;RUN=null;return {share,got}};
 const solo=fight('24.6',null,0),a30=fight('24.6','luna',.3),a90=fight('24.6','luna',.9),old=fight('24.5','luna',.3);
 ok(solo.share===0,'no ally: no share');
 ok(Math.abs(a30.share-.3)<.01,'ally did 30% of damage: share 30%');
 ok(a90.share===.5,'share capped at 50%');
 ok(old.share===0,'24.5 recorded battles: no share (historical rules)');
 if(!(a30.got>0&&a30.got<solo.got&&Math.abs(a30.got/solo.got-.7)<.08))throw Error('EXP ratio '+JSON.stringify({solo,a30,a90,old}));checks.push('EXP reduced by the ally share');
 return {passed:checks.length,checks,exp:{solo:solo.got,ally30:a30.got,ally90:a90.got,old:old.got}}})()`);W.close();console.log(JSON.stringify(out))})().catch(e=>{console.error(e);process.exit(1)});
