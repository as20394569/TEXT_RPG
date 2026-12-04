/* ============================== 3.0.3 裝備改版（設計書：蒼藍誓約 裝備設計書） ==============================
   ① 防具統一（重甲／輕甲／布甲 → 防具，所有職業可穿；舊裝備的名稱、品質、詞條、強化、孔全部保留，只改數值與可穿職業）
   ② 品質倍率拉開（普通 1.00～神話 1.50）、神話 5 條詞條、隨機詞條只抽固定值、小怪裝最高稀有
   ③ 具名裝：來源倍率與計算等級（精英 ×1.3、稀有怪 ×1.4、區域首領 +10 級、大區首領 +15 級）＋每件自己的專屬數值
   ④ 小怪稀有裝 25% 帶 1 個小效果（固定值 60%、% 與狀態 40%）
   ⑤ 武器、盾、防具隨機開孔（依來源），晶石 8 種 × 20 級：精英以上掉落、3 合 1、同件不能鑲同種
   ⑥ 裝備觸發狀態（攻擊時／受到攻擊時），對首領機率減半、沉默對首領無效；反傷生效
   全部只改「讀取時的計算」與「新產生的裝備」，不刪除、不轉換任何既有物品 */
/* 晨風村外 100 件具名裝的專屬數值（來源 data/named_design_zw0.json；數字為普通品質，再乘品質倍率） */
const NMD37={"N3001":"HP+16;REGEN1","N3021":"MAG+3;hit:FROST6","N3041":"DEF+3;HP+16","N3061":"EVA2;HP+12","N3081":"ATK+3;hit:FROST6","N3000":"DEF+6;MRES+4;THORN6","N3020":"EVA3;SPD3","N3040":"ATK+6;CRIT2;hit:BLEED8","N3060":"HP+40;THORN8","N3080":"DEF+4;EVA2;HP+30","N3002":"DEF+8;HP+40;BLOCK5","N3022":"DEF+6;HP+40;hurt:WEAK8","N3042":"MAG+8;MP+40;MRES+6","N3062":"MAG+14;MP+30;MREGEN2","N3082":"DEF+8;MRES+6;HP+30","N3004":"ATK+5;CRIT3","N3024":"SPD3;CRIT2","N3044":"EVA3;HP+24","N3064":"ATK+4;hit:BLEED6","N3084":"DEF+5;EVA2","N3003":"DEF+6;EVA3;HP+50","N3023":"ATK+9;DOUBLE4;PEN4","N3043":"DEF+9;BLOCK5","N3063":"DEF+8;HP+60;SPD2","N3083":"MAG+8;MP+40;MPCUT6","N3005":"HP+90;DEF+12;MP+20","N3025":"MAG+8;MP+50;MRES+6","N3045":"ATKP5;CRIT4;DOUBLE4","N3065":"ATK+4;CRIT3;LS2","N3085":"EVA4;HP+60;SPD3","N3007":"ATK+5;LS2","N3027":"DEF+4;EVA2","N3047":"MAG+5;SPD3","N3067":"MAG+6;REGEN1","N3087":"HP+50;THORN6","N3006":"SPD4;EVA3;MP+40","N3026":"MAG+12;MP+60;MPCUT8","N3046":"HP+100;DEF+12;BLOCK4","N3066":"MAG+10;MPEN5","N3086":"ATK+12;DOUBLE5;PEN5","N3008":"SPD5;EVA4;HP+50","N3028":"ATK+20;CD15;LS3","N3048":"SPD5;CRIT3;MP+40","N3068":"DEF+8;HP+60;hit:POISON8","N3088":"MAG+10;MP+60;SPD3","N3010":"DEF+10;HP+60","N3030":"MRES+10;HP+50","N3050":"MAG+10;MPEN4","N3070":"DEF+10;PRED3","N3090":"DEF+6;EVA3","N3009":"MAG+15;MP+60;hit:SHOCK8","N3029":"HP+120;DEF+12;HPP4","N3049":"SPD4;HP+80;EVA3","N3069":"ATK+16;CD10;hit:ARMOR10","N3089":"HP+100;THORN8","N3011":"ATK+18;PEN6;hit:SHOCK10","N3031":"DEF+25;MRES+25;BLOCK6","N3051":"DEF+15;HP+120;hurt:SHOCK10","N3071":"HP+120;MP+100;MRES+20","N3091":"MAG+20;SKILL6;hit:SHOCK10","N3013":"MAG+10;hit:BURN6","N3033":"ATK+12;CD10","N3053":"ATK+6;MAG+6","N3073":"HP+80;EVA3","N3093":"ATK+12;hit:BURN6","N3014":"MAG+12;REGEN1.5","N3034":"HP+120;THORN8","N3054":"MRES+12;MREGEN2","N3074":"ATK+12;hit:FROST8","N3094":"MP+80;MREGEN2","N3012":"MAGP5;MP+80","N3032":"HP+130;EVA4;REGEN1","N3052":"ATK+18;DOUBLE5;hit:FROST10","N3072":"DEF+18;HPP6;BLOCK6","N3092":"DEF+15;HP+130;SPD3","N3015":"EVA5;HP+80;SPD3","N3035":"MAG+14;SPD5;EVA3","N3055":"MAG+16;MP+100;MPCUT10","N3075":"HP+150;DEF+15;EVA3","N3095":"MAG+14;MPEN5;hit:POISON8","N3016":"ATK+14;CRIT3","N3036":"CRIT3;SPD3","N3056":"DEF+8;REGEN1","N3076":"MAG+8;SPD4","N3096":"MAG+12;MREGEN2","N3017":"DEF+12;HP+80","N3037":"SPD4;EVA3","N3057":"ATK+14;hit:POISON8","N3077":"PEN5;MPEN5","N3097":"EVA3;HP+80","N3018":"HP+150;MP+150;MRES+20","N3038":"MAGP8;MPCUT10;MREGEN3","N3058":"DEF+20;MRES+15;HPP6","N3078":"SPD6;EVA5;HP+100","N3098":"ATK+26;PEN8;hit:SILENCE8","N3019":"DEF+22;MRES+16;BLOCK8;hurt:WEAK10","N3039":"DEF+16;HP+150;SPD4;PRED4","N3059":"MAG+16;MP+150;MRES+16;MPCUT8","N3079":"MAG+24;MAGP6;SKILL8;hit:WEAK8","N3099":"DEF+18;HP+150;HPP5;THORN8"};
/* ---------- ① 防具統一 ---------- */
(function(){const KS=['HEAVY','LIGHT','CLOTH'],avg=(L,k)=>{const o=[];for(let i=0;i<100;i++)o.push(Math.round(L.reduce((s,e)=>s+((e.st[k]||[])[i]||0),0)/L.length));return o};
  const grp=p=>KS.map(t=>V6.EQ[p+'_'+t]).filter(Boolean);if(grp('B').length<3||V6.EQ.B_HEAVY.u37)return;
  const bh=avg(grp('B'),'hp');
  for(const p of ['H','B','F']){const L=grp(p),st={def:avg(L,'def'),mres:avg(L,'mres'),hp:p==='B'?bh:bh.map(v=>Math.max(1,Math.round(v*.35)))};
    for(const e of L){e.st={def:st.def.slice(),mres:st.mres.slice(),hp:st.hp.slice()};e.type='防具';e.u37=1}}
  ARMK['防具']='HEAVY';for(const J of V6.JOBEQ)J.armor='防具'})();
{const _cu=canUseType;canUseType=function(k,sl){if(/^[HBF]_/.test(k)&&V6.EQ[k])return !sl||slotsOfType(k).includes(sl);return _cu.apply(this,arguments)}}
{const _ej=eqJobs6;eqJobs6=function(k){if(/^[HBF]_/.test(k)&&V6.EQ[k])return V6.JOBEQ.map(J=>J.job);return _ej.apply(this,arguments)}}
/* ---------- ② 品質倍率、詞條池、小怪品質上限 ---------- */
const Q37=[1,1.08,1.16,1.25,1.35,1.5];Q37.forEach((m,i)=>{if(RAR[i])RAR[i].m=m});if(RAR[5])RAR[5].a=5;
const AFLAT37=new Set(['STR','VIT','INT','AGI','LUK','PATK','MATK','HP','MP','DEF','RES']);
const affPool37=(k,exG)=>V6.AFF.filter(a=>AFLAT37.has(a.id)&&affOk(a,k)&&!exG.has(a.g));
pickAff=function(k,exG){const pool=affPool37(k,exG);if(!pool.length)return null;const tw=pool.reduce((s,a)=>s+a.w,0);let x=Math.random()*tw;for(const a of pool){x-=a.w;if(x<0)return a}return pool[0]};
{const _sp=smPrev6;smPrev6=function(g,tab,ai){const h=_sp.apply(this,arguments);try{if(tab!=='reforge'||!g||!(g.af||[]).length)return h;const i=g.rf!=null?g.rf:Math.min(ai||0,g.af.length-1),exG=new Set(g.af.filter((y,j)=>j!==i).map(y=>AFF6[y.id].g)),pool=affPool37(g.k,exG),tw=pool.reduce((a,b)=>a+b.w,0);
  return h.replace(/<span class="sub">可能出現：[^<]*<\/span>/,`<span class="sub">可能出現：${pool.map(a=>`${a.n} ${+(a.w/tw*100).toFixed(1)}%`).join('、')}</span>`)}catch(e){return h}}}
{const _rr=rollRar6;rollRar6=function(rank){const r=_rr.apply(this,arguments);return (!rank||rank==='N')&&rule246()?Math.min(2,r):r}}
/* ---------- ③ 具名裝：來源倍率、計算等級、專屬數值 ---------- */
const SRC37={E:{a:0,m:1.3},S:{a:0,m:1.4},B:{a:10,m:1},M:{a:15,m:1}};
const stage37=L=>L<5?1:Math.min(100,Math.floor(L/5)*5);
const NMK37={};
function nmKind37(id){if(id in NMK37)return NMK37[id];const x=NAMED3BY[id];let k=null;if(x){if(/^MAIN/.test(x.src))k='M';else{const m=MOB36.find(y=>y.id===x.src);k=m&&SRC37[m.k]?m.k:null}}return NMK37[id]=k}
const EXK37={HP:'hp',MP:'mp',ATK:'atk',MAG:'mag',DEF:'def',MRES:'mres',CRIT:'crit',CD:'cd',EVA:'eva',SPD:'spd',PEN:'pen',MPEN:'mpen',DOUBLE:'double',BLOCK:'block',SKILL:'skill',LS:'ls',MPCUT:'mpcut',REGEN:'regen',MREGEN:'mregen',THORN:'thorn',PRED:'pred',MRED:'mred',HPP:'hpp',ATKP:'atkp',MAGP:'magp'};
const FLATK37=new Set(['hp','mp','atk','mag','def','mres']);
const NMS37={};
function nmSpec37(id){if(id in NMS37)return NMS37[id];const t=NMD37[id];if(!t)return NMS37[id]=null;const o={st:{},pr:[]};
  for(const s of t.split(';')){let m=/^(hit|hurt):([A-Z]+?)(\d+(?:\.\d+)?)$/.exec(s);if(m){o.pr.push({w:m[1],s:m[2],v:+m[3]});continue}m=/^([A-Z]+?)\+?(\d+(?:\.\d+)?)$/.exec(s);if(m&&EXK37[m[1]])o.st[EXK37[m[1]]]=(o.st[EXK37[m[1]]]||0)+(+m[2])}
  return NMS37[id]=o}
function exSt37(g){const sp=g&&g.nm?nmSpec37(g.nm):null,o={};if(!sp)return o;const q=(RAR[g.r]||RAR[0]).m;for(const k in sp.st){const v=sp.st[k]*q;o[k]=FLATK37.has(k)?Math.round(v):Math.round(v*10)/10}return o}
var GBM37=1.3;   /* 全體裝備基礎值倍率：3.0.3 小規模模擬（Lv10 劍士／法師單打鏽蝕守衛）全身普通約 1/10、全身稀有約 1/4 */
{const _gs=gearStat;gearStat=function(g){const s=g&&g.nm?nmKind37(g.nm):null,X=s&&SRC37[s];if(!X){const o=_gs.apply(this,arguments);if(GBM37!==1&&g&&!g.mx36)for(const k in o)o[k]=Math.round(o[k]*GBM37);return o}gfix(g);const e=V6.EQ[g.k],o={};if(!e)return o;
  const L=stage37(g.lv+X.a),m=(RAR[g.r]||RAR[0]).m*ENHM(g.p)*X.m*GBM37;for(const k in e.st){const v=e.st[k][L-1];if(v)o[k]=Math.round(v*m)}return o}}
/* ---------- ④ 小怪稀有裝的小效果 ---------- */
const MAGW37=new Set(['STAFF','WAND','BOOK','HOLY']);
const isArm37=k=>/^[HBF]_/.test(k);
function rollFx37(k,lv){if(Math.random()>=.25)return null;const L=Math.max(1,lv||1),pk=a=>a[Math.floor(Math.random()*a.length)];
  if(Math.random()<.6){const ak=MAGW37.has(k)?'mag':WPN.has(k)?'atk':(Math.random()<.5?'atk':'mag');return Object.assign({},pk([{k:'hp',v:Math.round(4*L)},{k:'mp',v:Math.round(3*L)},{k:ak,v:Math.max(1,Math.round(.5*L))},{k:Math.random()<.5?'def':'mres',v:Math.max(1,Math.round(.6*L))}]))}
  let P;if(k==='SHIELD')P=[{k:'block',v:2},{w:'hurt',s:'WEAK',v:3}];else if(WPN.has(k))P=[{w:'hit',s:MAGW37.has(k)?'BURN':(Math.random()<.5?'POISON':'BLEED'),v:3},{k:'crit',v:1},{k:'ls',v:1}];
  else if(isArm37(k))P=[{k:'regen',v:.5},{k:'mregen',v:.5},{k:Math.random()<.5?'pred':'mred',v:1}];else P=[{k:'eva',v:1},{k:'mpcut',v:3}];
  return Object.assign({},pk(P))}
/* ---------- ⑤ 鑲嵌孔（依來源） ---------- */
let GCTX37=null;   /* 產生具名裝／打造／魔物飾品時的來源：E S B M X（X＝魔物飾品，不開孔、不帶小效果） */
const SOCK37={N:[80,18,2],E:[65,30,5],S:[65,30,5],B:[45,45,10],M:[45,45,10]};
const sockable37=k=>WPN.has(k)||k==='SHIELD'||isArm37(k);
{const _gg=genGear;genGear=function(k,lv,r,exact){const g=_gg.apply(this,arguments);try{if(rule246()&&g){const src=GCTX37||'N';
  if(sockable37(k)&&SOCK37[src]){const T=SOCK37[src],x=Math.random()*100;g.sock=x<T[0]?[]:x<T[0]+T[1]?[null]:[null,null]}else g.sock=[];
  if(!GCTX37&&g.r===2){const f=rollFx37(k,g.lv);if(f)g.fx37=f}}}catch(e){}return g}}
mkNamed36=function(x,rk){GCTX37=nmKind37(x.id)||rk||'E';try{const r=Math.max(1,rollRar6(rk==='E'?'E':'B')),g=genGear(x.k,x.lv,r,1);if(x.set)g.set=x.set;g.nm=x.id;return g}finally{GCTX37=null}};
{const _bx=ACT.bxEx36;if(_bx)ACT.bxEx36=function(){GCTX37='B';try{return _bx.apply(this,arguments)}finally{GCTX37=null}}}
{const _mx=ACT.mxCraft36;if(_mx)ACT.mxCraft36=function(){GCTX37='X';try{return _mx.apply(this,arguments)}finally{GCTX37=null}}}
if(typeof BX36!=='undefined')BX36.n=30;
/* 新角色與轉職的入門裝備（綁定）不開孔、不帶小效果：入門裝不該有，也讓建角不多消耗亂數 */
for(const fnm of ['newGame','advGear6']){const f=window[fnm];if(typeof f!=='function')continue;window[fnm]=function(){const g0=GCTX37;GCTX37='X';try{return f.apply(this,arguments)}finally{GCTX37=g0}}}
/* ---------- 專屬數值、小效果計入屬性 ---------- */
{const _ga=gearAll;gearAll=function(g){const o=_ga.apply(this,arguments);try{const ad=(k,v)=>o[k]=Math.round(((o[k]||0)+v)*100)/100;const X=exSt37(g);for(const k in X)ad(k,X[k]);if(g.fx37&&g.fx37.k)ad(g.fx37.k,g.fx37.v)}catch(e){}return o}}
const THORNMAX37=15;
{const _st=stats;stats=function(){const s=_st.apply(this,arguments);try{if(!s||!S||!S.eq)return s;let t=0;for(const [sl,g] of eqList())t+=exSt37(g).thorn||0;if(t>0){const o=Object.assign({},s);o.THORN=Math.min(THORNMAX37,t);return o}}catch(e){}return s}}
/* ---------- ⑥ 裝備觸發狀態 ---------- */
const STN37={POISON:'中毒',BLEED:'流血',BURN:'灼燒',FROST:'冰凍',SHOCK:'感電',WEAK:'虛弱',ARMOR:'破甲',RESIST:'破魔',SILENCE:'沉默'};
function procs37(){const o={hit:{},hurt:{}};try{for(const [sl,g] of eqList()){const L=[],sp=g.nm?nmSpec37(g.nm):null;if(sp)L.push(...sp.pr);if(g.fx37&&g.fx37.w)L.push(g.fx37);for(const p of L){const m=o[p.w];if(m&&!(m[p.s]>=p.v))m[p.s]=p.v}}}catch(e){}return o}
function proc37(map,tgt,txt){for(const s in map){const boss=tgt.kind==='boss';if(boss&&s==='SILENCE')continue;if(Math.random()*100<map[s]*(boss?.5:1)&&stAdd(tgt,s,{}))blog(`裝備效果：${txt}${tgt.name||'敵人'}陷入${STN37[s]||s}`)}}
{const _pp=pPost7;pPost7=function(){try{if(B&&B.hp>0&&rule246())proc37(procs37().hit,B,'')}catch(e){}return _pp.apply(this,arguments)}}
{const _fh=foeHit6;foeHit6=function(f,k,s,o){const r=_fh.apply(this,arguments);try{if(rule246()&&r&&!r.miss&&!(o&&o.sure)&&S.hp>0&&f&&f.hp>0&&B)proc37(procs37().hurt,f,'反擊，')}catch(e){}return r}}
/* ---------- ⑤ 晶石 ---------- */
const GM37=[['A','戰魂晶石','物攻',{atkp:[2,1]},'w'],['B','魔導晶石','魔攻',{magp:[2,1]},'w'],['C','鷹眼晶石','爆擊',{crit:[1,.5]},'w'],['D','破滅晶石','爆擊傷害',{cd:[4,2]},'w'],
  ['E','血月晶石','吸血',{ls:[1,.5]},'*'],['F','疾風晶石','行動速度',{spd:[1,.5]},'*'],['G','穿透晶石','物理／魔法穿透',{pen:[3,1.5],mpen:[3,1.5]},'w'],['H','護體晶石','最大 HP',{hpp:[4,2]},'a']];
const GMX37={};for(const x of GM37)GMX37[x[0]]=x;
const gmId37=(t,lv)=>'GS'+t+String(lv).padStart(2,'0');
for(const x of GM37)for(let lv=1;lv<=20;lv++){const o={};for(const k in x[3])o[k]=Math.round((x[3][k][0]+x[3][k][1]*(lv-1))*10)/10;const v=o[Object.keys(o)[0]];
  ITEMS[gmId37(x[0],lv)]={n:`${x[1]} Lv${lv}`,d:`鑲嵌：${x[2]} +${v}%`,gem6:o,gem37:{t:x[0],lv},sell:20*lv,mat:1,v6:1}}
const gemFit37=(k,t)=>{const w=(GMX37[t]||[])[4];return w==='*'?sockable37(k):w==='w'?WPN.has(k):w==='a'?(isArm37(k)||k==='SHIELD'):false};
const gemCostM37=lv=>150*lv;
{const _si=ACT.sockIn;ACT.sockIn=function(v){try{const [u,gm]=String(v).split('|'),g=gearBy(+u),X=ITEMS[gm]&&ITEMS[gm].gem37;if(X&&g){if(!gemFit37(g.k,X.t)){toast('這種晶石不能鑲在這個部位');return}
  if((g.sock||[]).some(y=>ITEMS[y]&&ITEMS[y].gem37&&ITEMS[y].gem37.t===X.t)){toast('同一件裝備不能鑲兩顆同種晶石');return}}}catch(e){return}return _si.apply(this,arguments)}}
ACT.gemMerge37=function(id){const X=ITEMS[id]&&ITEMS[id].gem37;if(!X||X.lv>=20)return;const c=gemCostM37(X.lv);if((S.items[id]||0)<3||S.gold<c)return;addItem(id,-3);S.gold-=c;const n=gmId37(X.t,X.lv+1);addItem(n,1);toast(`合成出 ${ITEMS[n].n}`);try{SFX.buff()}catch(e){}save();drawModal()};
function gemSec37(g){const own=Object.keys(S.items||{}).filter(id=>ITEMS[id]&&ITEMS[id].gem37&&S.items[id]>0).sort();
  const rows=own.map(id=>{const X=ITEMS[id].gem37,fit=g&&gemFit37(g.k,X.t)&&(g.sock||[]).includes(null)&&!(g.sock||[]).some(y=>ITEMS[y]&&ITEMS[y].gem37&&ITEMS[y].gem37.t===X.t),c=gemCostM37(X.lv);
    return `<div class="row"><span class="grow">${ITEMS[id].n}　<small class="sub">${ITEMS[id].d.replace('鑲嵌：','')}　持有 ${S.items[id]}</small></span>${fit?`<button class="btn sm pri" data-a="sockIn" data-v="${g.u}|${id}">鑲上</button>`:''}${X.lv<20?`<button class="btn sm" data-a="gemMerge37" data-v="${id}" ${S.items[id]>=3&&S.gold>=c?'':'disabled'}>3 合 1（${c} G）</button>`:''}</div>`}).join('');
  return `<div class="gsec"><b>晶石</b>${rows||'<span class="sub">還沒有晶石。精英、稀有魔物與首領會掉落。</span>'}<span class="sub">攻擊類（戰魂、魔導、鷹眼、破滅、穿透）只能鑲武器；護體只能鑲防具和盾；血月、疾風都可以。同一件裝備不能鑲兩顆同種晶石。3 顆同種同級合成高 1 級，最高 20 級。</span></div>`}
{const _sm=MV.smith;MV.smith=function(){const o=_sm.apply(this,arguments);try{if(SMTAB==='sock'&&o&&typeof o.b==='string'){const g=gearBy(SMSEL);o.b=o.b.replace('稀有 1 孔、傳說以上 2 孔','這件沒有鑲嵌孔（孔數在掉落時決定，最多 2 孔）').replace('<b>寶石</b>','<b>基礎晶石</b>')+gemSec37(g)}}catch(e){}return o}}
/* 晶石掉落：精英 15%、稀有怪 40%、區域首領 50%、大區首領必掉 1～2 顆；等級＝地區（晨風村外 1 級） */
{const _sp=spoil;spoil=function(){let k=null,z=0;try{if(B&&!B.spoiled&&rule246()){const m=MOB36.find(y=>y.id===B.id);if(m&&m.k!=='N'){k=m.k;z=m.r||0}else if(B.kind==='boss'){const i=AREAS.findIndex(a=>a.boss===B.id);if(i>=0){k='M';z=i}}}}catch(e){}
  const r=_sp.apply(this,arguments);
  try{if(k&&!(B&&B.spoiled&&B.fpart>0&&Math.max(0,B.max-Math.max(0,B.hp)-(B.fpart||0))<B.max*.1)){const n=k==='M'?1+(Math.random()<.5?1:0):(Math.random()<({E:.15,S:.4,B:.5}[k]||0)?1:0);
    for(let i=0;i<n;i++){const t=GM37[Math.floor(Math.random()*GM37.length)][0],id=gmId37(t,Math.min(20,z+1));addItem(id,1);blog(`◆ 掉落晶石 ${ITEMS[id].n}`);try{RUN&&RUN.loot&&RUN.loot.items.push(ITEMS[id].n)}catch(e){}}}}catch(e){}return r}}
/* ---------- 顯示 ---------- */
Object.assign(STATN,{thorn:'反傷',regen:'每回合回復 HP',mregen:'每回合回復 MP',pred:'物理減傷',mred:'魔法減傷',ls:'吸血',spd:'行動速度',double:'連擊',block:'格擋',skill:'技能傷害',eva:'迴避',crit:'爆擊',cd:'爆擊傷害',pen:'物理穿透',mpen:'魔法穿透',hpp:'HP',atkp:'物攻',magp:'魔攻'});PCT.add('thorn');
const fmt37=(k,v)=>k==='mpcut'?`技能 MP 消耗 −${v}%`:fmt(k,v);
const prTxt37=p=>`${p.w==='hit'?'攻擊時':'受到攻擊時'} ${p.v}% 使${p.w==='hit'?'敵人':'攻擊者'}${STN37[p.s]||p.s}${p.s==='SILENCE'?'（對首領無效）':'（對首領機率減半）'}`;
function exTxt37(g){const sp=g&&g.nm?nmSpec37(g.nm):null;if(!sp)return [];const X=exSt37(g);return [...Object.keys(X).map(k=>fmt37(k,X[k])),...sp.pr.map(prTxt37)]}
const fxTxt37=f=>!f?'':f.w?prTxt37(f):fmt37(f.k,f.v);
{const _ei=eqInfo6;eqInfo6=function(g,mk){let h=_ei.apply(this,arguments);try{const ex=exTxt37(g);if(ex.length)h+=`<div class="gsec"><b class="c3">專屬數值</b><span class="sub">${ex.join('、')}</span><span class="sub">品質越高數字越大（目前 ×${(RAR[g.r]||RAR[0]).m}）</span></div>`;
  if(g&&g.fx37)h+=`<div class="gsec"><b class="c2">小效果</b><span class="sub">${fxTxt37(g.fx37)}</span></div>`;const s=g&&g.nm?nmKind37(g.nm):null;
  if(s&&SRC37[s])h+=`<div class="gsec"><span class="sub">${{E:'精英',S:'稀有魔物',B:'區域首領',M:'大區首領'}[s]}裝備：${SRC37[s].a?`數值以 Lv.${stage37(g.lv+SRC37[s].a)} 計算`:`數值 ×${SRC37[s].m}`}</span></div>`}catch(e){}return h}}
/* 打造清單與圖鑑：顯示專屬數值，移除舊的「對種族減傷」說明（從未生效） */
for(const x of NM36){const sp=nmSpec37(x.id);x.fx={txt:sp?[...Object.keys(sp.st).map(k=>fmt37(k,sp.st[k])),...sp.pr.map(p=>`${p.w==='hit'?'攻擊時':'受擊時'}${p.v}%${STN37[p.s]||p.s}`)].join('、'):''}}
