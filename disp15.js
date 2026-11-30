/* v22.3 顯示設定（每台裝置各自保存在 localStorage 'ao_disp'）
   只改畫面：CSS 變數、body class、#app／左右欄的 zoom、特效倍率 window.FXK。
   不寫入 S、不經過 ACT（不進線上操作紀錄／重播）、不送伺服器。 */
(function(){
const KEYD='ao_disp';
const DEF={ui:100,hero:'m',mob:'m',fx:'m',log:'full',pc:'std'};
const OPT={ui:[[80,'80%'],[90,'90%'],[100,'100%'],[110,'110%'],[125,'125%']],hero:[['s','小'],['m','中'],['l','大']],mob:[['s','小'],['m','中'],['l','大']],fx:[['s','小'],['m','中'],['l','大']],
  log:[['compact','精簡'],['full','完整'],['hide','隱藏']],pc:[['compact','緊湊'],['std','標準'],['wide','寬螢幕']]};
const NAME={ui:'介面縮放',hero:'主角圖大小',mob:'怪物圖大小',fx:'戰鬥特效大小',log:'戰鬥紀錄',pc:'電腦版版面'};
const K3={s:.82,m:1,l:1.22},FX3={s:.75,m:1,l:1.3};
function load(){let o={};try{o=JSON.parse(localStorage.getItem(KEYD)||'{}')||{}}catch(e){o={}}const d=Object.assign({},DEF);
  for(const k in DEF){if(o[k]!=null&&OPT[k].some(x=>String(x[0])===String(o[k])))d[k]=k==='ui'?+o[k]:o[k]}return d}
let D=load();window.DISP=D;
function apply(){try{const r=document.documentElement.style,b=document.body;if(!b)return;const z=D.ui/100;
  r.setProperty('--uis',z);r.setProperty('--heroK',K3[D.hero]);r.setProperty('--mobK',K3[D.mob]);r.setProperty('--fxK',FX3[D.fx]);window.FXK=FX3[D.fx];
  for(const k of ['compact','full','hide'])b.classList.toggle('lg-'+k,D.log===k);
  for(const k of ['compact','std','wide'])b.classList.toggle('pcl-'+k,D.pc===k);
  b.classList.toggle('uis-big',z>1.05);
  for(const id of ['app','pcL','pcR']){const e=document.getElementById(id);if(e)e.style.zoom=z===1?'':String(z)}}catch(e){}}
window.dispApply=apply;
function save(){try{localStorage.setItem(KEYD,JSON.stringify(D))}catch(e){}}
function set(k,v){if(k==='reset'){D=Object.assign({},DEF)}else if(OPT[k]){const o=OPT[k].find(x=>String(x[0])===String(v));if(!o)return;D[k]=o[0]}else return;
  window.DISP=D;save();apply();try{if(typeof pcLayout==='function')pcLayout(true)}catch(e){}
  try{if(typeof drawModal==='function')drawModal()}catch(e){}try{if(typeof pcDraw==='function')pcDraw()}catch(e){}}
window.dispSet=set;
function panel(){return `<div class="panel dsp" id="dispset"><h3>顯示設定</h3><p class="sub">只影響這台裝置的畫面，不影響角色資料與戰鬥結果。</p>
  ${Object.keys(OPT).map(k=>`<div class="dsr"><span>${NAME[k]}</span><div class="seg2">${OPT[k].map(([v,n])=>`<button type="button" class="${String(D[k])===String(v)?'on':''}" data-disp="${k}" data-v="${v}">${n}</button>`).join('')}</div></div>`).join('')}
  <button type="button" class="btn" data-disp="reset">恢復預設顯示設定</button></div>`}
/* 設定頁加入「顯示設定」區塊 */
if(typeof MV!=='undefined'&&MV.settings){const _s=MV.settings;MV.settings=function(){const o=_s.apply(this,arguments);try{o.b=panel()+o.b}catch(e){}return o}}
/* 自己的點擊處理（捕獲階段攔下，不經過 ACT，也就不會被記進線上操作紀錄） */
document.addEventListener('click',e=>{const t=e.target&&e.target.closest&&e.target.closest('[data-disp]');if(!t)return;e.stopPropagation();e.preventDefault();set(t.dataset.disp,t.dataset.v)},true);
/* 目前分頁給 CSS 用（電腦版背包雙欄） */
if(typeof render==='function'){const _r=render;render=function(){const x=_r.apply(this,arguments);try{document.body.dataset.tab=typeof TAB!=='undefined'?TAB:''}catch(e){}return x}}
/* 電腦版：戰鬥紀錄同步到右欄 */
let LG='';setInterval(()=>{try{if(!document.body.classList.contains('pc')||document.body.classList.contains('lg-hide'))return;const src=document.getElementById('blogi'),dst=document.getElementById('pcblogi');
  if(!src){if(dst&&typeof B!=='undefined'&&!B&&typeof pcDraw==='function'){pcDraw()}return}
  if(!dst){if(typeof pcDraw==='function')pcDraw();return}
  const h=src.innerHTML;if(h!==LG||dst.innerHTML!==h){LG=h;dst.innerHTML=h;dst.scrollTop=dst.scrollHeight}}catch(e){}},300);
apply();
})();
/* 冒險頁分頁切換（主線區域／挑戰／刷裝備／掛機）：純顯示，不走 ACT、不進操作紀錄 */
(function(){try{if(window.__AUTHW)return;document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-advt]');if(!b)return;e.preventDefault();e.stopPropagation();
  const k=b.dataset.advt;try{ADVT=k}catch(_){window.ADVT=k}
  document.querySelectorAll('.advtabs [data-advt]').forEach(x=>x.classList.toggle('on',x.dataset.advt===k));
  document.querySelectorAll('.advsec').forEach(x=>{x.hidden=x.dataset.sec!==k});const m=document.getElementById('main');if(m)m.scrollTop=0},true)}catch(e){}})();
/* App 內建瀏覽器提示（LINE、Facebook、Instagram、Messenger、微信等）：這類瀏覽器無法完成 Google 登入。
   每台裝置只顯示一次（localStorage ao_iab），純提示、不影響遊戲資料；伺服器重播環境不顯示 */
(function(){'use strict';
try{if(window.__AUTHW)return;const ua=navigator.userAgent||'';
  const iab=/\bLine\/|FBAN|FBAV|FB_IAB|Instagram|Messenger|MicroMessenger|KAKAOTALK|Twitter|; wv\)/i.test(ua);
  if(!iab)return;try{if(localStorage.getItem('ao_iab'))return;localStorage.setItem('ao_iab','1')}catch(e){}
  const url=location.origin+location.pathname,and=/Android/i.test(ua),line=/\bLine\//i.test(ua);
  const open=line?url+'?openExternalBrowser=1':and?'intent://'+location.host+location.pathname+'#Intent;scheme=https;package=com.android.chrome;end':'';
  const show=()=>{const d=document.createElement('div');d.id='iabtip';
    d.style.cssText='position:fixed;left:0;right:0;top:0;z-index:99999;background:#1c2233;color:#fff;border-bottom:2px solid #d9ae4c;padding:calc(10px + env(safe-area-inset-top,0px)) 12px 10px;font-size:14px;line-height:1.5;box-shadow:0 4px 14px rgba(0,0,0,.5)';
    d.innerHTML='<b style="color:#f3d27a">請改用 Chrome 或手機瀏覽器開啟</b><br>目前是 App 內建瀏覽器，Google 登入可能出現空白畫面。<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">'+
      (open?'<a id="iabopen" href="'+open+'" style="flex:1 1 40%;text-align:center;background:#d9ae4c;color:#1c2233;font-weight:800;padding:8px 6px;border-radius:8px;text-decoration:none">用瀏覽器開啟</a>':'')+
      '<button id="iabcopy" style="flex:1 1 40%;background:#2c3550;color:#fff;border:1px solid #d9ae4c;padding:8px 6px;border-radius:8px;font:inherit">複製網址</button>'+
      '<button id="iabx" style="flex:0 0 auto;background:none;color:#fff;border:1px solid #666;padding:8px 12px;border-radius:8px;font:inherit">知道了</button></div>';
    document.body.appendChild(d);
    d.querySelector('#iabx').onclick=()=>d.remove();
    d.querySelector('#iabcopy').onclick=async e=>{let ok=false;try{await navigator.clipboard.writeText(url);ok=true}catch(_){try{const t=document.createElement('textarea');t.value=url;document.body.appendChild(t);t.select();ok=document.execCommand('copy');t.remove()}catch(__){}}
      e.target.textContent=ok?'已複製，請貼到 Chrome':url}};
  if(document.body)show();else document.addEventListener('DOMContentLoaded',show)}catch(e){}})();
