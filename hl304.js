/* ====== 3.0.4 後期內容密度（Lv51～100） ======
   盤點：主線、委託、具名裝、套裝、岔路、釣魚水域、挖寶、霧之裂隙都有照地區（等級）成長；
   缺口：①每日／每週任務的金幣固定（Lv1 和 Lv90 一樣 800 G），後期幾乎沒感覺；②農田到後期沒有跟得上的產出。
   ①每日／每週金幣依目前所在等級帶放大：每 10 級 +25%（Lv91～100 為 ×3.25）。
   ②新作物「星輝花」：通關第 5 地區後可種，12 小時，收成目前地區的強化石；種子費用跟地區成長。 */
const hlMul37=()=>{try{return rule246()?1+.25*Math.max(0,zoneOf(S.lv)):1}catch(e){return 1}};
for(const L of [DAILY,WEEKLY])for(const d of L){if(!d||!d.rw||!d.rw.gold)continue;const g0=d.rw.gold,rw=Object.assign({},d.rw);delete rw.gold;
  Object.defineProperty(rw,'gold',{get:()=>Math.round(g0*hlMul37()/10)*10,enumerable:true,configurable:true});d.rw=rw}
try{CROP37.push({n:'星輝花',z:5,k:0,min:720,g:100,lv:10,zmin:5})}catch(e){}
{const _fp=ACT.farmPlant37;ACT.farmPlant37=function(v){try{const F=farm37(),c=CROP37[F.sel||0];if(c&&c.zmin&&farmZ37()<c.zmin){toast(`通關第 ${c.zmin} 地區後才能種${c.n}`);return}}catch(e){}return _fp.apply(this,arguments)}}
/* ③防止高等級回低等級地區刷「跟目前等級成長」的獎勵：
   魔物比自己低 15 級以上 → 不給霧晶碎片、誓約徽章、每週貢獻點（掉寶、經驗照舊，經驗本來就有等級差遞減）。
   委託所在地區上限比自己低 10 級以上 → 勢力徽記只給 1/4（聲望照給，階級不受影響）。 */
const lowLv37=()=>{try{return rule246()&&B&&B.lv!=null&&B.lv<S.lv-15}catch(e){return false}};
{const _sp=spoil;spoil=function(){try{if(lowLv37()&&!B.spoiled){if(B.mist37&&!B.mistDone37){B.mistDone37=1;blog('🌀 等級差太大，這隻霧化魔物不掉霧晶碎片')}B.vowDone37=1;B.gwDone37=1}}catch(e){}return _sp.apply(this,arguments)}}
{const _rw=q6Rw;q6Rw=function(q,doit){if(!doit)return _rw.apply(this,arguments);let b={};try{b=Object.assign({},S.tok37||{})}catch(e){}const t=_rw.apply(this,arguments);
  try{const Z=ZN6[q.r!=null?q.r:0];if(rule246()&&Z&&Z.hi<S.lv-10&&S.tok37)for(const f in S.tok37){const d=(S.tok37[f]||0)-(b[f]||0);if(d>0)S.tok37[f]=(b[f]||0)+Math.max(1,Math.round(d/4))}}catch(e){}return t}}
/* ④世界首領：打倒時另給參與獎勵（金幣依世界首領等級、霧晶碎片×3）；比自己低 15 級以上不給。 */
{const _sp=spoil;spoil=function(){let wb=null;try{if(B&&B.wb36&&!B.spoiled&&!B.wbRw37)wb={r:WB36.find(x=>'zwwb'+'abcdefghij'[x[1]]===B.id),low:lowLv37()}}catch(e){}const r=_sp.apply(this,arguments);
  try{if(wb&&wb.r&&B&&!B.wbRw37){B.wbRw37=1;if(!wb.low){const g=500*(wb.r[1]+1);S.gold+=g;addItem('MS37',3);blog(`⚔ 世界首領參與獎勵：${g} G、霧晶碎片×3`)}}}catch(e){}return r}}
