/* 遊玩時長模型：從正式遊戲程式讀取數值表（jsdom 只用來執行資料定義，不跑戰鬥）→ tests/results/duration/game_data.json
   用法：node tools/duration_extract.js */
const path=require('path'),fs=require('fs');const ROOT=path.resolve(__dirname,'..');process.argv[2]=ROOT;
const src=fs.readFileSync(path.join(__dirname,'sim_worker.js'),'utf8').replace(/const rl = readline[\s\S]*$/,'module.exports={get W(){return W}};');
const m={exports:{}};new Function('require','module','__dirname','process',src)(require,m,__dirname,process);const W=m.exports.W;
const d=W.eval(`JSON.stringify({ver:NEWS[0].v,lvmax:LVMAX,
 need:Array.from({length:100},(_,i)=>need(i+1)),expBase:Array.from({length:100},(_,i)=>expBase6(i+1)),mobGold:V6.MLV.map(r=>r[12]),mobSec:V6.MLV.map(r=>[r[9],r[10]]),
 rank:Object.fromEntries(Object.entries(RANK6).map(([k,v])=>[k,{exp:v.exp,gold:v.gold}])),zones:ZN6.map(z=>({id:z.id,n:z.n,lo:z.lo,hi:z.hi,req:z.req})),
 areas:AREAS.map(a=>({id:a.id,n:a.n,base:a.base,mobs:a.mobs.length})),chlv:CHLV,ch:CH.map(c=>({t:c.t,rw:c.rw})),
 sq:SQ.map(q=>({id:q.id,ch:q.ch,n:q.n,type:q.type,c:q.c,rw:q.rw})),quest:V6.QUEST.map(q=>({id:q.id,z:q.z,n:q.n,cond:q.cond,rw:q.rw,rep:q.rep})),
 bounty:NPC8CFG.bounty||null,drop:V6.DROP,enh:V6.ENH,rar:V6.RAR.map(r=>({n:r.n,m:r.m})),cons:V6.CONS.map(c=>({id:c.id,n:c.n,lv:c.lv,price:c.price})),
 trial:TRIAL,dung:V6.DUNG,adv:Object.fromEntries(Object.entries(ADV).map(([k,v])=>[k,{n:v.n,base:v.base||v.cls||null}])),jobs:V6.JOBEQ.map(j=>j.job),
 pool:[['battle',65],['ambush',8],['rare',2],['event',12],['gather',8],['chest',5]],restPerLv:4})`);
fs.writeFileSync(path.join(ROOT,'tests','results','duration','game_data.json'),d);console.log('ok',d.length);process.exit(0);
