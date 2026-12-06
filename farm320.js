/* ====== 3.2.6 農場互動：種植中的田偶爾冒出害蟲、雜草或偷吃的烏鴉，點一下處理，作物品質提高（不處理也沒有懲罰）
   收成時跳出收成卡（作物、數量、品質）。出現時機由「種下時間＋田號＋每 15 分鐘」雜湊決定（伺服器重播一致），畫面不寫存檔。 ====== */
const FEV37=[['🐛','抓蟲','把菜葉上的蟲抓掉了'],['🌿','拔草','雜草拔乾淨了'],['🐦','趕烏鴉','烏鴉嚇跑了']];
const fevWin37=()=>Math.floor(Date.now()/9e5);
function fevOf37(p,i){if(!p||plotLeft37(p)<=0)return -1;const w=fevWin37();if(p.ev===w||(p.cr||0)>=3)return -1;const h=hs37('fev|'+p.t0+'|'+i+'|'+w);return h%3===0?(h>>4)%3:-1}
ACT.farmCare37=function(v){const F=farm37(),i=+v,p=F.p[i],k=fevOf37(p,i);if(k<0)return;p.ev=fevWin37();p.cr=(p.cr||0)+1;try{lifeGain6('h',1)}catch(e){}toast(`${FEV37[k][0]} ${FEV37[k][2]}！作物品質會更好（${p.cr}/3）`);save();drawModal()};
{const _pt=plotTile37;plotTile37=function(p,i,sel){let h=_pt.apply(this,arguments);try{const k=fevOf37(p,i);
  if(k>=0)h=h.replace(/(<div style="font-size:34px;line-height:1.1[^"]*">)([\s\S]*?)(<\/div>)/,`$1<span style="position:relative;display:inline-block">$2<span style="position:absolute;right:-14px;top:-6px;font-size:20px;animation:fevB .6s ease-in-out infinite alternate">${FEV37[k][0]}</span></span>$3`).replace(/<\/div>$/,`<button class="btn sm pri" data-a="farmCare37" data-v="${i}">${FEV37[k][0]} ${FEV37[k][1]}</button></div>`);
  if(p&&(p.cr||0)>0)h=h.replace(/(<small style="opacity:.85">#\d+ 肥力 \d+)/,`$1 ${'⭐'.repeat(Math.min(3,p.cr))}`)}catch(e){}return h}}
(function(){try{const st=document.createElement('style');st.textContent='@keyframes fevB{from{transform:translateY(0) rotate(-8deg)}to{transform:translateY(-4px) rotate(8deg)}}';document.head.appendChild(st)}catch(e){}})();
/* 收成卡 */
const FM_ST32=window.setTimeout.bind(window);
function harvShow32(q){try{if(typeof lifeQuiet32==='function'&&lifeQuiet32())return;const old=document.getElementById('catch32');if(old)old.remove();const c=['#cfd6e6','#7dffb5','#6ab8ff','#ffd76a'][q.q]||'#fff';
  const d=document.createElement('div');d.id='catch32';d.style.setProperty('--rc',c);d.innerHTML=`<div class="cd" style="background:linear-gradient(180deg,#2c3a18,#141c0a)"><div class="sp"></div><div class="hd">收成</div><div style="font-size:64px;line-height:1.2;animation:cFlop 1.1s ease-in-out infinite">${q.e}</div><div class="nm">${esc(q.n)}</div><div class="cm"><b>×${q.k}</b>　<span style="color:${c}">${['普通','良好','優質','極品'][q.q]||''}</span> ${'★'.repeat(q.q)}</div><div style="margin-top:8px;font-size:11px;color:#9aa58a">點一下關閉</div></div>`;
  d.onclick=()=>d.remove();document.body.appendChild(d);FM_ST32(()=>{if(d.isConnected)d.remove()},2200)}catch(e){}}
{const _h=ACT.farmHarv37;ACT.farmHarv37=function(v){const F=farm37(),p=F.p[+v];const c=p?(CROP37[p.c]||CROP37[0]):null;const r=_h.apply(this,arguments);try{if(c&&!F.p[+v]&&F.lastQ){const e=c.hy!=null?HYB37[c.hy].e:CEMO37[p.c]||'🌾';harvShow32({n:F.lastQ[0],q:F.lastQ[1],k:F.lastQ[2],e})}}catch(e){}return r}}
