'use strict';
// Isolated real client logic; no network or production database access.
const fs=require('fs'),path=require('path'),assert=require('assert');
const {JSDOM,VirtualConsole}=require('./jsdom_bundle.js');
const root=path.resolve(__dirname,'..');
let html=fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/<script src="([^"]+)"><\/script>/g,(m,src)=>{const p=path.join(root,src.split('?')[0]);return fs.existsSync(p)?'<script>'+fs.readFileSync(p,'utf8').replace(/<\/script>/gi,'<\\/script>')+'\n</script>':''});
const dom=new JSDOM(html,{url:'https://test.invalid/',runScripts:'dangerously',virtualConsole:new VirtualConsole(),beforeParse(w){
 w.__AUTHW=1;w.fetch=()=>Promise.reject(Error('offline'));w.setTimeout=w.setInterval=w.requestAnimationFrame=()=>0;w.clearTimeout=w.clearInterval=w.cancelAnimationFrame=()=>{};w.matchMedia=()=>({matches:false,addListener(){},addEventListener(){}});w.HTMLCanvasElement.prototype.getContext=()=>new Proxy({},{get:()=>()=>({addColorStop(){}})});w.scrollTo=()=>{};w.Element.prototype.scrollIntoView=()=>{};w.Audio=function(){return{play:()=>Promise.resolve(),pause(){}}};
}});
const w=dom.window;
async function main(){if(w.document.readyState==='loading')await new Promise(r=>w.document.addEventListener('DOMContentLoaded',()=>setImmediate(r),{once:true}));
 const out=w.eval(`(()=>{
 let checks=0;const ok=(x,n)=>{if(!x)throw Error(n);checks++};
 save=render=drawModal=()=>{};newGame('NPC test','swordsman','m');S.gold=1000000;S.lv=100;S.main.ch=1;S.main.done=false;RUN=B=null;save=render=drawModal=()=>{};
 window.__testTime=Date.UTC(2026,10,30,4);authEconomyNow=()=>window.__testTime;
 const before=JSON.stringify(S.items);ok(shopOffer8(matId(0,5))===null,'stone unlimited offer');ok(!buyN8(matId(0,5),1).ok,'stone unlimited action');ok(JSON.stringify(S.items)===before,'existing assets unchanged');
 ok(shopOffer8(consId(9,1))===null,'locked region potion');ok(shopOffer8(consId(0,1))>0,'unlocked potion');
 for(let n=0;n<3;n++)ACT.buySp8('1|0');ok(S.items[matId(0,5)]===3,'daily stone three');const gold=S.gold;ACT.buySp8('1|0');ok(S.gold===gold,'fourth daily stone denied');
 window.__testTime+=7*86400000;ACT.buySp8('1|0');ok(S.items[matId(0,5)]===4,'missed days do not accumulate');for(let n=0;n<4;n++)ACT.buySp8('1|0');ok(S.items[matId(0,5)]===6,'only current day three');
 S.npc.bq={act:[],done:[]};for(let n=0;n<3;n++){const q={id:'t'+n,a:0,t:'N',p:10,n:10,gold:5,items:[]};S.npc.bq.act.push(q);ok(bqClaim8(q.id).ok,'bounty allowed '+n)}
 const q={id:'t3',a:0,t:'N',p:10,n:10,gold:5,items:[]};S.npc.bq.act.push(q);ok(!bqClaim8(q.id).ok,'bounty fourth denied');ACT.bqDrop8('t3');BZ8=0;ACT.bqAcc8('N');ok(S.npc.bq.act.length===0,'cancel reaccept no cap reset');
 S.npc.bq=JSON.parse(JSON.stringify(S.npc.bq));ok(!bqRoom8(0,'N'),'reload retains cap');ok(bqRoom8(0,'E')&&bqRoom8(1,'N'),'separate type and area');
 window.__testTime+=86400000;ok(bqRoom8(0,'N'),'next TW day reset');
 window.__testTime=Date.UTC(2026,10,30,4);S.npc.bq={act:[],done:['legacy']};ok(!bqRoom8(0,'N'),'legacy transition day blocked');const blocked=S.npc.bq.daily.blockedDay;ok(!bqRoom8(1,'E')&&S.npc.bq.daily.blockedDay===blocked,'legacy block does not move');window.__testTime+=86400000;ok(bqRoom8(0,'N'),'legacy next day recovers');window.__testTime=Date.UTC(2026,11,5,4);S.npc.bq={act:[],done:['latelegacy']};ok(bqRoom8(0,'N'),'first login after cutover is not blocked');ok(!S.npc.bq.daily.blockedDay,'no moving cutover date');
 const order=ORD8();order.list[0].done=1;ok(ORD8().list[0].done===1,'same week completion retained');window.__testTime+=28*86400000;ok(ORD8().list.length===NPC8CFG.order.perWeek,'missed weeks no carry');
 S.npc.sp={d:'2099-01-01',b:{1:3}};const g=S.gold;ACT.buySp8('1|0');ok(S.gold===g&&S.npc.sp.d==='2099-01-01','future ledger cannot reset backward');
 AUTH.historical=true;ok(shopOffer8(matId(0,5))>0,'historical stone purchase remains replayable');S.npc.bq={act:[{id:'past',a:0,t:'N',p:10,n:10,gold:5,items:[]}],done:['pastold']};ok(bqClaim8('past').ok,'historical bounty can replay');ok(!S.npc.bq.daily,'history does not invent daily migration');AUTH.historical=false;ok(shopOffer8(matId(0,5))===null,'new request stone still disabled');
 const replacements=['s2','s7','s9','s11','s14','s16','bald1','miko2','edw1'].map(id=>{const q=SQ.find(q=>q.id===id)||NST.find(q=>q.id===id),r=q.req||q;ok(!!ITEMS[r.item]&&!/^m_/.test(r.item),'quest material '+id);return{id,item:r.item,count:r.c}});
 const targetFixes=['s13','s15','ora1'].map(id=>{const q=SQ.find(q=>q.id===id)||NST.find(q=>q.id===id),r=q.req||q;ok(AREAS.some(a=>a.mobs.includes(r.mob)||a.boss===r.mob),'quest target '+id);return{id,mob:r.mob}});
 const qTypes=[...new Set(V6.QUEST.map(q=>q6Need(q)[0]))];
 return {checks,status:'PASS',replacements,targetFixes,boardTypes:qTypes};
 })()`);console.log(JSON.stringify(out));dom.window.close();}
main().catch(e=>{console.error(e.stack);dom.window.close();process.exitCode=1});
