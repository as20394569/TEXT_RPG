/* ====== 3.2.0 戰鬥畫面：主角站上戰場（待機／出手／受傷／招式姿勢），出手往前衝、受傷後仰，背景依血量變暗 ======
   只改畫面，不動戰鬥數值。 */
(function(){try{const st=document.createElement('style');st.textContent=`
#xfield #xme{position:absolute;left:1%;bottom:0;width:34%;max-width:170px;aspect-ratio:1;z-index:3;pointer-events:none;transition:transform .18s ease-out;filter:drop-shadow(0 6px 6px rgba(0,0,0,.55))}
#xfield:has(#xme) #xew{padding-left:30%;box-sizing:border-box}
#xfield #xme img{width:100%;height:100%;object-fit:contain}
#xfield #xme .sh{position:absolute;left:15%;right:15%;bottom:2%;height:10%;border-radius:50%;background:rgba(0,0,0,.45);filter:blur(2px);z-index:-1}
#xfield #xme.atk{transform:translate(38%,-6%) scale(1.06)}
#xfield #xme.hurt{transform:translate(-10%,0) rotate(-6deg);filter:drop-shadow(0 0 10px #ff4a4a) brightness(1.3)}
#xfield #xme.cast{transform:translateY(-6%) scale(1.08);filter:drop-shadow(0 0 14px var(--c,#7ad0ff))}
#xfield #xme.low{animation:xmeLow 1.2s infinite}
#xfield #xme.dead{opacity:.35;filter:grayscale(1)}
@keyframes xmeLow{0%,100%{filter:drop-shadow(0 6px 6px rgba(0,0,0,.55))}50%{filter:drop-shadow(0 0 10px rgba(255,60,60,.8))}}
#xfield #xme.idle img{animation:xmeIdle 2.4s ease-in-out infinite}
@keyframes xmeIdle{0%,100%{transform:translateY(0)}50%{transform:translateY(-3%)}}
#xfield .xslash{position:absolute;left:50%;top:45%;width:60%;height:6px;translate:-50% -50%;rotate:-28deg;border-radius:6px;background:linear-gradient(90deg,transparent,#fff,var(--c,#ffd86a),transparent);box-shadow:0 0 14px var(--c,#ffd86a);z-index:4;pointer-events:none;animation:xslash .32s ease-out forwards}
@keyframes xslash{0%{opacity:0;scale:.2 1}40%{opacity:1;scale:1.1 1}100%{opacity:0;scale:1.2 .4}}
#xfield.dim::after{content:'';position:absolute;inset:0;background:radial-gradient(transparent 45%,rgba(120,0,0,.35));pointer-events:none;z-index:2}`;document.head.appendChild(st)}catch(e){}})();
const ELC320={fire:'#ff7a3a',ice:'#7ad0ff',thunder:'#ffe14a',wind:'#7aff9a',earth:'#c89a5a',light:'#fff3a0',holy:'#fff3a0',dark:'#b07aff',poison:'#9aff5a',water:'#5ab0ff'};
function xme320(){return document.getElementById('xme')}
function xmeSet320(pose,ms){const el=xme320();if(!el||!B||!B.rt)return;const k=AK(),has=s=>ARTSET&&ARTSET.has(k+s);const im=el.querySelector('img');
  const src=pose==='atk'&&has('_fa')?'_fa':pose==='cast'&&has('_s1')?(Math.random()<.5||!has('_s2')?'_s1':'_s2'):pose==='hurt'&&has('_fh')?'_fh':(S.hp<rtS().HP*.3&&has('_fh')?'_fh':'_fn');
  if(im&&!im.src.endsWith(k+src+'.webp'))im.src='art/'+k+src+'.webp';el.className=pose==='idle'?'idle':pose;if(S.hp<=0)el.classList.add('dead');else if(S.hp<rtS().HP*.3&&pose==='idle')el.classList.add('low');
  clearTimeout(el._t);if(ms)el._t=setTimeout(()=>xmeSet320('idle'),ms)}
{const _v=vRT;vRT=function(){let h=_v.apply(this,arguments);try{const k=AK();if(ARTSET&&ARTSET.has(k+'_fn'))h=h.replace('<div id="xmist"></div>',`<div id="xmist"></div><div id="xme" class="idle"><div class="sh"></div><img src="art/${k}_fn.webp" alt=""></div>`)}catch(e){}return h}}
{const _f=rtFx;rtFx=function(){const fx=B&&B.fx;const r=_f.apply(this,arguments);try{if(fx&&xme320()){
  if(fx.by==='me'){const sk=fx.skill&&SK[fx.skill];if(sk){const c=(SKA[fx.skill]||[])[1];const el=xme320();if(c)el.style.setProperty('--c',c);xmeSet320('cast',900)}else if(fx.d!=null||fx.glow){xmeSet320('atk',420);
    if(fx.d>0){const x=$('#xfield');if(x){const s=document.createElement('div');s.className='xslash';const el=(MEL[B.id]||[])[0];s.style.setProperty('--c',fx.cr?'#ff5a4a':ELC320[(S.wel||'')]||'#ffd86a');setTimeout(()=>{x.appendChild(s);setTimeout(()=>s.remove(),400)},150)}}}}
  if(fx.by==='foe'&&fx.d>0)setTimeout(()=>xmeSet320('hurt',520),fx.fsk?480:170)}}catch(e){}return r}}
{const _fr=rtFrame;rtFrame=function(){const r=_fr.apply(this,arguments);try{const x=$('#xfield');if(x&&B&&B.rt){const low=S.hp<rtS().HP*.3;if(x.classList.contains('dim')!==low)x.classList.toggle('dim',low)}}catch(e){}return r}}
