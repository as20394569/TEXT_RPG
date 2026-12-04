/* ====== 3.0.4 聲望商店：五個勢力各一間，依聲望階級解鎖 ======
   代幣：完成委託拿到多少聲望，就同時拿到同樣數量的「勢力徽記」（每個勢力分開算）。委託可重接，所以徽記是長期刷的貨幣。
   商品：魚餌、藏寶圖（友善）→ 晶石、勢力裝備（尊敬）→ 史詩勢力裝備（崇敬）→ 精品勢力裝備、勢力稱號（崇拜）。
   每週限量（週次用霧淵的週 abW，伺服器重播一致）。勢力裝備：等級跟著目前等級、稀有以上、必帶小效果；
   在該勢力的地區（誓約之地算全部）作戰時，每件傷害 +2%（最多 3 件）。 */
const R2F37=['knight','grove','forge','knight','guild','ash','knight','grove','ash',null];   /* 地區 → 勢力；null＝全部 */
const FSPEC37={knight:'a',guild:'j',grove:'a',forge:'w',ash:'j'};   /* 各勢力的招牌裝備種類 */
const RSHOP37=[
  {k:'bait',n:'魚餌×10',lv:1,c:10,g:0,lim:5},
  {k:'map',n:'藏寶圖',lv:1,c:30,g:0,lim:3},
  {k:'gem',n:'晶石（隨機種類）',lv:2,c:25,g:0,lim:3},
  {k:'gr',n:'勢力裝備（稀有）',lv:2,c:120,g:1,lim:2},
  {k:'ge',n:'勢力裝備（史詩）',lv:3,c:250,g:2,lim:1},
  {k:'gl',n:'勢力精品（史詩，10% 傳說）',lv:4,c:400,g:3,lim:1},
  {k:'title',n:'勢力稱號',lv:4,c:400,g:0,lim:0}];
const FTITLE37={knight:'王都之盾',guild:'商會貴客',grove:'森之友',forge:'鐵爐名匠',ash:'灰冠密使'};
const tokOf37=f=>((S.tok37||{})[f]||0);
function rsWk37(){const w=typeof abW==='function'?abW():0;S.rsw37=S.rsw37||{w,n:{}};if(S.rsw37.w!==w){S.rsw37.w=w;S.rsw37.n={}}return S.rsw37}
const rsLeft37=(f,it)=>it.lim?it.lim-((rsWk37().n||{})[f+'|'+it.k]||0):(((S.rtl37||{})[f])?0:1);
/* 舊存檔：第一次載入時，已有的聲望照數量補發徽記（只加不減） */
function tokInit37(){if(!S||S.tok37)return;S.tok37={};try{for(const F of FAC36)S.tok37[F.id]=repOf36(F.id)}catch(e){}}
{const _rw=q6Rw;q6Rw=function(q,doit){if(!doit)return _rw.apply(this,arguments);let b={};try{tokInit37();b=Object.assign({},S.rep36||{})}catch(e){}const t=_rw.apply(this,arguments);
  try{const a=S.rep36||{};for(const f in a){const d=(a[f]||0)-(b[f]||0);if(d>0)S.tok37[f]=tokOf37(f)+d}}catch(e){}return t}}
function facGear37(f,tier){const J=jobEq(),T=gTier6(S.lv),kind=FSPEC37[f]||'a';let k;if(kind==='w')k=TYK[J.main];else if(kind==='a')k=['H_','B_','F_'][Math.floor(Math.random()*3)]+ARMK[J.armor];else k=Math.random()<.5?'NECK':'RING';
  const r=tier===1?2:tier===2?3:(Math.random()<.1?4:3);GCTX37='E';let g;try{g=genGear(k,T,r)}finally{GCTX37=null}g.fac37=f;g.bind=1;if(!g.fx37){for(let i=0;i<40&&!g.fx37;i++)g.fx37=rollFx37(k,T)}bagAdd(g);return g}
ACT.repBuy37=function(v){const [f,k]=String(v||'').split('|'),F=FAC36.find(x=>x.id===f),it=RSHOP37.find(x=>x.k===k);if(!F||!it)return;tokInit37();
  if(repLv36(repOf36(f))<it.lv){toast(`需要${F.n}聲望「${REPN36[it.lv]}」`);return}if(rsLeft37(f,it)<=0){toast(it.lim?'本週已達購買上限':'已經擁有');return}
  if(tokOf37(f)<it.c){toast(`${F.n}徽記不足`);return}if(it.g&&typeof bagFull==='function'&&bagFull()){toast('背包已滿');return}
  S.tok37[f]-=it.c;let m='';
  if(k==='bait'){addItem('BAIT37',10);m='魚餌×10'}else if(k==='map'){addItem('MAP37',1);m='藏寶圖'}
  else if(k==='gem'){const id=gmId37(GM37[Math.floor(Math.random()*GM37.length)][0],Math.min(20,zoneOf(S.lv)+1));addItem(id,1);m=ITEMS[id].n}
  else if(k==='title'){S.rtl37=S.rtl37||{};S.rtl37[f]=1;m=`稱號「${FTITLE37[f]}」`}
  else{const g=facGear37(f,it.g);m=`${RAR[g.r].n} ${gearName(g)}`}
  if(it.lim){const W=rsWk37();W.n[f+'|'+k]=(W.n[f+'|'+k]||0)+1}
  toast(`${F.n}：${m}`);save();render();try{drawModal()}catch(e){}};
{const _rp=repPanel36;repPanel36=function(){let h=_rp.apply(this,arguments);try{tokInit37();rsWk37();
  const sh=FAC36.map(F=>{const lv=repLv36(repOf36(F.id)),tk=tokOf37(F.id);
    const rows=RSHOP37.map(it=>{const lock=lv<it.lv,left=rsLeft37(F.id,it),ok=!lock&&left>0&&tk>=it.c,nm=it.k==='title'?`稱號「${FTITLE37[F.id]}」`:it.n;
      const note=lock?`需「${REPN36[it.lv]}」`:it.lim?`本週剩 ${left}`:(left?'限購 1 次':'已擁有');
      return `<div class="row"><span class="grow">${nm}　<small class="sub">${it.c} 徽記・${note}</small></span><button class="btn sm" data-a="repBuy37" data-v="${F.id}|${it.k}" ${ok?'':'disabled'}>購買</button></div>`}).join('');
    return `<details class="gsec"><summary><b>${esc(F.n)}商店</b>　<small class="sub">${REPN36[lv]}・徽記 ${tk}</small></summary>${rows}</details>`}).join('');
  h+=`<div class="panel"><h3>聲望商店</h3><p class="sub">委託給多少聲望，就給多少該勢力的徽記。聲望越高，能買的越多；每週限量。勢力裝備在該勢力的地區作戰時，每件傷害 +2%（最多 3 件）。</p>${sh}</div>`}catch(e){console.error(e)}return h}}
/* 勢力裝備加成：記下這場戰鬥的地區 */
{const _mf=ACT.mapFight6;ACT.mapFight6=function(v){const had=!!B;const r=_mf.apply(this,arguments);try{if(B&&!had&&B.fr37==null){const a=+String(v||'').split('|')[0];if(a>=0&&a<10)B.fr37=a}}catch(e){}return r}}
const facN37=a=>{try{const f=R2F37[a];return Math.min(3,Object.values(S.eq).filter(u=>{const g=gearBy(u);return g&&g.fac37&&(f==null||g.fac37===f)}).length)}catch(e){return 0}};
{const _hf=hitFoe;hitFoe=function(stat,pow,o){try{if(B&&B.fr37!=null){const n=facN37(B.fr37);if(n)pow=pow*(1+.02*n)}}catch(e){}return _hf.call(this,stat,pow,o)}}
{const _ei=eqInfo6;eqInfo6=function(g){let h=_ei.apply(this,arguments);try{if(g&&g.fac37&&typeof h==='string'){const F=FAC36.find(x=>x.id===g.fac37);const rg=AREAS.slice(0,10).filter((_,i)=>R2F37[i]===g.fac37||R2F37[i]==null).map(A=>A.n).join('、');
  h+=`<p class="sub" style="color:#8fd0ff">${F?F.n:''}裝備：在${rg}作戰時傷害 +2%（最多 3 件）</p>`}}catch(e){}return h}}
/* 稱號（成就） */
try{for(const f in FTITLE37)ACH.push({id:'rp_'+f,cat:'收藏',n:FTITLE37[f],d:`在${(FAC36.find(x=>x.id===f)||{}).n||f}商店取得稱號`,c:()=>!!((S.rtl37||{})[f])});
  ACH.push({id:'rp_all',cat:'收藏',n:'五方盟友',d:'五個勢力的聲望都達到「崇敬」',c:()=>FAC36.every(F=>repLv36(repOf36(F.id))>=3)})}catch(e){}
