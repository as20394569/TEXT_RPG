/* ====== 3.1.8 創意廚房深化：料理精通、招牌菜、每週美食評鑑 ======
   精通：每道料理做 5／15／30 次得銅／銀／金。客人付錢 +25%／每階；金牌料理一次做 2 份。
   美食評鑑：每週一個題目（3 個條件），交 3 道料理評分，銅／銀／金有獎勵，每週一次。只給金幣與徽章，不影響戰鬥。 */
const KMT37=[5,15,30],KMI37=['','🥉','🥈','🥇'];
const kMast37=i=>{const n=((S.ck37||{}).m||{})[i]||0;return KMT37.filter(t=>n>=t).length};
const KJREQ37=[{d:'使用河魚',f:i=>KRCP37[i][2].includes(3)},{d:'使用生肉',f:i=>KRCP37[i][2].includes(1)},{d:'使用菇類',f:i=>KRCP37[i][2].some(k=>[5,8,9,10].includes(k))},
  {d:'★3 以上',f:i=>KRCP37[i][3]>=3},{d:'使用雜交作物',f:i=>KRCP37[i][2].some(k=>k>=6)},{d:'甜點或麵包',f:i=>[5,7,14,22,23,28].includes(i)},{d:'湯品或燉煮',f:i=>[3,6,10,13,16,20,26].includes(i)},
  {d:'使用香草',f:i=>KRCP37[i][2].includes(2)},{d:'使用野菜',f:i=>KRCP37[i][2].includes(0)}];
const KJRK37=[[60,'銅牌',{gold:1000}],[110,'銀牌',{gold:3000,ftk:2}],[170,'金牌',{gold:7500,ftk:5}]];   /* 3.2.22 每週料理大賽金幣減半 */
function kjTheme37(){const w=typeof abW==='function'?abW():0,R=prng37(hs37((S.name||'')+'|kj|'+w)),pool=KJREQ37.map((_,j)=>j),out=[];for(let s=0;s<3;s++)out.push(pool.splice(Math.floor(R()*pool.length),1)[0]);return {w,L:out}}
/* 3.2.3：不符合題目的料理只算 35%（舊版只差 10 分，全部不符合題目也能拿金牌） */
const kjScore37=(i,ok)=>ok?KRCP37[i][3]*15+kMast37(i)*8+10:Math.round((KRCP37[i][3]*15+kMast37(i)*8)*.35);
let KJSEL37=null;
function kjPick37(){const T=kjTheme37(),have=KRCP37.map((_,i)=>i).filter(i=>(S.items['CK37'+i]||0)>0),used={},sel=[];
  T.L.forEach((rq,s)=>{const want=KJSEL37&&KJSEL37.w===T.w?KJSEL37.s[s]:null;let pick=null;
    const can=i=>(S.items['CK37'+i]||0)>(used[i]||0);
    if(want!=null&&can(want))pick=want;else{const c=have.filter(can).sort((a,b)=>kjScore37(b,KJREQ37[rq].f(b))-kjScore37(a,KJREQ37[rq].f(a)));pick=c.length?c[0]:null}
    if(pick!=null)used[pick]=(used[pick]||0)+1;sel.push(pick)});return {T,sel}}
ACT.kjCycle37=function(v){const s=+v,{T,sel}=kjPick37();if(!(s>=0&&s<3))return;const have=KRCP37.map((_,i)=>i).filter(i=>(S.items['CK37'+i]||0)>0);if(!have.length)return;
  const cur=sel[s],nx=have[(have.indexOf(cur)+1)%have.length];KJSEL37=KJSEL37&&KJSEL37.w===T.w?KJSEL37:{w:T.w,s:sel.slice()};KJSEL37.s=sel.slice();KJSEL37.s[s]=nx;drawModal()};
ACT.kjGo37=function(){const C=kit37(),{T,sel}=kjPick37();if((C.kj||{}).w===T.w){toast('這週已經參加過了');return}if(sel.some(x=>x==null)){toast('料理不夠 3 道');return}
  const need={};sel.forEach(i=>need[i]=(need[i]||0)+1);for(const i in need)if((S.items['CK37'+i]||0)<need[i]){toast('料理不夠');return}for(const i in need)addItem('CK37'+i,-need[i]);
  const sc=sel.reduce((t,i,s)=>t+kjScore37(i,KJREQ37[T.L[s]].f(i)),0);let rk=-1;KJRK37.forEach((x,j)=>{if(sc>=x[0])rk=j});C.kj={w:T.w,sc,rk};KJSEL37=null;
  if(rk>=0){const w=KJRK37[rk][2];S.gold+=w.gold;if(w.ftk)addItem('FTK37',w.ftk);if(rk===2)C.kjG=(C.kjG||0)+1}
  toast(rk>=0?`美食評鑑 ${sc} 分：${KJRK37[rk][1]}！`:`美食評鑑 ${sc} 分：再接再厲`);save();drawModal()};
/* 精通計數、金牌料理 2 份 */
{const _kc=ACT.kit37Cook;ACT.kit37Cook=function(){const C=kit37(),l0=C.last;const r=_kc.apply(this,arguments);try{const L=C.last;if(L&&L!==l0&&!L.x){C.m=C.m||{};const before=kMast37(L.i);C.m[L.i]=(C.m[L.i]||0)+1;
  if(before>=3&&L.n<2){addItem('CK37'+L.i,1);L.n=2}const after=kMast37(L.i);if(after>before)toast(`${KRCP37[L.i][0]} 精通升到 ${KMI37[after]}！`);save()}}catch(e){}return r}}
/* 客人付錢依精通加成 */
{const _sv=ACT.kit37Serve;ACT.kit37Serve=function(v){const g0=S.gold,O=kitCus37(),o=O.L[+v];const r=_sv.apply(this,arguments);try{const got=S.gold-g0;if(o&&got>0){const m=kMast37(o.i);if(m){const b=Math.round(KPAY37[KRCP37[o.i][3]]*.25*m);S.gold+=b;toast(`招牌菜加成 +${b} G`);save()}}}catch(e){}return r}}
try{ACH.push({id:'ck_m10',cat:'生活',n:'招牌菜大師',d:'10 道料理達到金牌精通',c:()=>KRCP37.filter((_,i)=>kMast37(i)>=3).length>=10},{id:'ck_judge',cat:'生活',n:'評鑑金牌',d:'在美食評鑑拿到金牌',c:()=>((S.ck37||{}).kjG||0)>=1})}catch(e){}
/* ---------- 畫面 ---------- */
{const _k=NPCBODY.inn.kit;NPCBODY.inn.kit=function(){let h=_k.apply(this,arguments);try{const C=kit37(),{T,sel}=kjPick37(),done=(C.kj||{}).w===T.w;
  const slot=(s)=>{const rq=KJREQ37[T.L[s]],i=sel[s],ok=i!=null&&rq.f(i);return `<div style="flex:1;text-align:center;padding:6px 4px;border-radius:10px;background:rgba(255,255,255,.05);border:1px solid ${ok?'#7ad07a':'#555'}"><small><b>${rq.d}</b></small><div style="font-size:30px;height:40px">${i!=null?KRCP37[i][1]:'🍽️'}</div><small>${i!=null?KRCP37[i][0]:'沒有料理'}</small><br><small class="sub">${i!=null?kjScore37(i,ok)+' 分'+(ok?' ✓':''):''}</small>${!done&&i!=null?`<br><button class="btn sm" style="font-size:11px;padding:1px 6px" data-a="kjCycle37" data-v="${s}">換一道</button>`:''}</div>`};
  const tot=sel.reduce((t,i,s)=>t+(i==null?0:kjScore37(i,KJREQ37[T.L[s]].f(i))),0);
  const judge=`<div class="gsec"><b>🏅 每週美食評鑑</b><span class="sub">交出 3 道料理，料理星級 ×15、精通每階 +8；符合題目再 +10 分，不符合題目只算 35%。銅 60／銀 110／金 170 分。每週一次，料理會被吃掉。</span>
    <div style="display:flex;gap:6px;margin:6px 0">${[0,1,2].map(slot).join('')}</div>
    ${done?`<div style="text-align:center"><b>本週成績：${C.kj.sc} 分　${C.kj.rk>=0?KJRK37[C.kj.rk][1]:'未得獎'}</b></div>`:`<div class="row"><span class="grow">預估 <b style="color:#f0c060">${tot}</b> 分${KJRK37.filter(x=>tot>=x[0]).length?'（'+KJRK37.filter(x=>tot>=x[0]).pop()[1]+'）':''}</span><button class="btn pri" data-a="kjGo37" data-v="1" ${sel.some(x=>x==null)?'disabled':''}>參加評鑑</button></div>`}</div>`;
  h=h.replace('<div class="gsec"><b>料理圖鑑',judge+'<div class="gsec"><b>料理圖鑑');
  KRCP37.forEach((r,i)=>{const m=kMast37(i);if(m)h=h.replace(`<small><b>${r[0]}</b></small>`,`<small><b>${r[0]}</b> ${KMI37[m]}</small>`)});
  h=h.replace('等級越高，越多食材線索會亮起；','等級越高，越多食材線索會亮起；每道做 5／15／30 次得 🥉🥈🥇 精通（客人多付 25%／階，🥇 一次做 2 份）；')}catch(e){}return h}}
