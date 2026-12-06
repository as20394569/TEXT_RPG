/* ====== 3.2.0 打擊感加強（只改畫面，不動數值；必須在 auth10.js 之前載入，畫面用的亂數才會走原生亂數） ======
   ① 傷害數字依「佔對方最大血量的比例」放大：小傷害小字，重擊大字，一刀砍掉兩成以上會震一下
   ② 連擊計數：2.4 秒內連續打中，左上角顯示 N COMBO，被打中或停手就歸零
   ③ 擊破精英／首領：白光（「擊破」字樣原本就有）
   ④ 首領的 WARNING 與精英登場：顯示牠的特性與「什麼打法有效」 */
(function(){try{const st=document.createElement('style');st.textContent=`
#rtb .pop.big2{animation:rtpop 1s cubic-bezier(.2,.8,.3,1) forwards,popThud .18s ease-out}
@keyframes popThud{0%{scale:1.6}100%{scale:1}}
#xfield .xcombo{position:absolute;left:8px;top:8px;z-index:9;pointer-events:none;font-weight:900;color:#ffe08a;text-shadow:0 0 10px #ff8a3d,0 2px 0 #000;-webkit-text-stroke:1px rgba(0,0,0,.6);line-height:1;transition:opacity .3s}
#xfield .xcombo b{font-size:30px}#xfield .xcombo small{font-size:12px;letter-spacing:.12em;margin-left:3px}
#xfield .xcombo.go{animation:cbPulse .2s ease-out}#xfield .xcombo.off{opacity:0}
@keyframes cbPulse{0%{transform:scale(1.45)}100%{transform:scale(1)}}`;document.head.appendChild(st)}catch(e){}})();
const HIT320={n:0,t:0,el:null,tm:0};
{const _p=rtPop;rtPop=function(el,txt,cls,dl,lab){const c=cls||'';let sc=0;try{const v=+String(txt).replace(/[^0-9]/g,'');
    if(v>0&&B&&/^(|c|a|d)$/.test(c)&&!/HIT/.test(String(txt)))sc=v/Math.max(1,B.max);else if(v>0&&c==='k')sc=v/Math.max(1,rtS().HP)}catch(e){}
  if(!(sc>0))return _p.apply(this,arguments);
  const k=1+Math.min(.9,sc*2.4),go=()=>{_p.call(this,el,txt,cls,0,lab);try{const box=el&&(el.querySelector('.eart')||el),d=box&&box.lastElementChild;if(d&&d.classList.contains('pop')){const fs=parseFloat(getComputedStyle(d).fontSize)||22;d.style.fontSize=Math.round(fs*k)+'px';if(sc>=.2)d.classList.add('big2')}}catch(e){}};
  dl?setTimeout(go,dl):go()}}
function hit320Combo(add){const x=$('#xfield');if(!x)return;let el=x.querySelector('.xcombo');const now=performance.now();
  if(!add||now-HIT320.t>2400)HIT320.n=0;if(add){HIT320.n+=add;HIT320.t=now}
  clearTimeout(HIT320.tm);if(HIT320.n<2){if(el)el.classList.add('off');return}
  if(!el){el=document.createElement('div');el.className='xcombo';x.appendChild(el)}el.innerHTML=`<b>${HIT320.n}</b><small>COMBO</small>`;el.classList.remove('off');rtCls(el,'go');
  HIT320.tm=setTimeout(()=>{HIT320.n=0;const e=$('#xfield .xcombo');if(e)e.classList.add('off')},2400)}
{const _f=rtFx;rtFx=function(){const fx=B&&B.fx,big=B&&(B.kind==='boss'||B.kind==='elite'),hp0=B&&B.hp;const r=_f.apply(this,arguments);try{if(fx&&B){
  if(fx.by==='me'&&fx.d>0){const n=fx.hl&&fx.hl.length>1?fx.hl.length:1;setTimeout(()=>{try{if(B)hit320Combo(n)}catch(e){}},Math.max(0,(r|0)-120));
    if(big&&B.hp<=0&&HIT320.k!==B){HIT320.k=B;setTimeout(()=>{try{rtFlash('rgba(255,255,255,.85)')}catch(e){}},r|0)}}
  if(fx.by==='me'&&fx.hl&&fx.hl.length>1&&typeof PFX!=='undefined'&&PFX.kit&&!PFX.kit.reduce()){const K=PFX.kit,n=fx.hl.length,iv=Math.min(110,Math.round(720/n)),dl=Math.max(0,(r|0)-n*iv),col=fx.cr?'#ffe27a':'#dff0ff';
    for(let i=0;i<n;i++)setTimeout(()=>{try{if(!B)return;K.run();K.locate();const F=K.F,a=(i%2?1:-1)*.6;K.spark([F[0]+(Math.random()-.5)*.08,F[1]+(Math.random()-.5)*.08],col,.08,6,.16);K.emit({x:F[0],y:F[1],n:8,a0:a-.15,a1:a+.15,s0:.8,s1:1.4,l0:.1,l1:.18,z0:.004,z1:.007,c:['#ffffff',col],drag:6})}catch(e){}},dl+i*iv)}
  if(fx.by==='foe'&&fx.d>0)hit320Combo(0)}}catch(e){}return r}}
{const _v=vRT;vRT=function(){HIT320.n=0;return _v.apply(this,arguments)}}

function mechTip320(){try{const k=B&&(B.trait||(B.m&&B.m.mech));const T=k&&((typeof ETRAIT!=='undefined'&&ETRAIT[k])||(typeof BTRAIT!=='undefined'&&BTRAIT[k]));return T?esc(T.n)+(T.tip?'｜有效：'+esc(T.tip):''):''}catch(e){return ''}}
{const _s=rtStamp;rtStamp=function(t,cls,sub){if(sub==='WARNING'&&B&&B.kind==='boss'){const m=mechTip320();if(m)sub='WARNING　'+m}return _s.call(this,t,cls,sub)}}
{const _fr=rtFrame;rtFrame=function(){const r=_fr.apply(this,arguments);try{if(B&&B.rt&&B.kind==='elite'&&HIT320.e!==B&&B.rt.t>-1.2){HIT320.e=B;const m=mechTip320();rtStamp(esc(B.m.n),'cy','精英'+(m?'　'+m:''))}}catch(e){}return r}}
