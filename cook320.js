/* ====== 3.2.8 創意廚房：火候挑戰
   做出正確的料理後進入 3 回合火候：看鍋子的狀況選「加大火／轉小火／攪拌」。3 回合全對＝完美火候，多做 1 份；
   答錯不會扣東西（料理已經做好了），也可以直接跳過。亂數只在 ACT 內，畫面不寫存檔。 ====== */
const KHEAT37=[{k:'up',n:'🔥 加大火'},{k:'down',n:'💧 轉小火'},{k:'stir',n:'🥄 攪拌'}];
const KEV37=[{a:'up',t:'鍋裡的湯還溫溫的，食材一點都沒熟',fx:'raw'},{a:'down',t:'湯汁滾得太兇，快要溢出來了！',fx:'boil'},{a:'stir',t:'鍋底傳來焦味，食材黏在鍋底了！',fx:'stick'},
  {a:'up',t:'火快熄了，鍋子冷了下來',fx:'raw'},{a:'down',t:'冒出一陣黑煙，再燒下去會焦掉',fx:'smoke'},{a:'stir',t:'醬汁結塊了，味道沒有混勻',fx:'stick'}];
{const _c=ACT.kit37Cook;ACT.kit37Cook=function(){const C=kit37();if(C.ck)C.ck=null;   /* 再開火＝上一道的火候直接完成 */const l0=C.last;const r=_c.apply(this,arguments);
  try{const L=C.last;if(L&&L!==l0&&!L.x&&L.i!=null){C.ck={i:L.i,s:0,ok:0,e:Math.floor(Math.random()*KEV37.length),h:[]};save();drawModal()}}catch(e){}return r}}
ACT.kitHeat37=function(v){const C=kit37(),K=C.ck;if(!K||!KHEAT37.some(x=>x.k===v))return;const E=KEV37[K.e],good=E.a===v;if(good)K.ok++;K.h.push(good?1:0);K.s++;
  if(K.s>=3){const i=K.i,ok=K.ok;C.ck=null;C.lk={i,ok};if(ok>=3){addItem('CK37'+i,1);toast(`👨‍🍳 完美火候！多做了一份「${KRCP37[i][0]}」`);try{lifeGain6('c',8)}catch(e){}}else toast(ok>=2?'火候不錯！':'火候差了一點，下次會更好');save();drawModal();return}
  let e;do{e=Math.floor(Math.random()*KEV37.length)}while(e===K.e&&KEV37.length>1);K.e=e;toast(good?'好！':'不太對……');save();drawModal()};
ACT.kitSkip37=function(){const C=kit37();if(!C.ck)return;C.ck=null;save();drawModal()};
(function(){try{const st=document.createElement('style');st.textContent=`
.kh32{position:relative;height:150px;margin:6px 0;border-radius:12px;overflow:hidden;background:radial-gradient(ellipse at 50% 120%,#5a2a10,#1c120c 70%)}
.kh32 .pot{position:absolute;left:50%;bottom:34px;width:150px;height:64px;margin-left:-75px;border-radius:0 0 75px 75px/0 0 60px 60px;background:linear-gradient(#55595e,#2b2e31);box-shadow:inset 0 6px 0 #6b7076}
.kh32 .soup{position:absolute;left:50%;bottom:86px;width:136px;height:16px;margin-left:-68px;border-radius:50%;background:radial-gradient(#e6a24a,#a5561c)}
.kh32 .khfl{position:absolute;bottom:8px;left:50%;width:120px;margin-left:-60px;display:flex;justify-content:space-around;font-size:22px}
.kh32 .khfl span{animation:khF .4s ease-in-out infinite alternate}
.kh32.raw .khfl span{font-size:12px;opacity:.5}.kh32.boil .khfl span,.kh32.smoke .khfl span{font-size:30px}
.kh32 .bb{position:absolute;bottom:92px;width:10px;height:10px;border-radius:50%;background:rgba(255,230,190,.8);animation:khB .8s ease-in infinite}
.kh32.boil .bb{animation-duration:.35s}.kh32.raw .bb{display:none}
.kh32 .sm{position:absolute;bottom:100px;left:50%;width:60px;height:60px;margin-left:-30px;border-radius:50%;background:radial-gradient(rgba(60,60,60,.85),transparent 70%);animation:khS 1.2s ease-out infinite;display:none}
.kh32.smoke .sm,.kh32.stick .sm{display:block}.kh32.stick .sm{background:radial-gradient(rgba(120,80,40,.7),transparent 70%)}
.kh32 .st{position:absolute;left:8px;top:8px;right:8px;font-size:13px;color:#ffe7c2;text-shadow:0 1px 2px #000}
.kh32 .dots{position:absolute;right:10px;bottom:8px;font-size:14px}
@keyframes khF{from{transform:translateY(0) scale(1)}to{transform:translateY(-4px) scale(1.15)}}
@keyframes khB{0%{transform:translateY(0) scale(.5);opacity:1}100%{transform:translateY(-30px) scale(1.2);opacity:0}}
@keyframes khS{0%{transform:translateY(0) scale(.6);opacity:.9}100%{transform:translateY(-50px) scale(1.6);opacity:0}}`;document.head.appendChild(st)}catch(e){}})();
{const _k=NPCBODY.inn.kit;NPCBODY.inn.kit=function(){let h=_k.apply(this,arguments);try{const C=kit37(),K=C.ck;
  if(K){const E=KEV37[K.e],r=KRCP37[K.i],img=typeof ARTSET!=='undefined'&&ARTSET&&ARTSET.has('dish_'+K.i)?`<img src="art/dish_${K.i}.webp" alt="" style="width:34px;height:34px;object-fit:contain;vertical-align:middle">`:r[1];
    const panel=`<div class="gsec"><b>🔥 火候挑戰：${img} ${esc(r[0])}</b><span class="sub">料理已經做好了。看鍋子的狀況選對動作，3 回合全對＝完美火候，多做 1 份。</span>
      <div class="kh32 ${E.fx}"><div class="st">第 ${K.s+1}／3 回合：<b>${E.t}</b></div><div class="sm"></div>${[30,48,64,80].map((x,j)=>`<div class="bb" style="left:${x}%;animation-delay:${j*.15}s"></div>`).join('')}<div class="soup"></div><div class="pot"></div><div class="khfl"><span>🔥</span><span>🔥</span><span>🔥</span></div><div class="dots">${[0,1,2].map(j=>j<K.h.length?(K.h[j]?'🟢':'🔴'):'⚪').join('')}</div></div>
      <div class="row">${KHEAT37.map(x=>`<button class="btn grow pri" data-a="kitHeat37" data-v="${x.k}">${x.n}</button>`).join('')}</div><div class="row"><button class="btn sm" data-a="kitSkip37" data-v="1">直接完成</button></div></div>`;
    h=h.replace('<div class="gsec"><b>鍋子</b>',panel+'<div class="gsec" style="opacity:.45;pointer-events:none"><b>鍋子</b>')}
  else if(C.lk&&C.last&&C.last.i===C.lk.i){h=h.replace('<div class="gsec"><b>鍋子</b>',`<div class="gsec"><span class="sub">上一道的火候：${'🟢'.repeat(C.lk.ok)}${'🔴'.repeat(3-C.lk.ok)}${C.lk.ok>=3?'　<b style="color:#ffd76a">完美！多做 1 份</b>':''}</span></div><div class="gsec"><b>鍋子</b>`)}}catch(e){}return h}}
