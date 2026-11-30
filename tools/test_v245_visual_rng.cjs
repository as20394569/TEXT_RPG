'use strict';
const {load}=require('./test_v245_server.cjs');
(async()=>{const results=[],checks=[];for(const nativeRandom of [0,.2,.5,.999999]){const W=await load({nativeRandom});const result=W.eval(`(()=>{AUTH.newChar('visual','mage','f','visual245',1796000000000);S.main.ch=1;S.party='luna';AUTH.on=true;AUTH.rng=authSeed('battle245');AUTH.rngD=authSeed('drop245');AUTH.now=1796000000000;B={kind:'',ally:{hp:100},hp:100,max:100,talkN:0};const before=AUTH.rng.s.slice();for(let i=0;i<8;i++)talk('start');const after=AUTH.rng.s.slice(),logicTalk=B.talkN;for(let i=0;i<8;i++)authLogic(()=>lunaSkill('fire'));return{before,after,logicTalk,finalRng:AUTH.rng.s.slice(),logicTalkAfterSkills:B.talkN,visualTalk:B.visualTalkN||0}})()`);if(result.logicTalk!==0||JSON.stringify(result.before)!==JSON.stringify(result.after))throw Error('visual talk leaked into battle counter or RNG');checks.push('native visual RNG '+nativeRandom+' leaves logic counter/RNG unchanged');results.push(JSON.parse(JSON.stringify(result)));W.close()}
 const baseline=results[0];for(const result of results){if(JSON.stringify(result.finalRng)!==JSON.stringify(baseline.finalRng)||result.logicTalkAfterSkills!==baseline.logicTalkAfterSkills)throw Error('native visuals changed subsequent lunaSkill RNG');checks.push('lunaSkill RNG and logical dialogue count invariant across native visuals')}
 if(!results.some(x=>x.visualTalk>0)||!results.some(x=>x.visualTalk===0))throw Error('test must exercise both visual dialogue outcomes');checks.push('both visual-dialogue and no-dialogue outcomes exercised');
 for(const nativeRandom of [0,.2,.5,.999999]){
  const W=await load({nativeRandom});
  try{
   for(const historical of [true,false]){
    const result=W.eval(`(()=>{
     AUTH.newChar('visual','mage','f','visual245',1796000000000);
     S.main.ch=1;S.party='luna';AUTH.on=true;AUTH.historical=${historical};
     AUTH.rng=authSeed('battle245');AUTH.rngD=authSeed('drop245');AUTH.now=1796000000000;
     B={kind:'',ally:{hp:100},hp:100,max:100,talkN:0};
     const before=JSON.stringify([AUTH.rng.s,AUTH.rngD.s]);
     talk('start');const optionalLogic=B.talkN;
     B={kind:'',ally:{hp:100},hp:100,max:100,talkN:0};
     talk('boss');talk('charge');talk('fogbrk');
     const mandatoryLogic=B.talkN,visual=B.visualTalkN||0;
     const afterTalk=JSON.stringify([AUTH.rng.s,AUTH.rngD.s]);
     authLogic(()=>lunaSkill('fire'));
     return{before,afterTalk,afterSkill:JSON.stringify([AUTH.rng.s,AUTH.rngD.s]),optionalLogic,mandatoryLogic,visual}
    })()`);
    if(result.before!==result.afterTalk)throw Error('dialogue consumed gameplay/drop RNG');
    if(historical){
     if(result.optionalLogic!==0||result.mandatoryLogic!==3||result.visual!==0)throw Error('historical mandatory dialogue did not preserve canonical shared counter');
     if(result.afterSkill!==result.before)throw Error('historical shared counter did not suppress lunaSkill RNG');
    }else{
     if(result.mandatoryLogic!==0||result.visual!==3)throw Error('current mandatory dialogue leaked into logic counter');
     if(result.afterSkill===result.before)throw Error('current lunaSkill must retain gameplay RNG call');
    }
    checks.push((historical?'historical canonical shared counter':'current separate visual counter')+' with native RNG '+nativeRandom);
   }
  }finally{W.close()}
 }
 console.log(JSON.stringify({status:'PASS',checks:checks.length,assertions:checks}))})().catch(e=>{console.error(e);process.exit(1)});
