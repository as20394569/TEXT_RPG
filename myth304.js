/* 3.0.4 裝備跨度規則：一件裝備不可撐 10～20 級。
   ① 具名裝的專屬數值／專屬觸發、神話效果：角色等級超過「裝備原始等級＋5」就暫停（裝備本身不刪不改，回到範圍內自動恢復）。
      原始等級＝升階前的等級（g.lv0），升階只更新基礎數值，不會延長專屬效果。
   ② 升階上限改為原始等級＋5（一階），神話裝備不能升階。
   小規模驗證：同部位、同品質的後續具名裝比較，各來源 90% 分位跨度由 10～30 級降到約 4 級。 */
const EXWIN37=5;
const exBase37=g=>g?(g.lv0!=null?g.lv0:g.lv):0;
function exAct37(g){return !!g&&(typeof rule246!=='function'||!rule246()||!S||S.lv<=exBase37(g)+EXWIN37)}
function mythAct37(g){return !!(g&&g.my)&&exAct37(g)}
mythOn6=function(){const out=[];for(const [sl,g] of eqList())if(mythAct37(g)&&!out.includes(g.my)&&out.length<2)out.push(g.my);return out};
{const _ex=exSt37;exSt37=function(g){if(g&&g.nm&&!exAct37(g))return {};return _ex(g)}}
procs37=function(){const o={hit:{},hurt:{}};try{for(const [sl,g] of eqList()){const L=[],sp=g.nm&&exAct37(g)?nmSpec37(g.nm):null;if(sp)L.push(...sp.pr);if(g.fx37&&g.fx37.w)L.push(g.fx37);for(const p of L){const m=o[p.w];if(m&&!(m[p.s]>=p.v))m[p.s]=p.v}}}catch(e){}return o};
{const _es=eqScore6;eqScore6=function(eq){const off=[];for(const sl of SL6){const g=eq&&eq[sl];if(g&&g.my&&!mythAct37(g)){off.push([g,g.my]);g.my=null}}try{return _es(eq)}finally{for(const [g,m] of off)g.my=m}}}
{const _gp=gearPower;gearPower=function(g){if(g&&g.my&&!mythAct37(g)){const m=g.my;g.my=null;try{return _gp(g)}finally{g.my=m}}return _gp(g)}}
upTo37=function(g){if(!g||g.st||g.r<2||g.my)return 0;return Math.min(gTier6(S.lv),gTier6(exBase37(g)+EXWIN37))};
{const _mg=MV.gear;MV.gear=function(u){const r=_mg.apply(this,arguments);try{const g=gearBy(u);if(r&&r.b&&g&&(g.my||g.nm)){const on=exAct37(g),cap=exBase37(g)+EXWIN37;
  const note=on?`<p class="sub">◆ 專屬效果${g.my?'與神話效果':''}到角色 Lv.${cap} 為止；之後暫停（升階不延長）${g.my?'；神話裝備不能升階':''}</p>`:`<p class="sub" style="color:#e8794a">◆ 專屬效果${g.my?'與神話效果':''}已暫停：角色超過 Lv.${cap}</p>`;
  r.b=r.b.replace('<div class="row wrap">',note+'<div class="row wrap">')}}catch(e){}return r}}
{const _sm=MV.smith;MV.smith=function(){const o=_sm.apply(this,arguments);try{if(o&&typeof o.b==='string')o.b=o.b.replace('但每件最多比原本等級高 10 級。','但每件最多比原本等級高 5 級（一階）；神話裝備不能升階；具名裝的專屬數值只到原始等級＋5，升階不延長。')}catch(e){}return o}}
