/* ====== 3.2.7 挖寶互動：泥土質感的大格子、剛挖開的格子會噴土、距離用顏色＋雷達圈顯示、
   石碑提示的那一列／行會發光、踩到陷阱畫面震一下、挖到寶箱跳出寶箱卡。只改畫面（D.li 在 ACT 裡記錄剛挖的格子）。 ====== */
(function(){try{const st=document.createElement('style');st.textContent=`
.dg32{display:grid;gap:5px;width:100%;max-width:360px;margin:6px auto;padding:9px;border-radius:14px;background:linear-gradient(#5a3d22,#3b2714);box-shadow:inset 0 0 14px rgba(0,0,0,.6)}
.dg32 .c{aspect-ratio:1;border-radius:8px;position:relative;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;overflow:hidden}
.dg32 button.c{border:1px solid #2e1d0d;cursor:pointer;background:radial-gradient(circle at 30% 28%,rgba(255,255,255,.12) 0 6%,transparent 7%),radial-gradient(circle at 70% 64%,rgba(0,0,0,.18) 0 5%,transparent 6%),radial-gradient(circle at 46% 80%,rgba(255,255,255,.08) 0 4%,transparent 5%),linear-gradient(160deg,#9b7446,#6e4f2c);box-shadow:inset 0 -4px 0 rgba(0,0,0,.25);transition:transform .08s}
.dg32 button.c:active{transform:scale(.92)}
.dg32 button.c.hl{box-shadow:inset 0 0 0 2px #ffd76a,0 0 8px rgba(255,215,106,.7)}
.dg32 button.c.ht::after{content:'✨';font-size:16px}
.dg32 .c.d{color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.7);box-shadow:inset 0 3px 8px rgba(0,0,0,.55)}
.dg32 .c.d i{position:absolute;inset:18%;border-radius:50%;border:2px solid rgba(255,255,255,.55);animation:dgR 1.6s ease-out infinite}
.dg32 .c.new{animation:dgPop .35s ease-out}
.dg32 .c.new::before{content:'';position:absolute;inset:-30%;background:radial-gradient(circle,#8a6238 0 18%,transparent 19%),radial-gradient(circle at 20% 30%,#7a5430 0 8%,transparent 9%),radial-gradient(circle at 80% 25%,#6b4a2a 0 7%,transparent 8%),radial-gradient(circle at 75% 80%,#8a6238 0 9%,transparent 10%),radial-gradient(circle at 25% 78%,#6b4a2a 0 7%,transparent 8%);animation:dgDirt .5s ease-out forwards;pointer-events:none}
.dg32 .c.ic{font-size:24px;background:#24170b}
@keyframes dgR{0%{transform:scale(.4);opacity:.9}100%{transform:scale(1.25);opacity:0}}
@keyframes dgPop{0%{transform:scale(.7)}60%{transform:scale(1.08)}100%{transform:scale(1)}}
@keyframes dgDirt{0%{transform:scale(.3);opacity:1}100%{transform:scale(1.4);opacity:0}}
@keyframes dgShake{0%,100%{transform:translateX(0)}20%{transform:translateX(-7px)}40%{transform:translateX(6px)}60%{transform:translateX(-4px)}80%{transform:translateX(3px)}}
#modal.dgsh .mbox,#modal.dgsh>div{animation:dgShake .35s}`;document.head.appendChild(st)}catch(e){}})();
const DG_ST32=window.setTimeout.bind(window);
/* 石碑文字 → 發光的列或行 */
function dgLine32(D){try{const m=/第 (\d+) (列|行)/.exec(D.rnT||'');if(!m)return null;return {row:m[2]==='列',n:+m[1]-1}}catch(e){return null}}
function dgGrid32(D){const W=DIG37.w,N=W*DIG37.h,band=['','#e0483b','#f08a2c','#d6b13c','#5f8fb3'],L=dgLine32(D);
  return `<div class="dg32" style="grid-template-columns:repeat(${W},1fr)">${[...Array(N).keys()].map(i=>{const d=D.dug[i],nw=i===D.li?' new':'';
    if(d==null){const h=(D.hint||[]).includes(i),hl=L&&(L.row?Math.floor(i/W)===L.n:i%W===L.n);return `<button class="c${h?' ht':''}${hl?' hl':''}" data-a="dig37" data-v="${i}" ${D.done?'disabled':''}></button>`}
    const ico=d==='T'?'💰':d==='X'?'💥':d==='R'||d==='C'?'🗿':'';if(ico)return `<div class="c ic${nw}">${ico}</div>`;
    return `<div class="c d${nw}" style="background:${band[d]||'#333'}">${d<=2?'<i></i>':''}${BANDN37[d]}</div>`}).join('')}</div>`}
{const _mv=MV.dig37;MV.dig37=function(){const o=_mv.apply(this,arguments);try{const D=S.dig37;if(D&&o&&typeof o.b==='string'&&(typeof DGT37==='undefined'||DGT37==='dig'))
  o.b=o.b.replace(/<div style="display:grid;grid-template-columns:repeat\(\d+,1fr\);gap:4px;max-width:340px[^"]*">(?:<button[^>]*>[^<]*<\/button>|<div[^>]*>[^<]*<\/div>)*<\/div>/,dgGrid32(D))}catch(e){}return o}}
/* 剛挖的格子、陷阱震動、寶箱卡 */
{const _d=ACT.dig37;ACT.dig37=function(v){const D0=S.dig37,was=D0&&D0.done,i=+v;const r=_d.apply(this,arguments);try{const D=S.dig37;if(D&&D.dug&&D.dug[i]!=null){D.li=i;
  if(typeof lifeQuiet32==='function'&&lifeQuiet32())return r;
  if(D.dug[i]==='X'){const m=document.getElementById('modal');if(m){m.classList.remove('dgsh');void m.offsetWidth;m.classList.add('dgsh');DG_ST32(()=>m.classList.remove('dgsh'),400)}}
  if(!was&&D.done===1){DG_ST32(()=>{try{const old=document.getElementById('catch32');if(old)old.remove();const d=document.createElement('div');d.id='catch32';d.style.setProperty('--rc','#ffd76a');
    d.innerHTML=`<div class="cd" style="background:linear-gradient(180deg,#3a2a12,#1a1208)"><div class="sp"></div><div class="hd">挖到寶箱</div><div style="font-size:64px;line-height:1.2;animation:cFlop 1.1s ease-in-out infinite">🧰</div>${(D.res||[]).slice(0,5).map(x=>`<div class="cm" style="margin:2px 0">${esc(String(x))}</div>`).join('')}<div style="margin-top:8px;font-size:11px;color:#a8946a">點一下關閉</div></div>`;
    d.onclick=()=>d.remove();document.body.appendChild(d);DG_ST32(()=>{if(d.isConnected)d.remove()},3000)}catch(e){}},350)}}
  }catch(e){}return r}}
