'use strict';
/* 3.0 裝備等級每 5 級一階：生成等級量化；同品質同強化下，高一階每項數值都比較高 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n);checks.push(n)}
 AUTH.newChar('gb','swordsman','m','gb30',Date.now());AUTH.ruleVersion='24.6';
 const lvs=new Set();for(let L=1;L<=100;L++){lvs.add(genGear('SWORD',L,0).lv)}ok([...lvs].every(l=>l===1||l%5===0)&&lvs.size===21,'gear levels: 1,5,...,100');
 let bad=[];const B=[1,...Array.from({length:20},(_,i)=>(i+1)*5)];
 for(const k in V6.EQ)for(let r=0;r<6;r++)for(const p of [0,5,10,15])for(let i=1;i<B.length;i++){const a={k,lv:B[i-1],r,p,af:[],sock:[]},b={k,lv:B[i],r,p,af:[],sock:[]};const sa=gearStat(a),sb=gearStat(b);for(const s in sb)if(!((sb[s]||0)>(sa[s]||0)))bad.push(k+' r'+r+' +'+p+' '+s+' Lv'+B[i-1]+':'+sa[s]+' Lv'+B[i]+':'+sb[s])}
 ok(!bad.length,'every stat strictly higher one tier up (same rarity/enh) '+bad.slice(0,3).join('|'));
 const a={k:'H_HEAVY',lv:5,r:1,p:10,af:[],sock:[]},b={k:'H_HEAVY',lv:10,r:1,p:10,af:[],sock:[]};ok(JSON.stringify(gearStat(a))!==JSON.stringify(gearStat(b)),'Lv5+10 vs Lv10+10 differ: '+JSON.stringify(gearStat(a))+' / '+JSON.stringify(gearStat(b)));
 return {passed:checks.length,checks}})()`);W.close();console.log(JSON.stringify(out))})().catch(e=>{console.error(e);process.exit(1)});
