/* ====== 3.1.2 勢力遠征：派寵物出去幫五個勢力辦事，回來拿徽記、聲望、寵物經驗 ======
   每天 4 張遠征單（依角色名＋日期算，重播一致），每張 1～8 小時，一次最多 3 隊。
   成功率看寵物總等級、推薦種族；失敗也拿一半。遠征中的寵物不能上場對戰。時間用伺服器時間。 */
const EXDUR37=[[1,'1 小時',1],[3,'3 小時',2.4],[8,'8 小時',5.5]];
const EXJOB37={knight:['護送糧車','清剿盜匪','巡邏邊境','救出被困的騎士'],guild:['押送貨物','尋找失落商隊','收購稀有毛皮','調查黑市'],grove:['照料聖樹','驅趕病蟲','採集月光草','尋找迷路的精靈'],
  forge:['開採礦脈','運送熔爐燃料','試鍛新武器','清理坍塌坑道'],ash:['調查霧之異象','護送朝聖者','封印古老石碑','收集灰燼聖物']};
const EXEMB37={knight:'🛡️',guild:'💰',grove:'🌳',forge:'⚒️',ash:'🕯️'};
const EXMAX37=3;
const xpNow37=()=>typeof authEconomyNow==='function'?authEconomyNow():Date.now();
const xpSt37=()=>{S.ex37=S.ex37||{run:[],day:'',done:[],n:0};return S.ex37};
const xpBusy37=id=>xpSt37().run.some(r=>r.p.includes(id));
function xpList37(){const day=twDS(),R=prng37(hs37((S.name||'')+'|exp|'+day)),races=Object.keys(PRN37),out=[];
  for(let j=0;j<4;j++){const F=FAC36[Math.floor(R()*FAC36.length)],areas=AREAS.slice(0,10).map((_,i)=>i).filter(i=>R2F37[i]===F.id||R2F37[i]==null),a=areas[Math.floor(R()*areas.length)],d=Math.floor(R()*3),
    r1=races[Math.floor(R()*races.length)];let r2=races[Math.floor(R()*races.length)];if(r2===r1)r2=races[(races.indexOf(r1)+3)%races.length];
    const req=Math.round((8+a*3)*(1+d*.5)),J=EXJOB37[F.id];out.push({j,f:F.id,a,d,rc:[r1,r2],req,n:J[Math.floor(R()*J.length)]})}return {day,L:out}}
const xpPetL37=id=>petLv37(((S.pets36||{})[id]||{}).x);
function xpRate37(m,ids){const sum=ids.reduce((s,id)=>s+xpPetL37(id),0),mt=ids.filter(id=>{const p=pet36(id);return p&&m.rc.includes(p.race)}).length;return Math.max(30,Math.min(100,Math.round(55+(sum-m.req)*2.5+mt*12)))}
const xpRw37=m=>{const b=Math.round((8+m.a*2)*EXDUR37[m.d][2]);return {tok:b,rep:b,px:EXDUR37[m.d][0]*12}};
let EXSEL37=[],EXM37=null;const xpR37=()=>{try{render()}catch(e){}try{if(MODAL)drawModal()}catch(e){}};
ACT.exPick37=function(v){const s=String(v);if(s==='x'){EXSEL37=[];EXM37=null;xpR37();return}if(s.startsWith('m')){EXM37=+s.slice(1);EXSEL37=[];xpR37();return}
  if(!(S.pets36||{})[s]||xpBusy37(s))return;const i=EXSEL37.indexOf(s);if(i>=0)EXSEL37.splice(i,1);else if(EXSEL37.length<3)EXSEL37.push(s);xpR37()};
ACT.exGo37=function(){const X=xpSt37(),O=xpList37(),m=O.L[EXM37],ids=EXSEL37.filter(id=>(S.pets36||{})[id]&&!xpBusy37(id));EXSEL37=[];
  if(X.day!==O.day){X.day=O.day;X.done=[]}if(!m||!ids.length||X.done.includes(m.j)||X.run.length>=EXMAX37){toast('不能出發');xpR37();return}
  X.done.push(m.j);X.run.push({m,p:ids,t0:xpNow37(),ms:EXDUR37[m.d][0]*3600e3,rate:xpRate37(m,ids)});S.pt37=(S.pt37||[]).filter(id=>!ids.includes(id));EXM37=null;
  toast(`遠征隊出發：${m.n}（成功率 ${xpRate37(m,ids)}%）`);save();xpR37()};
ACT.exTake37=function(v){const X=xpSt37(),i=+v,r=X.run[i];if(!r||xpNow37()<r.t0+r.ms)return;const ok=Math.random()*100<r.rate,w=xpRw37(r.m),k=ok?1:.5,tok=Math.round(w.tok*k),rep=Math.round(w.rep*k);
  try{tokInit37()}catch(e){}S.tok37=S.tok37||{};S.tok37[r.m.f]=(S.tok37[r.m.f]||0)+tok;S.rep36=S.rep36||{};S.rep36[r.m.f]=(S.rep36[r.m.f]||0)+rep;
  for(const id of r.p){const o=(S.pets36||{})[id];if(o)o.x=(o.x||0)+Math.round(w.px*k)}let extra='';if(ok&&Math.random()<.25+r.m.d*.15){addItem('MAP37',1);extra='、藏寶圖'}
  X.run.splice(i,1);X.n=(X.n||0)+(ok?1:0);X.last={ok,n:r.m.n,f:r.m.f,tok,rep,extra};toast(ok?`遠征成功！徽記 +${tok}、聲望 +${rep}${extra}`:`遠征不太順利……徽記 +${tok}、聲望 +${rep}`);save();xpR37()};
/* 遠征中的寵物不能編進對戰隊伍 */
{const _pt=ACT.pp37Team;ACT.pp37Team=function(v){if(xpBusy37(String(v))&&!(S.pt37||[]).includes(String(v))){toast('這隻寵物正在遠征');return}return _pt.apply(this,arguments)}}
{const _pg=ACT.pb37Go;ACT.pb37Go=function(){S.pt37=(S.pt37||[]).filter(id=>!xpBusy37(id));return _pg.apply(this,arguments)}}
try{ACH.push({id:'ex_1',cat:'收藏',n:'第一次遠征',d:'完成一次成功的遠征',c:()=>((S.ex37||{}).n||0)>=1},{id:'ex_50',cat:'收藏',n:'遠征隊長',d:'成功完成 50 次遠征',rw:{gold:10000},c:()=>((S.ex37||{}).n||0)>=50})}catch(e){}
/* ---------- 畫面：任務頁聲望區下方 ---------- */
function xpPanel37(){const X=xpSt37(),O=xpList37(),now=xpNow37(),done=X.day===O.day?X.done:[];const own=PETS36.filter(p=>(S.pets36||{})[p.id]);const bgA=a=>{try{return bgList(AREAS[a])[0]}catch(e){return 'area_plain'}};
  const runs=X.run.map((r,i)=>{const p=Math.min(1,(now-r.t0)/r.ms),left=Math.max(0,r.t0+r.ms-now),hh=Math.floor(left/3600e3),mm=Math.ceil(left%3600e3/60e3);
    return `<div style="position:relative;border-radius:10px;overflow:hidden;margin:4px 0;background:#1b2433 url('art/${bgA(r.m.a)}.webp') center/cover"><div style="background:rgba(8,12,20,.72);padding:8px 10px">
      <div style="display:flex;justify-content:space-between"><b>${EXEMB37[r.m.f]} ${r.m.n}</b><small>${AREAS[r.m.a].n}・成功率 ${r.rate}%</small></div>
      <div style="position:relative;height:30px;margin:6px 0"><div style="position:absolute;left:0;right:0;top:20px;height:6px;border-radius:3px;background:#333"></div><div style="position:absolute;left:0;top:20px;height:6px;border-radius:3px;width:${p*100}%;background:linear-gradient(90deg,#4aa0e0,#f0c060)"></div>
       <div style="position:absolute;left:calc(${p*100}% - 14px);top:-2px;font-size:20px">${p>=1?'🏁':'🐾'}</div><div style="position:absolute;right:0;top:0;font-size:18px">🏁</div></div>
      <div style="display:flex;justify-content:space-between;align-items:center"><small>${r.p.map(id=>esc((pet36(id)||{}).n||id)).join('、')}</small>${p>=1?`<button class="btn sm pri" data-a="exTake37" data-v="${i}">回報</button>`:`<small>剩 ${hh?hh+' 小時 ':''}${mm} 分</small>`}</div></div></div>`}).join('');
  const cards=O.L.map(m=>{const F=FAC36.find(x=>x.id===m.f),w=xpRw37(m),dn=done.includes(m.j),sel=EXM37===m.j;
    return `<div style="border-radius:10px;overflow:hidden;margin:4px 0;${sel?'outline:2px solid #f0c060':''};${dn?'opacity:.45':''}"><div style="height:62px;background:#1b2433 url('art/${bgA(m.a)}.webp') center/cover;position:relative">
      <div style="position:absolute;left:8px;top:6px;padding:2px 8px;border-radius:10px;background:rgba(0,0,0,.65);font-size:12px">${EXEMB37[m.f]} ${esc(F.n)}</div><div style="position:absolute;right:8px;top:6px;padding:2px 8px;border-radius:10px;background:rgba(0,0,0,.65);font-size:12px">⏱ ${EXDUR37[m.d][1]}</div></div>
      <div style="padding:6px 10px;background:rgba(255,255,255,.04)"><b>${m.n}</b>　<small class="sub">${AREAS[m.a].n}</small><br><small class="sub">建議總等級 ${m.req}・推薦 ${m.rc.map(r=>PRN37[r]).join('／')}・獎勵 徽記＋聲望 ${w.tok}、寵物經驗</small>
      <div class="row" style="margin-top:4px">${dn?'<small class="sub">今天已派出</small>':sel?'<button class="btn sm" data-a="exPick37" data-v="x">取消</button>':`<button class="btn sm" data-a="exPick37" data-v="m${m.j}" ${X.run.length>=EXMAX37?'disabled':''}>選擇隊伍</button>`}</div></div></div>`}).join('');
  let team='';if(EXM37!=null&&O.L[EXM37]){const m=O.L[EXM37];team=`<div class="gsec"><b>挑選隊員（最多 3 隻）：${m.n}</b><span class="sub">預估成功率 <b style="color:#f0c060">${EXSEL37.length?xpRate37(m,EXSEL37):0}%</b>（總等級 ${EXSEL37.reduce((s,id)=>s+xpPetL37(id),0)}／建議 ${m.req}，推薦種族每隻 +12%）</span>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px">${own.map(p=>{const b=xpBusy37(p.id),on=EXSEL37.includes(p.id),rc=m.rc.includes(p.race);return `<button class="btn" style="padding:3px;display:flex;flex-direction:column;align-items:center;${on?'outline:2px solid #f0c060;':''}" data-a="exPick37" data-v="${p.id}" ${b?'disabled':''}><div style="width:44px;height:44px">${art('mob_'+p.src,p.n,'r11','mini')}</div><small>${esc(p.n.replace('寶寶',''))}</small><small class="sub">Lv.${xpPetL37(p.id)}${rc?' ⭐':''}${b?' 遠征中':''}</small></button>`}).join('')||'<span class="sub">還沒有寵物。打倒稀有魔物有機會收服。</span>'}</div>
    <div class="row"><button class="btn pri" data-a="exGo37" data-v="1" ${EXSEL37.length?'':'disabled'}>出發！</button></div></div>`}
  const last=X.last?`<div class="gsec" style="text-align:center"><div style="font-size:32px">${X.last.ok?'🎉':'🩹'}</div><b>${X.last.ok?'遠征成功':'遠征受挫'}：${esc(X.last.n)}</b><span class="sub">${EXEMB37[X.last.f]} 徽記 +${X.last.tok}、聲望 +${X.last.rep}${X.last.extra||''}</span></div>`:'';
  return `<div class="panel"><h3>🧭 勢力遠征</h3><p class="sub">派寵物替勢力辦事。每天 4 張遠征單，最多 3 隊同時出發；成功拿徽記、聲望、寵物經驗，失敗也有一半。遠征中的寵物不能上場對戰。已成功 ${X.n||0} 次。</p>
    ${runs?`<div class="gsec"><b>進行中 ${X.run.length}／${EXMAX37}</b>${runs}</div>`:''}${last}${team}<div class="gsec"><b>今天的遠征單</b>${cards}</div></div>`}
{const _rp=repPanel36;repPanel36=function(){let h=_rp.apply(this,arguments);try{h+=xpPanel37()}catch(e){}return h}}
