/* ====== 3.1.7 新系統圖示：料理、食材、遺物、傳說遺物、誓約封印、公會勳章 ======
   有圖就用圖（art/list.json 裡有這個檔名），沒有就維持原本的 emoji。只改畫面。 */
const ART317=[];
const aimg317=(k,em)=>`<img src="art/${k}.webp" alt="${em}" style="width:1.2em;height:1.2em;object-fit:contain;vertical-align:-.25em">`;
function art317Apply(){if(typeof ARTSET==='undefined'||!ARTSET||art317Apply.done)return;art317Apply.done=1;const has=k=>ARTSET.has(k);
  try{KICO37.forEach((e,i)=>{if(has('ing_'+i))KICO37[i]=aimg317('ing_'+i,e)})}catch(e){}
  try{KRCP37.forEach((r,i)=>{if(has('dish_'+i))r[1]=aimg317('dish_'+i,r[1])})}catch(e){}
  try{RLE37.forEach((e,j)=>{const a=Math.floor(j/5),i=j%5;if(has(`relic_${a}_${i}`))RLE37[j]=aimg317(`relic_${a}_${i}`,e)})}catch(e){}
  try{LGE37.forEach((e,a)=>{if(has('legend_'+a))LGE37[a]=aimg317('legend_'+a,e)})}catch(e){}
  try{for(const k in VICO37)if(has('seal_'+k))VICO37[k]=aimg317('seal_'+k,VICO37[k])}catch(e){}
  try{for(const q of NST)if(/^(bpet|karl|joe|mark)\d$/.test(q.id)&&has('side_'+q.id))q.key='side_'+q.id}catch(e){}
  try{GRK37.forEach((x,i)=>{if(has('rank_'+i))GRKI37[i]=aimg317('rank_'+i,x[2])})}catch(e){}}
const GRKI37=GRK37.map(x=>x[2]);
{const _r=render;render=function(){art317Apply();return _r.apply(this,arguments)}}
{const _d=drawModal;drawModal=function(){art317Apply();return _d.apply(this,arguments)}}
