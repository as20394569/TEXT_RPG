/* ====== 3.2.3 小遊戲演出：釣到魚時跳出漁獲卡（稀有度光、尺寸、新紀錄／金冠）
   只改畫面：攔截原本的提示文字來取得尺寸；不寫存檔、不用遊戲亂數、用原生計時器。必須在 auth10.js 之前載入。 ====== */
(function(){try{const st=document.createElement('style');st.textContent=`
#catch32{position:fixed;inset:0;z-index:9000;display:flex;align-items:center;justify-content:center;background:rgba(0,10,20,.6);animation:lvIn .2s ease-out;cursor:pointer}
#catch32 .cd{position:relative;width:250px;padding:16px 16px 12px;border-radius:16px;text-align:center;color:#eef6ff;background:linear-gradient(180deg,#123049,#0a1a2a);border:2px solid var(--rc);box-shadow:0 0 28px var(--rc);animation:lvPop .45s cubic-bezier(.2,1.6,.4,1)}
#catch32 .hd{font-size:13px;letter-spacing:.3em;color:var(--rc)}#catch32 .nm{font-size:22px;font-weight:900;margin:4px 0 2px;color:#fff;text-shadow:0 0 10px var(--rc)}
#catch32 .cm{font-size:15px;color:#cfe6ff}#catch32 .cm b{font-size:24px;color:#fff}#catch32 .tg{display:inline-block;margin:6px 3px 0;padding:2px 8px;border-radius:10px;font-size:12px;font-weight:700;background:var(--rc);color:#111}
#catch32 svg{width:150px;height:76px;filter:drop-shadow(0 0 10px var(--rc));animation:cFlop 1.1s ease-in-out infinite}
#catch32 .sp{position:absolute;inset:0;pointer-events:none;background:radial-gradient(circle at 50% 38%,var(--rc) 0,transparent 55%);opacity:.25;border-radius:16px}
@keyframes cFlop{0%,100%{transform:rotate(-6deg)}50%{transform:rotate(6deg) translateY(-3px)}}
@keyframes lvIn{from{opacity:0}to{opacity:1}}@keyframes lvPop{0%{transform:scale(.3);opacity:0}100%{transform:scale(1);opacity:1}}`;document.head.appendChild(st)}catch(e){}})();
const LF_ST32=window.setTimeout.bind(window);
function lifeQuiet32(){try{if(typeof AUTH!=='undefined'&&(AUTH.replay||AUTH.booting||AUTH.worker||(AUTH.pr&&AUTH.pr.rec)))return true}catch(e){}return !document.body||window.__AUTHW}
const RCOL32=['#cfd6e6','#7dffb5','#6ab8ff','#c99aff','#ffd76a','#ffb347'];
function catchShow32(o){if(lifeQuiet32())return;const old=document.getElementById('catch32');if(old)old.remove();const c=RCOL32[o.i]||'#fff';
  const d=document.createElement('div');d.id='catch32';d.style.setProperty('--rc',c);
  d.innerHTML=`<div class="cd"><div class="sp"></div><div class="hd">${o.lord?'水域之主':'釣到了'}</div>
   ${o.id&&typeof ARTSET!=='undefined'&&ARTSET&&ARTSET.has('item_'+o.id)?`<img src="art/item_${o.id}.webp" alt="" style="width:120px;height:120px;object-fit:contain;filter:${o.sh?'hue-rotate(150deg) saturate(1.5) ':''}drop-shadow(0 0 10px var(--rc));animation:cFlop 1.1s ease-in-out infinite">`:`<svg viewBox="-20 -12 40 24"><path d="M-14 0 Q -4 -8 8 -3.5 Q 13 0 8 3.5 Q -4 8 -14 0 Z" fill="${c}"/><path d="M8 0 L16 -7 L14.5 0 L16 7 Z" fill="${c}" opacity=".85"/><circle cx="-9" cy="-1.2" r="1.3" fill="#123"/><path d="M-2 -5 Q 2 0 -2 5" stroke="rgba(0,0,0,.25)" fill="none" stroke-width=".8"/></svg>`}
   <div class="nm">${esc(o.n)}</div><div class="cm"><b>${o.cm}</b> cm　<span style="color:${c}">${esc(o.r)}</span></div>
   ${o.sh?'<span class="tg">✨ 異色</span>':''}${o.nw?'<span class="tg">新紀錄</span>':''}${o.gold?'<span class="tg">金冠</span>':''}<div style="margin-top:8px;font-size:11px;color:#7f97ad">點一下關閉</div></div>`;
  d.onclick=()=>d.remove();document.body.appendChild(d);LF_ST32(()=>{if(d.isConnected)d.remove()},2600)}
{const _fe=fishEnd37;fishEnd37=function(f,ok){if(!ok||!f||lifeQuiet32())return _fe.apply(this,arguments);let msg='';const _t=toast;toast=function(m){msg=String(m);return _t.apply(this,arguments)};
  let r;try{r=_fe.apply(this,arguments)}finally{toast=_t}
  try{const st=typeof fSt37==='function'?fSt37():fishSt37(),lc=st.lc,m=/（(\d+) cm）/.exec(msg);if(lc||m){const id=lc?lc.id:fid37(f),cm=lc?lc.cm:+m[1],it=ITEMS[id];let base=0;try{base=typeof fBaseS37==='function'?fBaseS37(f.a,f.sp!=null?f.sp:f.i):fBase37(f.a,f.i)}catch(e){}
    const lord=f.i===5,n=lord&&typeof FLORD37!=='undefined'?FLORD37[f.a]:(it?it.n:'');const rn=lord?'水域之主':(typeof FT37!=='undefined'&&FT37[f.i]?FT37[f.i][0]:'');
    catchShow32({id,i:f.i,n,cm,r:rn,lord,sh:!!(lc&&lc.sh),nw:/新紀錄/.test(msg),gold:base>0&&cm>=Math.round(base*1.25)})}}catch(e){}return r}}

/* 魚種圖鑑：有圖就在名字前面放小圖 */
{const _mv=MV.fish37;MV.fish37=function(){const o=_mv.apply(this,arguments);try{if(typeof ARTSET!=='undefined'&&ARTSET&&ARTSET.size&&o&&typeof o.b==='string'){const L=typeof FW37!=='undefined'?FW37:[];
  o.b=o.b.replace(/(<b class="(?:c\d)">)([^<？]+)(<\/b>)/g,(m,a,n,c)=>{for(let aa=0;aa<L.length;aa++){const ns=[...L[aa][1],(typeof FLORD37!=='undefined'?FLORD37[aa]:'')];const i=ns.indexOf(n);if(i>=0){const id='FS'+aa+(i+1);if(ARTSET.has('item_'+id))return `<img src="art/item_${id}.webp" alt="" style="width:1.6em;height:1.6em;object-fit:contain;vertical-align:-.45em;margin-right:3px">`+a+n+c}}return m})}}catch(e){}return o}}
