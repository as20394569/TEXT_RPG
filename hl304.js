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
