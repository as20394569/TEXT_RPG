'use strict';
/* V7.7 Excel 用：以 jsdom 載入正式遊戲（index.html＋所有 script），匯出執行期資料到 JSON。
   用法：node tools/export_runtime.js [輸出路徑，預設 tools/out/runtime.json]
   只讀遊戲程式，不修改任何遊戲檔案。 */
const fs=require('fs'),path=require('path'),cp=require('child_process');
const ROOT=path.resolve(__dirname,'..');
const {JSDOM,VirtualConsole}=require(path.join(ROOT,'tools','jsdom_bundle.js'));
const OUT=process.argv[2]||path.join(ROOT,'tools','out','runtime.json');
async function load(){
  let html=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
  html=html.replace(/<script src="([^"]+)"><\/script>/g,(m,src)=>{const f=path.join(ROOT,src.split('?')[0]);return fs.existsSync(f)?'<script>'+fs.readFileSync(f,'utf8').replace(/<\/script>/gi,'<\\/script>')+'\n</script>':''});
  const errs=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>errs.push(String(e&&e.message||e).slice(0,200)));
  const dom=new JSDOM(html,{url:'https://server.local/',runScripts:'dangerously',virtualConsole:vc,beforeParse(w){
    w.__AUTHW=1;try{w.localStorage.clear()}catch(e){}
    w.HTMLCanvasElement.prototype.getContext=function(){const self=this;return new Proxy({},{get:(t,k)=>k==='canvas'?self:(k in t?t[k]:(k==='measureText'?()=>({width:0}):()=>({addColorStop(){}}))),set:(t,k,v)=>{t[k]=v;return true}})};
    w.matchMedia=()=>({matches:false,addListener(){},addEventListener(){}});w.fetch=()=>Promise.reject(new Error('offline'));
    w.Audio=function(){return{play(){return Promise.resolve()},pause(){},addEventListener(){}}};
    w.requestAnimationFrame=()=>0;w.cancelAnimationFrame=()=>{};w.scrollTo=()=>{};w.Element.prototype.scrollIntoView=function(){};
    w.setInterval=()=>0;w.clearInterval=()=>{};w.setTimeout=()=>0;w.clearTimeout=()=>{};w.alert=()=>{};w.confirm=()=>false;w.prompt=()=>null;}});
  const W=dom.window;
  if(W.document.readyState==='loading')await new Promise(r=>W.document.addEventListener('DOMContentLoaded',()=>setImmediate(r),{once:true}));
  return {W,errs};
}
(async()=>{
  const {W,errs}=await load();
  W.eval(`AUTH.newChar('t','swordsman','m',1,1700000000000);AUTH.on=false;`);
  const data=W.eval(`(()=>{const safe=o=>JSON.parse(JSON.stringify(o,(k,v)=>typeof v=='function'?'[fn]':v));const T=(f,d)=>{try{return f()}catch(e){return d===undefined?('ERR '+e):d}};
  const o={};
  o.meta={news0:T(()=>NEWS[0]),lvmax:LVMAX,idleCap:T(()=>IDLE_CAP,null)};
  /* 職業與穿戴 */
  const jobs=[];const base=Object.keys(CLS).filter(k=>k!=='dual'),advs=Object.keys(ADV);
  const eqk=Object.keys(V6.EQ);
  const testJob=(cls,adv)=>{S.cls=cls;S.adv=adv;const J=jobEq();const row={job:jobName(),key:adv||cls,jobeq:safe(J),types:{}};
    for(const k of eqk){const sl=slotsOfType(k);const r={};for(const s of sl)r[s]=!!canUseType(k,s);r.any=Object.values(r).some(Boolean);row.types[k]=r}
    row.offBlockedByJob=['空','占用'].includes(J.off);return row};
  for(const c of base)jobs.push(testJob(c,null));
  for(const a of advs)jobs.push(testJob(a==='dual'?'dual':'swordsman',a));
  S.cls='swordsman';S.adv=null;
  o.jobs=jobs;o.MAINALT=safe(MAINALT);o.TYK=TYK;o.ARMK=ARMK;
  o.eqTypes=Object.fromEntries(eqk.map(k=>[k,{slot:V6.EQ[k].slot,type:V6.EQ[k].type,occ:V6.EQ[k].occ,slots:slotsOfType(k)}]));
  /* 裝備模板 2200 */
  const eq=[];for(const k of eqk){const e=V6.EQ[k];for(let lv=1;lv<=100;lv++){const st={};for(const s in e.st)st[s]=e.st[s][lv-1];
    eq.push({id:T(()=>tplId(k,lv),k+'_'+String(lv).padStart(3,'0')),n:e.n[Math.floor((lv-1)/10)],lv,slot:e.slot,type:e.type,occ:e.occ,atk:st.atk||0,mag:st.mag||0,def:st.def||0,mres:st.mres||0,hp:st.hp||0,mp:st.mp||0})}}
  o.eq=eq;
  /* 掉落與稀有度（現行） */
  o.DROP=safe(V6.DROP);o.GDROP6=T(()=>safe(GDROP6),null);o.luck=typeof luckUp6==='function';o.pity=/pity/.test(T(()=>dropGear6.toString(),''));o.RAR=safe(V6.RAR);o.RANK6=safe(RANK6);o.GRPM=safe(V6.GRPM);
  o.dropSrc=T(()=>dropGear6.toString().slice(0,1500));o.spoilSrc=T(()=>spoil.toString().slice(0,400));
  /* 技能 */
  const jn=Object.fromEntries(Object.entries(JOBK).map(([n,k])=>[k,n]));
  o.skills=V6.SKILL.map(b=>{const x=SK[b.id]||{};return {id:b.id,job:b.job,n:x.n||b.n,kind:b.kind,lv:x.lv!=null?x.lv:b.lv,tblLv:b.lv,dt:b.dt,pow:x.pow!=null?x.pow:b.pow,tblPow:b.pow,mp:x.mp!=null?x.mp:b.mp,cd:x.cd!=null?x.cd:b.cd,
    d:typeof x.d==='string'?x.d:'',fxTbl:b.fx,tags:(x.tags||b.tags||[]).join('|'),tg:x.tg||b.tg,mx:x.mx||b.mx,minE:x.minE||b.minE,pick:b.pick,inSK:!!SK[b.id]}});
  /* 天賦 */
  o.tals=V6.TAL.map(t=>{const j=JOBK[t.job];let ok=null;try{const p=parseTal6(j,t.fx,1);ok=p?JSON.stringify(p).slice(0,160):'(無解析)'}catch(e){ok='ERR'}return Object.assign({},t,{parse:ok})});
  o.LOAD=safe(V6.LOAD);
  /* 經驗曲線 */
  o.exp=[];let cum=0;for(let L=1;L<=100;L++){const nd=L<100?need(L):0;o.exp.push({L,need:nd,cum,expBase:expBase6(L),mlvExp:V6.MLV[L-1][11],gold:V6.MLV[L-1][12],shop:T(()=>shopBase6(L),null),killsPerLv:L<100?Math.round(nd/expBase6(L)*10)/10:null,needOld:T(()=>needOld(L),null),tower:null});cum+=nd}
  o.tower=[1,5,10,20,30,40,50].map(f=>({f,L:towerLv(f),expBase:expBase6(towerLv(f))}));
  /* 地圖、首領、副本 */
  o.areas=AREAS.map((a,i)=>({i,id:a.id,n:a.n,lv:a.lv,zone:T(()=>ZMAP7[i],''),zn:T(()=>V6.ZONE.find(z=>z.id===ZMAP7[i]).n,''),lo:T(()=>ZN6[i].lo),hi:T(()=>ZN6[i].hi),boss:a.boss,bossN:MOBS[a.boss]?MOBS[a.boss].n:a.boss,
    mobs:(a.mobs||[]).length,el:(a.el7||[]).length,ra:(a.ra7||[]).length,mid:(a.mid7||[]).map(id=>MOBS[id]?MOBS[id].n:id).join('、')}));
  o.dg=DG.map((d,i)=>({i,id:T(()=>V6.DUNG[i].id,''),n:d.n,tblN:T(()=>V6.DUNG[i].n,''),segs:d.segs.map(s=>AREAS[s].n),zones:d.segs.map(s=>T(()=>ZMAP7[s],'')),lv:T(()=>dgLv7(i)),boss:T(()=>{const a=AREAS[d.segs[d.segs.length-1]];return MOBS[a.boss]?MOBS[a.boss].n:a.boss}),cells:d.segs.length*8}));
  o.DGDN=DGDN;
  /* NPC／商店／補給 */
  o.NPC8CFG=safe(NPC8CFG);o.SUP7=safe(SUP7);o.SUP7M=SUP7M;o.NPCTABS=safe(NPCTABS);
  o.cons=safe(V6.CONS);
  /* 怪物 */
  o.mobs=Object.keys(MOBS).map(k=>({id:k,n:MOBS[k].n,boss:!!MOBS[k].boss,lv:MOBS[k].lv,base:(typeof MVAR!=='undefined'&&MVAR[k]&&MVAR[k].base)||null,v6new:!!MOBS[k].v6new}));
  o.idleSrc=T(()=>idleCalc.toString());
  o.statsSrc=T(()=>stats.toString().slice(0,2600));
  return o})()`);
  data.meta.loadErrors=errs.slice(0,20);
  try{data.meta.commit=cp.execSync('git -C '+JSON.stringify(ROOT)+' log -1 --format=%h%x20%s',{encoding:'utf8'}).trim().slice(0,160)}catch(e){data.meta.commit=null}
  try{data.meta.dirty=cp.execSync('git -C '+JSON.stringify(ROOT)+' status --short -- "*.js" index.html',{encoding:'utf8'}).trim().split('\n').filter(Boolean).join(' ')}catch(e){data.meta.dirty=null}
  try{data.endX=(fs.readFileSync(path.join(ROOT,'v6_mob.js'),'utf8').match(/\[0,\.5,\.?\d+\]\[S\.diff6\]/)||[null])[0]}catch(e){data.endX=null}
  try{data.meta.sw=(fs.readFileSync(path.join(ROOT,'sw.js'),'utf8').match(/ao-art-v(\d+)/)||[])[1]||null}catch(e){}
  try{data.artList=JSON.parse(fs.readFileSync(path.join(ROOT,'art','list.json'),'utf8'))}catch(e){data.artList=[]}
  fs.mkdirSync(path.dirname(OUT),{recursive:true});fs.writeFileSync(OUT,JSON.stringify(data));
  console.log('wrote',OUT,'jobs',data.jobs.length,'eq',data.eq.length,'skills',data.skills.length,'tals',data.tals.length,'mobs',data.mobs.length,'errs',errs.length);
})().catch(e=>{console.error(e);process.exit(1)});
