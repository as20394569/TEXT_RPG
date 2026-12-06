/* ============================================================================
   fx_audio.js：戰鬥演出（打擊感）＋分層音效＋原創管弦 BGM＋視聽設定（V22.3 演出／音效）
   - 純視聽層：不改 S／B 的任何邏輯狀態、不改行動條、冷卻、輸入窗口、傷害、亂數
     命中停頓只凍結畫面（CSS／WAAPI），邏輯時間（rtStep）照常
   - 伺服器重播視窗（window.__AUTHW）完全不啟用；客戶端重建／還原期間（AUTH.booting、AUTH.pr.rec）不播放，
     結束後 350ms 內殘留的演出也丟棄（重新整理／斷線恢復不重播已完成的音效與演出）
   - 計時一律用原生 setTimeout（AUTH_ST），亂數一律用原生亂數（AUTH_NR）：不進操作紀錄、不耗用種子亂數
   - 載入順序：v7_fx.js 之後、auth10.js 之前（auth10 會把 SFX／SN7／PFX／rtFx／rtPop／toast… 包成原生亂數環境）
   - 規格表：tools/fx_audio_spec.json（給 Excel V7.7）
   ============================================================================ */
(()=>{'use strict';
if(window.__AUTHW)return;
const W=window,D=document;
/* ---------- 原生亂數／計時（不受 AUTH 邏輯環境影響） ---------- */
const NR=()=>(typeof AUTH_NR==='function'?AUTH_NR:Math.random)();
const nST=(f,ms)=>(typeof AUTH_ST==='function'?AUTH_ST:W.setTimeout.bind(W))(f,ms);
const rr=(a,b)=>a+NR()*(b-a),cl=(v,a,b)=>Math.max(a,Math.min(b,v)),$q=s=>D.querySelector(s),pnow=()=>performance.now();
/* ---------- 閘門：伺服器視窗、開機還原、重建重播、重播剛結束 ---------- */
let gT=-1e9,burstF=0,burstN=0;
function gated(){try{if(typeof AUTH!=='undefined'){if(AUTH.worker||AUTH.booting)return true;const pr=AUTH.pr;if(pr&&pr.rec)return true;if(AUTH.replay&&!pr)return true}}catch(e){}return false}
function FXOFF(){if(E.off)return false;const n=pnow();if(gated()){gT=n;return true}return n-gT<350}
/* 同一畫格大量出手演出（快速追播）：只留前 6 個 */
function burst(){const f=Math.floor(pnow()/16);if(f!==burstF){burstF=f;burstN=0}return ++burstN>6}
setInterval(()=>{if(gated())gT=pnow()},100);
/* ---------- 設定（本機） ---------- */
const SKEY=(typeof KEY!=='undefined'?KEY:'ao')+'_fxa';
const DEF={mv:.8,bv:.6,sv:.85,uv:.6,sh:1,hs:1,q:'high',dmg:1,rm:0,mute:0,style:'orch'};
const SET=Object.assign({},DEF);
try{const o=JSON.parse(localStorage.getItem(SKEY)||'null');if(o)Object.assign(SET,o);else if(matchMedia('(prefers-reduced-motion: reduce)').matches)SET.rm=1}catch(e){}
function saveSet(){try{localStorage.setItem(SKEY,JSON.stringify(SET))}catch(e){}}
const shakeK=()=>(typeof SHAKEOFF!=='undefined'&&SHAKEOFF)||SET.rm?0:SET.sh;
const volc=v=>Math.pow(cl(v,0,1),1.7);
function applySet(){const b=D.body;if(b){b.classList.toggle('fx-rm',!!SET.rm);b.classList.toggle('fx-nodmg',!SET.dmg);b.classList.toggle('fx-qlow',SET.q==='low');b.classList.toggle('fx-qmed',SET.q==='med')}
  W.FXBLOOM=SET.q==='low'?0:1;
  const a=E.a;if(a&&a.__fx){const X=a.__fx,t=a.currentTime;X.master.gain.setTargetAtTime(SET.mute?0:volc(SET.mv),t,.05);X.bgm.gain.setTargetAtTime(volc(SET.bv),t,.05);X.sfx.gain.setTargetAtTime(volc(SET.sv)*1.15,t,.05);X.ui.gain.setTargetAtTime(volc(SET.uv),t,.05)}}

/* =================================================================================
   一、音訊引擎：主音量 → 限制器 → 柔性削峰（-0.3 dBFS 天花板）；BGM／戰鬥音效／UI 三條匯流排
   ================================================================================= */
const E={a:null,off:null};
function mkIR(a,sec,dec,lp){const n=Math.round(a.sampleRate*sec),b=a.createBuffer(2,n,a.sampleRate);for(let c=0;c<2;c++){const d=b.getChannelData(c);let y=0;const k=Math.exp(-2*Math.PI*lp/a.sampleRate);
  for(let i=0;i<n;i++){const x=(NR()*2-1)*Math.pow(1-i/n,dec);y=x*(1-k)+y*k;d[i]=i<a.sampleRate*.008?y*.2:y}}return b}
function buildBus(a,real){if(a.__fx)return a.__fx;const g=v=>{const n=a.createGain();n.gain.value=v;return n},X={};
  X.lim=a.createDynamicsCompressor();X.lim.threshold.value=-5;X.lim.knee.value=3;X.lim.ratio.value=20;X.lim.attack.value=.0015;X.lim.release.value=.14;
  X.clip=a.createWaveShaper();{const N=2048,c=new Float32Array(N),T=.7,C=.966;for(let i=0;i<N;i++){const x=i/(N-1)*2-1,ax=Math.abs(x);c[i]=Math.sign(x)*(ax<=T?ax:T+(C-T)*Math.tanh((ax-T)/(C-T)))}X.clip.curve=c;X.clip.oversample='2x'}
  X.master=g(SET.mute?0:volc(SET.mv));X.master.connect(X.lim);X.lim.connect(X.clip);X.clip.connect(real);
  X.sfx=g(volc(SET.sv)*1.15);X.sfxc=a.createDynamicsCompressor();X.sfxc.threshold.value=-16;X.sfxc.knee.value=8;X.sfxc.ratio.value=3.5;X.sfxc.attack.value=.003;X.sfxc.release.value=.16;X.sfx.connect(X.sfxc);X.sfxc.connect(X.master);
  X.bgm=g(volc(SET.bv));X.duck=g(1);X.bgm.connect(X.duck);X.duck.connect(X.master);
  X.ui=g(volc(SET.uv));X.ui.connect(X.master);
  X.legacy=g(.9);X.legacy.connect(X.sfx);                 /* 舊音效與 v7 分層音效的出口（AudioContext.destination 被導到這裡） */
  X.fx=g(1);X.fx.connect(X.sfx);                          /* 新分層音效 */
  X.rvs=g(1);const cv=a.createConvolver();cv.buffer=mkIR(a,1.4,2.8,5200);const rw=g(.2);X.rvs.connect(cv);cv.connect(rw);rw.connect(X.sfx);
  X.mus=g(1);X.mus.connect(X.bgm);                        /* 音樂乾聲 */
  X.mrv=g(1);if(SET.q!=='low'){const c2=a.createConvolver();c2.buffer=mkIR(a,2.6,2.2,4200);const w2=g(.34);X.mrv.connect(c2);c2.connect(w2);w2.connect(X.bgm)}
  X.real=real;a.__fx=X;return X}
function patchAC(){const O=W.AudioContext||W.webkitAudioContext;if(!O||O.__fx)return;
  class FXAC extends O{constructor(o){super(o);try{const real=super.destination;const X=buildBus(this,real);Object.defineProperty(this,'destination',{value:X.legacy,configurable:true})}catch(e){}}}
  FXAC.__fx=1;W.AudioContext=FXAC;if(W.webkitAudioContext)W.webkitAudioContext=FXAC}
patchAC();
/* ctx()：舊程式建立的 AudioContext；建好後把舊 BGM 出口（BG）改接到 BGM 匯流排 */
if(typeof ctx==='function'){const _ctx=ctx;ctx=function(){if(E.off)return E.off;const had=typeof AC!=='undefined'&&!!AC;const a=_ctx();
  if(a&&!a.__fx){/* 本檔載入前就建立的 AudioContext（載入期間的計時器先播了聲音）：補建匯流排並把舊出口改接 */
    try{const real=a.destination;buildBus(a,real);Object.defineProperty(a,'destination',{value:a.__fx.legacy,configurable:true});if(typeof MG!=='undefined'&&MG){MG.disconnect();MG.connect(a.__fx.legacy)}}catch(e){}}
  if(a&&(!had||E.a!==a)){E.a=a;try{if(a.__fx&&typeof BG!=='undefined'&&BG){BG.disconnect();BG.connect(a.__fx.bgm)}}catch(e){}applySet()}if(a)E.a=a;return a}}
const A=()=>{if(E.off)return E.off;try{return typeof ctx==='function'?ctx():null}catch(e){return null}};
/* 手機自動播放限制：第一次觸控／按鍵時解鎖（播放 1 個取樣的靜音） */
let UNL=0;function unlock(){const a=A();if(!a)return;try{if(a.state==='suspended')a.resume();if(!UNL){const b=a.createBuffer(1,1,22050),s=a.createBufferSource();s.buffer=b;s.connect(a.destination);s.start(0);UNL=1}}catch(e){}}
['pointerdown','touchend','keydown'].forEach(ev=>D.addEventListener(ev,unlock,{passive:true,capture:true}));

/* ---------- 合成元件 ---------- */
const NBUF=new WeakMap();function nbuf(a){let b=NBUF.get(a);if(!b){const n=a.sampleRate*2|0;b=a.createBuffer(1,n,a.sampleRate);const d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=NR()*2-1;NBUF.set(a,b)}return b}
function pan(a,node,p,out){if(p&&a.createStereoPanner){const P=a.createStereoPanner();P.pan.value=cl(p,-1,1);node.connect(P);P.connect(out)}else node.connect(out)}
/* 振盪：f0→f1，w 波形，v 音量，d 長度，at 起音，lp 低通，pan */
function T_(a,out,t,o){const s=a.createOscillator(),g=a.createGain();s.type=o.w||'sine';const d=o.d||.2;s.frequency.setValueAtTime(Math.max(20,o.f0),t);if(o.f1)s.frequency.exponentialRampToValueAtTime(Math.max(20,o.f1),t+(o.fd||d));if(o.det)s.detune.value=o.det;
  const at=o.at||.004,v=o.v||.2;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+at);g.gain.exponentialRampToValueAtTime(.0005,t+at+d);let n=s;
  if(o.lp){const f=a.createBiquadFilter();f.type='lowpass';f.frequency.value=o.lp;f.Q.value=o.q||.7;s.connect(f);n=f}n.connect(g);pan(a,g,o.pan,out);s.start(t);s.stop(t+at+d+.05)}
/* 濾波噪音：f0→f1 掃頻 */
function N_(a,out,t,o){const s=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain();s.buffer=nbuf(a);s.loop=true;f.type=o.type||'bandpass';f.Q.value=o.q||1;const d=o.d||.15;
  f.frequency.setValueAtTime(o.f0||1000,t);if(o.f1)f.frequency.exponentialRampToValueAtTime(Math.max(30,o.f1),t+d);const at=o.at||.003,v=o.v||.3;
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+at);g.gain.exponentialRampToValueAtTime(.0005,t+at+d);s.connect(f);f.connect(g);
  if(o.p0!=null&&a.createStereoPanner){const P=a.createStereoPanner();P.pan.setValueAtTime(o.p0,t);P.pan.linearRampToValueAtTime(o.p1||0,t+d);g.connect(P);P.connect(out)}else pan(a,g,o.pan,out);
  s.start(t,NR()*1.5);s.stop(t+at+d+.05)}
/* 金屬泛音（不和諧比例）：格擋、盾、錘的金屬聲 */
function metal(a,o,t,f,d,v,parts){(parts||[1,2.32,3.87,5.43]).forEach((m,i)=>T_(a,o,t,{f0:f*m,d:d*(1-i*.16),v:v/(1+i*.8),pan:(i%2?.2:-.2)}))}
/* 低頻衝擊：從高往低掉的正弦（胸口感），不是單純放大音量 */
const sub=(a,o,t,f0,f1,d,v)=>T_(a,o,t,{f0,f1,d,v,fd:d*.7});

/* =================================================================================
   二、分層音效庫：揮動／破空／命中／低頻／元素／殘響／受擊／暴擊／格擋／迴避／治療／異常／UI／取得／稀有／強化／升級／任務
   每層獨立函式 (a,out,t,k,p)：k 為音高變化係數（±3%），p 為強度
   ================================================================================= */
const L={
  /* --- 揮動（武器） --- */
  sw_sword(a,o,t,k){N_(a,o,t,{f0:900*k,f1:4200*k,q:2.2,d:.13,v:.34,p0:-.4,p1:.4});N_(a,o,t+.02,{type:'highpass',f0:5000,d:.08,v:.08})},
  sw_great(a,o,t,k){N_(a,o,t,{f0:380*k,f1:1900*k,q:1.4,d:.26,v:.42,p0:-.5,p1:.5});N_(a,o,t+.04,{type:'lowpass',f0:500,d:.22,v:.16})},
  sw_axe(a,o,t,k){N_(a,o,t,{f0:300*k,f1:1400*k,q:1.2,d:.3,v:.46,p0:-.6,p1:.5});sub(a,o,t+.12,70,45,.2,.12)},
  sw_dual(a,o,t,k){N_(a,o,t,{f0:1200*k,f1:5200*k,q:2.5,d:.08,v:.28,p0:-.5,p1:.1});N_(a,o,t+.06,{f0:1400*k,f1:6000*k,q:2.5,d:.08,v:.28,p0:.5,p1:-.1})},
  sw_dagger(a,o,t,k){N_(a,o,t,{f0:1800*k,f1:7000*k,q:3,d:.06,v:.3,p0:-.2,p1:.3})},
  sw_hammer(a,o,t,k){N_(a,o,t,{f0:240*k,f1:900*k,q:1.1,d:.3,v:.44,p0:-.5,p1:.4});sub(a,o,t+.1,60,40,.25,.1)},
  sw_shield(a,o,t,k){N_(a,o,t,{f0:420*k,f1:1500*k,q:1.2,d:.2,v:.36});metal(a,o,t+.05,780*k,.12,.025)},
  sw_bow(a,o,t,k){T_(a,o,t,{w:'triangle',f0:190*k,f1:115*k,d:.12,v:.26});N_(a,o,t,{f0:2400,q:5,d:.04,v:.2});N_(a,o,t+.05,{f0:6500*k,f1:1900*k,q:6,d:.2,v:.24,p0:-.5,p1:.5})},
  /* --- 施法（流派） --- */
  cs_fire(a,o,t,k){N_(a,o,t,{f0:220,f1:2400,q:.8,d:.32,v:.32,at:.09});sub(a,o,t+.05,70,130,.25,.12)},
  cs_ice(a,o,t,k){N_(a,o,t,{type:'highpass',f0:5200,f1:2800,d:.4,v:.12,at:.08});for(let i=0;i<5;i++)T_(a,o,t+i*.05,{f0:(2400+i*420)*k,d:.12,v:.03,pan:rr(-.5,.5)})},
  cs_thunder(a,o,t,k){for(let i=0;i<7;i++)N_(a,o,t+rr(0,.3),{type:'highpass',f0:rr(2500,5000),d:.02,v:.22,pan:rr(-.6,.6)});T_(a,o,t,{w:'sawtooth',f0:60,d:.35,v:.08,lp:900,at:.2})},
  cs_holy(a,o,t,k){[523,659,784,1047].forEach((f,i)=>T_(a,o,t+i*.05,{f0:f*k,d:.7,v:.05,at:.03,pan:(i-1.5)*.25}));N_(a,o,t+.1,{type:'highpass',f0:7000,d:.5,v:.05,at:.15})},
  cs_shadow(a,o,t,k){[55,58.5,82.4].forEach((f,i)=>T_(a,o,t,{w:'sawtooth',f0:f*k,d:.45,v:.07,lp:520,at:.32,pan:(i-1)*.4}));N_(a,o,t,{type:'lowpass',f0:240,f1:1300,d:.45,v:.2,at:.38})},
  cs_arcane(a,o,t,k){for(let i=0;i<4;i++)T_(a,o,t+i*.045,{f0:(1600+i*350)*k,d:.3,v:.035,pan:(i-1.5)*.3});N_(a,o,t,{f0:600,f1:3000,q:3,d:.3,v:.12,at:.2})},
  cs_poison(a,o,t,k){for(let i=0;i<4;i++)T_(a,o,t+i*.06,{f0:rr(240,420),f1:rr(700,1100),d:.08,v:.07,pan:rr(-.4,.4)})},
  charge(a,o,t,k,p){const d=.32+.25*(p||0);T_(a,o,t,{w:'sawtooth',f0:110*k,f1:620*k,d,v:.06,lp:1500,at:d*.85});N_(a,o,t,{f0:300,f1:3600,q:3,d,v:.16,at:d*.85});sub(a,o,t,50,90,d,.12)},
  /* --- 命中（武器）：清脆／厚重／重量／連續／爆發／弓／錘／盾 --- */
  hi_sword(a,o,t,k,p){N_(a,o,t,{type:'highpass',f0:3200,d:.02,v:.32});N_(a,o,t,{f0:3600*k,q:7,d:.11,v:.2,pan:rr(-.3,.3)});N_(a,o,t+.004,{type:'lowpass',f0:1500,f1:500,d:.08,v:.32});sub(a,o,t,170,70,.1,.18+.1*p)},
  hi_great(a,o,t,k,p){N_(a,o,t,{type:'highpass',f0:2500,d:.03,v:.28});N_(a,o,t,{type:'lowpass',f0:1100,f1:300,d:.2,v:.48});N_(a,o,t,{f0:2400*k,q:5,d:.16,v:.14});sub(a,o,t,130,42,.3,.34+.12*p)},
  hi_axe(a,o,t,k,p){N_(a,o,t,{type:'lowpass',f0:1000,f1:220,d:.22,v:.52});for(let i=0;i<5;i++)N_(a,o,t+rr(0,.08),{f0:rr(700,1600),q:2,d:.04,v:.22,pan:rr(-.5,.5)});sub(a,o,t,110,32,.38,.42+.12*p)},
  hi_dual(a,o,t,k,p){L.hi_sword(a,o,t,k*1.06,p*.6);L.hi_sword(a,o,t+.05,k*.97,p*.6)},
  hi_dagger(a,o,t,k,p){N_(a,o,t,{type:'highpass',f0:4200,d:.016,v:.34});N_(a,o,t,{f0:2600*k,q:4,d:.05,v:.24});sub(a,o,t,220,90,.07,.14+.06*p)},
  hi_bow(a,o,t,k,p){sub(a,o,t,190,70,.12,.26+.08*p);N_(a,o,t,{type:'highpass',f0:2600,d:.04,v:.26});T_(a,o,t,{w:'triangle',f0:320*k,f1:150,d:.06,v:.1})},
  hi_hammer(a,o,t,k,p){sub(a,o,t,105,28,.5,.5+.14*p);N_(a,o,t,{type:'lowpass',f0:700,f1:160,d:.26,v:.5});metal(a,o,t+.005,520*k,.4,.03);for(let i=0;i<4;i++)N_(a,o,t+rr(.02,.12),{f0:rr(900,2000),q:2,d:.04,v:.12,pan:rr(-.5,.5)})},
  hi_shield(a,o,t,k,p){metal(a,o,t,560*k,.45,.07,[1,2.11,3.06,4.4,5.9]);N_(a,o,t,{type:'highpass',f0:3500,d:.05,v:.3});sub(a,o,t,140,55,.22,.3+.1*p)},
  /* --- 元素命中 --- */
  el_fire(a,o,t,k,p){N_(a,o,t,{type:'lowpass',f0:1700,f1:200,d:.42,v:.46});sub(a,o,t,90,35,.4,.3+.15*p);for(let i=0;i<9;i++)N_(a,o,t+rr(0,.4),{type:'highpass',f0:rr(3000,5200),d:.02,v:.14,pan:rr(-.6,.6)})},
  el_ice(a,o,t,k,p){N_(a,o,t,{type:'highpass',f0:3600,f1:7200,d:.26,v:.32});sub(a,o,t,150,60,.14,.22+.1*p);for(let i=0;i<8;i++)T_(a,o,t+rr(0,.16),{f0:rr(2000,6500)*k,d:.1,v:.03,pan:rr(-.7,.7)})},
  el_thunder(a,o,t,k,p){N_(a,o,t,{type:'highpass',f0:2200,d:.08,v:.55});T_(a,o,t,{w:'sawtooth',f0:62,d:.28,v:.13,lp:1100});sub(a,o,t+.02,80,30,.9,.36+.15*p);N_(a,o,t+.04,{type:'lowpass',f0:600,f1:50,d:1,v:.38,at:.04})},
  el_holy(a,o,t,k,p){[1,1.5,2,2.5].forEach((m,i)=>T_(a,o,t+i*.02,{f0:880*m*k,d:.9-i*.12,v:.05,pan:(i-1.5)*.3}));N_(a,o,t,{type:'highpass',f0:6000,d:.35,v:.12,at:.02});sub(a,o,t,120,60,.25,.14+.08*p)},
  el_shadow(a,o,t,k,p){sub(a,o,t,90,30,.45,.34+.12*p);T_(a,o,t,{w:'sawtooth',f0:55*k,d:.5,v:.1,lp:500});T_(a,o,t,{w:'sawtooth',f0:58.3*k,d:.5,v:.08,lp:500});N_(a,o,t,{f0:700,f1:2400,q:6,d:.45,v:.13,p0:-.5,p1:.5})},
  el_arcane(a,o,t,k,p){N_(a,o,t,{f0:2400,q:2,d:.12,v:.24});for(let i=0;i<5;i++)T_(a,o,t+i*.03,{f0:(1700+i*260)*k,d:.32,v:.03,pan:rr(-.5,.5)});sub(a,o,t,140,60,.18,.18+.1*p)},
  el_poison(a,o,t,k,p){N_(a,o,t,{type:'lowpass',f0:900,d:.1,v:.3});T_(a,o,t,{f0:180,f1:70,d:.1,v:.12});for(let i=0;i<4;i++)T_(a,o,t+.04+i*.05,{f0:rr(260,480),f1:rr(800,1200),d:.07,v:.06})},
  /* --- 低頻衝擊（只給重型以上）、殘響、暴擊 --- */
  low(a,o,t,k,p){sub(a,o,t,72,32,.42+.2*p,.3+.25*p);N_(a,o,t,{type:'lowpass',f0:260,d:.3,v:.2+.12*p})},
  crit(a,o,t,k){N_(a,o,t,{f0:6200*k,q:9,d:.26,v:.22});[2100,3320,4710].forEach((f,i)=>T_(a,o,t+.01,{f0:f*k,d:.32-i*.06,v:.035,pan:(i-1)*.4}));T_(a,o,t+.03,{w:'triangle',f0:1320*k,f1:1980*k,d:.12,v:.05});sub(a,o,t,160,45,.26,.32)},
  /* --- 魔物受擊（族群） --- */
  mh_beast(a,o,t,k){T_(a,o,t,{w:'sawtooth',f0:430*k,f1:250*k,d:.17,v:.08,lp:1300,q:3});N_(a,o,t,{f0:900,q:2,d:.1,v:.12})},
  mh_undead(a,o,t,k){for(let i=0;i<5;i++)N_(a,o,t+i*.028+rr(0,.01),{f0:rr(1400,3200),q:6,d:.03,v:.16,pan:rr(-.4,.4)});T_(a,o,t+.03,{f0:330*k,f1:240*k,d:.35,v:.035,at:.06})},
  mh_golem(a,o,t,k){N_(a,o,t,{type:'lowpass',f0:850,f1:240,d:.22,v:.34});for(let i=0;i<6;i++)N_(a,o,t+rr(0,.14),{f0:rr(1200,2600),q:2.5,d:.035,v:.16,pan:rr(-.6,.6)});sub(a,o,t,62,38,.25,.14)},
  mh_machine(a,o,t,k){metal(a,o,t,690*k,.22,.05,[1,1.73,2.61]);T_(a,o,t+.02,{w:'square',f0:880*k,f1:520*k,d:.12,v:.03,lp:2200});for(let i=0;i<5;i++)N_(a,o,t+rr(.02,.2),{type:'highpass',f0:rr(3500,6000),d:.015,v:.18,pan:rr(-.6,.6)})},
  mh_dragon(a,o,t,k){T_(a,o,t,{w:'sawtooth',f0:170*k,f1:110*k,d:.34,v:.1,lp:900,q:2});N_(a,o,t,{type:'lowpass',f0:1300,f1:400,d:.3,v:.2});sub(a,o,t,70,40,.3,.16)},
  mh_demon(a,o,t,k){T_(a,o,t,{w:'sawtooth',f0:220*k,f1:150*k,d:.26,v:.07,lp:700,q:4});T_(a,o,t,{w:'sawtooth',f0:233*k,f1:157*k,d:.26,v:.06,lp:700,q:4});N_(a,o,t,{f0:500,f1:1800,q:5,d:.25,v:.1,at:.08})},
  mh_elemental(a,o,t,k){for(let i=0;i<4;i++)T_(a,o,t+i*.02,{f0:(900+i*240)*k,f1:(700+i*200)*k,d:.3,v:.035,pan:rr(-.5,.5)});N_(a,o,t,{f0:1800,f1:5000,q:2,d:.25,v:.1})},
  mh_human(a,o,t,k){T_(a,o,t,{w:'sawtooth',f0:190*k,f1:140*k,d:.12,v:.06,lp:900,q:3});N_(a,o,t,{f0:700,q:1.5,d:.08,v:.12})},
  mh_slime(a,o,t,k){N_(a,o,t,{type:'lowpass',f0:700,d:.12,v:.32});T_(a,o,t,{f0:240*k,f1:520*k,d:.12,v:.08})},
  mh_plant(a,o,t,k){N_(a,o,t,{f0:600*k,q:6,d:.18,v:.2});for(let i=0;i<4;i++)N_(a,o,t+rr(0,.12),{f0:rr(1500,2600),q:3,d:.03,v:.12})},
  mh_insect(a,o,t,k){for(let i=0;i<6;i++)N_(a,o,t+i*.02,{type:'highpass',f0:rr(3000,5000),d:.012,v:.18});T_(a,o,t,{w:'square',f0:1200*k,f1:900,d:.06,v:.02,lp:3000})},
  /* --- 魔物倒地（族群） --- */
  ko_beast(a,o,t,k){T_(a,o,t,{w:'sawtooth',f0:380*k,f1:120*k,d:.5,v:.08,lp:1100});sub(a,o,t+.32,90,40,.3,.3);N_(a,o,t+.32,{type:'lowpass',f0:500,d:.3,v:.25})},
  ko_undead(a,o,t,k){for(let i=0;i<10;i++)N_(a,o,t+i*.05+rr(0,.03),{f0:rr(1200,3400),q:5,d:.035,v:.14,pan:rr(-.6,.6)});T_(a,o,t,{f0:300*k,f1:150*k,d:.9,v:.04,at:.2})},
  ko_golem(a,o,t,k){sub(a,o,t,70,30,.7,.42);N_(a,o,t,{type:'lowpass',f0:900,f1:120,d:.8,v:.4});for(let i=0;i<12;i++)N_(a,o,t+rr(0,.6),{f0:rr(900,2600),q:2,d:.05,v:.14,pan:rr(-.7,.7)})},
  ko_machine(a,o,t,k){T_(a,o,t,{w:'square',f0:700*k,f1:60,d:.7,v:.04,lp:1600});for(let i=0;i<10;i++)N_(a,o,t+rr(0,.5),{type:'highpass',f0:rr(3000,6000),d:.02,v:.2,pan:rr(-.6,.6)});metal(a,o,t+.55,420,.5,.05);sub(a,o,t+.55,90,35,.3,.3)},
  ko_dragon(a,o,t,k){T_(a,o,t,{w:'sawtooth',f0:200*k,f1:70*k,d:1.1,v:.11,lp:800,at:.05});N_(a,o,t,{type:'lowpass',f0:1200,f1:150,d:1,v:.25,at:.05});sub(a,o,t+.7,70,28,.6,.45)},
  ko_demon(a,o,t,k){[110,116.5,164.8].forEach(f=>T_(a,o,t,{w:'sawtooth',f0:f*k,f1:f*.5,d:.9,v:.06,lp:600}));N_(a,o,t,{f0:2400,f1:300,q:4,d:.9,v:.14});sub(a,o,t+.1,80,30,.6,.3)},
  ko_elemental(a,o,t,k){for(let i=0;i<8;i++)T_(a,o,t+i*.04,{f0:(2400-i*180)*k,d:.4,v:.03,pan:rr(-.6,.6)});N_(a,o,t,{type:'highpass',f0:3000,f1:8000,d:.6,v:.14})},
  ko_human(a,o,t,k){T_(a,o,t,{w:'sawtooth',f0:200*k,f1:110*k,d:.3,v:.06,lp:800});sub(a,o,t+.28,95,40,.25,.28);N_(a,o,t+.28,{type:'lowpass',f0:600,d:.25,v:.22})},
  /* --- 魔物出手（族群）：前置聲 --- */
  wu_beast(a,o,t,k){T_(a,o,t,{w:'sawtooth',f0:120*k,f1:150*k,d:.32,v:.07,lp:500,q:4,at:.12});N_(a,o,t,{type:'lowpass',f0:400,d:.3,v:.12,at:.12})},
  wu_undead(a,o,t,k){T_(a,o,t,{f0:520*k,f1:380*k,d:.5,v:.035,at:.18});for(let i=0;i<4;i++)N_(a,o,t+i*.06,{f0:rr(1500,3000),q:6,d:.03,v:.1})},
  wu_golem(a,o,t,k){N_(a,o,t,{type:'lowpass',f0:250,f1:600,d:.45,v:.3,at:.2});sub(a,o,t,40,55,.45,.1)},
  wu_machine(a,o,t,k){T_(a,o,t,{w:'square',f0:300*k,f1:1200*k,d:.35,v:.025,lp:2000,at:.05});N_(a,o,t,{f0:1500,f1:4000,q:8,d:.35,v:.06})},
  wu_dragon(a,o,t,k){T_(a,o,t,{w:'sawtooth',f0:95*k,f1:140*k,d:.6,v:.09,lp:700,q:2,at:.2});N_(a,o,t,{type:'lowpass',f0:500,f1:1400,d:.6,v:.22,at:.25})},
  wu_demon(a,o,t,k){N_(a,o,t,{f0:600,f1:2400,q:8,d:.5,v:.12,at:.3,p0:-.6,p1:.6});T_(a,o,t,{w:'sawtooth',f0:73*k,d:.5,v:.06,lp:400,at:.3})},
  wu_elemental(a,o,t,k){T_(a,o,t,{f0:600*k,f1:1400*k,d:.4,v:.04,at:.3});N_(a,o,t,{f0:2000,f1:5000,q:3,d:.4,v:.08,at:.3})},
  wu_human(a,o,t,k){N_(a,o,t,{f0:600,f1:2600,q:1.4,d:.18,v:.22,p0:.4,p1:-.4})},
  /* --- 主角受擊、格擋、迴避、治療、異常 --- */
  hurt(a,o,t,k,p){N_(a,o,t,{type:'lowpass',f0:900,f1:300,d:.14,v:.36});sub(a,o,t,150,55,.18,.24+.14*p);N_(a,o,t,{f0:1800,q:2,d:.05,v:.1})},
  block(a,o,t,k){metal(a,o,t,620*k,.55,.07,[1,2.24,3.41,4.79]);N_(a,o,t,{type:'highpass',f0:3800,d:.06,v:.32});sub(a,o,t,160,60,.2,.26)},
  evade(a,o,t,k){N_(a,o,t,{f0:700*k,f1:3600*k,q:1.6,d:.16,v:.26,p0:-.6,p1:.6});N_(a,o,t+.02,{type:'highpass',f0:5000,d:.1,v:.05})},
  heal(a,o,t,k){[392,494,587,784].forEach((f,i)=>T_(a,o,t+i*.07,{w:'triangle',f0:f*k,d:.7,v:.06,pan:(i-1.5)*.3}));N_(a,o,t+.15,{type:'highpass',f0:7000,d:.6,v:.05,at:.2})},
  status(a,o,t,k){T_(a,o,t,{w:'sawtooth',f0:560*k,f1:150,d:.35,v:.05,lp:1400});sub(a,o,t+.08,90,45,.25,.12)},
  buff(a,o,t,k){T_(a,o,t,{w:'triangle',f0:330*k,f1:880*k,d:.28,v:.07});T_(a,o,t+.1,{w:'triangle',f0:494*k,f1:1320*k,d:.28,v:.05});N_(a,o,t,{f0:800,f1:4000,q:2,d:.3,v:.07,at:.1})},
  passive(a,o,t,k){T_(a,o,t,{f0:1568*k,d:.35,v:.025});T_(a,o,t+.05,{f0:2093*k,d:.3,v:.018})},
  warn(a,o,t,k,p){T_(a,o,t,{w:'sawtooth',f0:73,f1:110,d:.7,v:.07,lp:600,at:.35});T_(a,o,t,{w:'sawtooth',f0:110,f1:165,d:.7,v:.05,lp:700,at:.35});sub(a,o,t,50,70,.6,.18);if(p)[0,.42].forEach(dt=>sub(a,o,t+.75+dt,80,40,.16,.3))},
  /* --- UI 與獎勵 --- */
  ui(a,o,t,k){T_(a,o,t,{f0:1750*k,d:.035,v:.05});N_(a,o,t,{type:'highpass',f0:4000,d:.012,v:.05})},
  get(a,o,t,k){T_(a,o,t,{f0:1319*k,d:.25,v:.06});T_(a,o,t+.07,{f0:1661*k,d:.35,v:.06});T_(a,o,t+.07,{f0:3322*k,d:.2,v:.015})},
  rare(a,o,t,k){[784,988,1175,1568,1976].forEach((f,i)=>T_(a,o,t+i*.06,{f0:f*k,d:.8-i*.08,v:.055,pan:(i-2)*.2}));N_(a,o,t+.2,{type:'highpass',f0:6500,d:.9,v:.08,at:.3});sub(a,o,t,110,55,.4,.16);T_(a,o,t+.3,{w:'triangle',f0:392,d:1,v:.05,at:.05})},
  anvil(a,o,t,k){metal(a,o,t,880*k,.5,.07,[1,2.76,4.07,5.2]);N_(a,o,t,{type:'highpass',f0:3000,d:.04,v:.3});sub(a,o,t,140,60,.15,.2)},
  enh_ok(a,o,t,k){[523,659,784,1047].forEach((f,i)=>T_(a,o,t+i*.05,{w:'triangle',f0:f,d:.6,v:.06,pan:(i-1.5)*.25}));N_(a,o,t,{type:'highpass',f0:6500,d:.5,v:.07,at:.05})},
  enh_great(a,o,t,k){L.enh_ok(a,o,t,1);[1047,1319,1568,2093].forEach((f,i)=>T_(a,o,t+.25+i*.07,{f0:f,d:.9,v:.05,pan:(i-1.5)*.3}));sub(a,o,t,100,50,.4,.2)},
  enh_ng(a,o,t,k){sub(a,o,t,120,45,.3,.3);N_(a,o,t,{type:'lowpass',f0:500,d:.25,v:.3});[392,370,311].forEach((f,i)=>T_(a,o,t+.12+i*.13,{w:'triangle',f0:f,d:.3,v:.05}))},
  lvup(a,o,t,k){[[523,0],[659,.1],[784,.2],[1047,.32]].forEach(([f,dt])=>{T_(a,o,t+dt,{w:'sawtooth',f0:f,d:.22,v:.035,lp:2400});T_(a,o,t+dt,{w:'triangle',f0:f,d:.3,v:.05})});[523,659,784,1047].forEach((f,i)=>T_(a,o,t+.5,{w:'triangle',f0:f,d:1.1,v:.04,pan:(i-1.5)*.3}));N_(a,o,t+.5,{type:'highpass',f0:6000,d:1,v:.07,at:.1})},
  quest(a,o,t,k){/* 主旋律開頭（5, 1 2 3）的鐘琴版本 */[[392,0],[523,.12],[587,.24],[659,.36],[784,.6]].forEach(([f,dt],i)=>T_(a,o,t+dt,{f0:f*2,d:i===4?1:.4,v:.05}));[262,330,392].forEach(f=>T_(a,o,t+.6,{w:'triangle',f0:f,d:1,v:.04}))}};

/* ---------- 同時發音管理：優先級、上限、去重、壓低 BGM ---------- */
const VM={act:[],dd:new Map()};
const VMAX=()=>SET.q==='low'?7:SET.q==='med'?10:14;
function vmOK(key,prio,dur,tAbs){const n=(E.a||E.off)?(E.off||E.a).currentTime:0;VM.act=VM.act.filter(x=>x.e>n);
  const k2=key+'@'+Math.round(tAbs*45);if(VM.dd.has(k2))return false;VM.dd.set(k2,1);if(VM.dd.size>300){let i=0;for(const k of VM.dd.keys()){VM.dd.delete(k);if(++i>150)break}}
  const same=VM.act.filter(x=>x.p===prio).length;if(prio<=1&&same>=(prio===0?3:4))return false;
  if(VM.act.length>=VMAX()){let mn=9;for(const x of VM.act)mn=Math.min(mn,x.p);if(prio<=mn)return false}
  VM.act.push({e:tAbs+dur,p:prio});return true}
function duck(db,ms){const a=A();if(!a||!a.__fx)return;const g=a.__fx.duck.gain,t=a.currentTime,v=Math.pow(10,-db/20);g.cancelScheduledValues(t);g.setTargetAtTime(v,t,.012);g.setTargetAtTime(1,t+ms/1000,.12)}
/* 播放一個分層音效：bus=sfx|ui，prio 0～4，tOff 秒，k 音高（±3% 隨機），v 音量（±1.5dB 隨機），rv 殘響量 */
const SXLOG=[];
function sx(name,o){o=o||{};if(FXOFF()&&!o.force)return false;if(typeof MUTE!=='undefined'&&MUTE&&o.bus!=='ui'&&!E.off)return false;const a=A();if(!a||!a.__fx||!L[name])return false;
  const X=a.__fx,t=a.currentTime+Math.max(0,o.t||0);if(!vmOK('sx.'+name,o.prio??2,o.dur||.45,t))return false;
  const g=a.createGain();g.gain.value=(o.v??1)*Math.pow(10,rr(-1.5,1.5)/20);g.connect(o.bus==='ui'?X.ui:X.fx);const rv=o.rv??.25;if(rv>0&&o.bus!=='ui'){const s=a.createGain();s.gain.value=rv;g.connect(s);s.connect(X.rvs)}
  try{L[name](a,g,t,(o.k||1)*rr(.97,1.03),o.p||0)}catch(e){}if(SXLOG.length<400)SXLOG.push([name,+t.toFixed(3),+pnow().toFixed(1)]);return true}

/* ---------- v7 分層音效（SN7）：加上閘門與同時發音管理 ---------- */
const SNP={boom:3,zap:3,heavy:3,blunt:3,shatter:3,cut:2,swish:2,ring:2,thud:2,bow:2,zip:2,thunk:2,ignite:2,roar:2,frost:2,chime:2,bell:2,drone:2,whisper:2,heal:2,mana:1,shield:2,guard:2,up:1,down:1,star:2,charge:2,wind:2,splat:1,bubble:1,hiss:1,crackle:1};
if(W.SN7)for(const k of Object.keys(W.SN7)){const f=W.SN7[k];if(typeof f!=='function')continue;W.SN7[k]=function(t){if(FXOFF())return;const a=A();if(!a)return;if(!vmOK('sn.'+k,SNP[k]??2,.5,a.currentTime+(+t||0)))return;return f.apply(this,arguments)}}

/* ---------- 舊的 8-bit 音效（index.html SFX）：改用分層音效，風格統一 ---------- */
const SFX8=Object.assign({},typeof SFX!=='undefined'?SFX:{});
const inRT=()=>typeof B!=='undefined'&&B&&B.rt;
let lastKO=-1e9;
if(typeof SFX!=='undefined')Object.assign(SFX,{
  hit(){/* 即時戰鬥：敵人倒下（畫面上血條歸零的那一刻） */if(pnow()-lastKO<1500)return;const f=famOf(inRT()?B.id:'');sx(kn('ko_',f),{prio:3,v:.9,rv:.3,dur:.9});lastKO=pnow()},
  crit(t){if(inRT())return;/* 即時戰鬥的格擋音改在畫面命中時播 */sx('crit',{t:t||0,prio:3})},
  cast(c){sx(c>=500?'cs_holy':c<300?'cs_shadow':'cs_arcane',{prio:2,v:.8})},
  fire(t){sx('el_fire',{t:t||0,prio:2})},ice(t){sx('el_ice',{t:t||0,prio:2})},thunder(t){sx('el_thunder',{t:t||0,prio:3})},
  holy(t){sx('el_holy',{t:t||0,prio:2,bus:inRT()?'sfx':'ui'})},dark(t){sx('el_shadow',{t:t||0,prio:2})},
  slash(t,n){for(let i=0;i<(n||1);i++)sx('sw_sword',{t:(t||0)+i*.15,prio:2})},arrow(t,n){for(let i=0;i<(n||1);i++)sx('sw_bow',{t:(t||0)+i*.1,prio:2})},
  heal(t){sx('heal',{t:t||0,prio:2,bus:inRT()?'sfx':'ui'})},buff(t){sx('buff',{t:t||0,prio:1,bus:inRT()?'sfx':'ui'})},
  hurt(t){if(inRT())return;/* 即時戰鬥：受擊音在畫面命中時播（視聽同步） */sx('hurt',{t:t||0,prio:3,p:.5})},
  miss(t){if(inRT())return;sx('evade',{t:t||0,prio:2})},
  win(){MUS.stinger('victory')},lose(){MUS.stinger('defeat')},
  enc(){if(FXOFF())return;MUS.hit()},
  ui(){sx('ui',{bus:'ui',prio:0,rv:0,dur:.05})}});

/* =================================================================================
   三、原創管弦 BGM：程序合成樂器＋編曲器（不載入任何音檔；只在需要時編譯當首曲子）
   主旋律「蒼藍誓約」（5, 1 2 3 … 的上行六度動機＋模進），登入／城鎮／首領／最終首領／古城／勝利／任務 皆為其變奏
   記譜：旋律為八分音符一格，級數 1～7（# b 升降，' 高八度，, 低八度），- 延長，. 休止；和弦每小節一個（/ 分成前後半）
   ================================================================================= */
const MODES={maj:[0,2,4,5,7,9,11],min:[0,2,3,5,7,8,10],hmin:[0,2,3,5,7,8,11],dor:[0,2,3,5,7,9,10],mix:[0,2,4,5,7,9,10],phr:[0,1,3,5,7,8,10],lyd:[0,2,4,6,7,9,11]};
const mtof=m=>440*Math.pow(2,(m-69)/12);
/* ---------- 樂器 ---------- */
const INS={
  str:{w:['sawtooth','sawtooth','sawtooth'],det:[-9,0,9],mix:[.5,.5,.5],lp:1100,kt:1.1,q:.3,at:.2,rel:.4,vib:[5.2,7,.3],rv:.7},
  vln:{w:['sawtooth','sawtooth'],det:[-6,6],mix:[.55,.55],lp:1900,kt:1.2,q:.4,at:.07,rel:.28,vib:[5.6,13,.16],rv:.6},
  cello:{w:['sawtooth','triangle'],det:[0,0],mix:[.6,.6],lp:520,kt:.9,q:.6,at:.05,rel:.2,vib:[5,6,.3],rv:.35},
  horn:{w:['sawtooth','triangle'],det:[0,4],mix:[.55,.7],lp:420,kt:.9,q:.8,fenv:2.4,at:.07,rel:.25,vib:[4.8,5,.3],rv:.55},
  tpt:{w:['sawtooth','square'],det:[0,3],mix:[.5,.18],lp:900,kt:1.4,q:.9,fenv:2,at:.04,rel:.18,vib:[5.2,6,.25],rv:.5},
  flute:{w:['sine','triangle'],det:[0,0],mix:[.8,.25],lp:4500,kt:0,q:.3,at:.06,rel:.18,vib:[5.4,14,.18],breath:.05,rv:.5},
  clar:{w:['square','sine'],det:[0,0],mix:[.28,.5],lp:1300,kt:.5,q:.5,at:.05,rel:.15,vib:[5,5,.3],rv:.5},
  oboe:{w:['sawtooth','square'],det:[0,0],mix:[.35,.15],lp:1500,kt:.6,q:3,at:.04,rel:.14,vib:[5.6,10,.2],rv:.5},
  choir:{w:['sawtooth','sawtooth'],det:[-11,11],mix:[.5,.5],lp:2600,kt:0,q:.3,at:.4,rel:.6,vib:[4.8,10,.25],form:[[700,5],[1150,6],[2600,7]],rv:.8},
  harp:{pl:1,w:['triangle','sine'],r:[1,2],mix:[.7,.25],dec:1.8,lp:3600,rv:.6},
  pizz:{pl:1,w:['triangle','sawtooth'],r:[1,1],mix:[.7,.18],dec:.32,lp:1400,rv:.4},
  glock:{pl:1,w:['sine','sine'],r:[1,2.76],mix:[.6,.18],dec:1.3,lp:9000,rv:.6},
  cel:{pl:1,w:['sine','sine','triangle'],r:[1,2,4],mix:[.55,.18,.05],dec:.9,lp:7000,rv:.6}};
function vibr(a,t,sp,oscs,end){if(!sp.vib||SET.q==='low')return;const [r,dep,dl]=sp.vib,l=a.createOscillator(),g=a.createGain();l.frequency.value=r*rr(.95,1.05);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(dep,t+dl+.25);l.connect(g);oscs.forEach(o=>g.connect(o.detune));l.start(t);l.stop(end)}
function playNote(a,dry,wet,ins,t,f,d,v,rvAmt){const sp=INS[ins];if(!sp)return;const lo=SET.q==='low';
  const g=a.createGain();g.connect(dry);if(wet&&rvAmt>0){const s=a.createGain();s.gain.value=rvAmt;g.connect(s);s.connect(wet)}
  if(sp.pl){/* 撥弦／敲擊：指數衰減 */const dec=Math.min(sp.dec,Math.max(.15,d*2.2));g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.004);g.gain.exponentialRampToValueAtTime(.0004,t+dec);
    const fl=a.createBiquadFilter();fl.type='lowpass';fl.frequency.setValueAtTime(sp.lp,t);fl.frequency.exponentialRampToValueAtTime(Math.max(300,sp.lp*.25),t+dec);fl.connect(g);
    sp.w.forEach((w,i)=>{if(lo&&i>1)return;const o=a.createOscillator(),og=a.createGain();o.type=w;o.frequency.value=f*(sp.r?sp.r[i]:1);og.gain.value=sp.mix[i];o.connect(og);og.connect(fl);o.start(t);o.stop(t+dec+.05)});return}
  const at=Math.min(sp.at,d*.7),hold=Math.max(at,d),end=t+hold+sp.rel+.05;
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+at);g.gain.setValueAtTime(v,t+hold);g.gain.exponentialRampToValueAtTime(.0004,t+hold+sp.rel);
  const fl=a.createBiquadFilter();fl.type='lowpass';const cut=Math.min(9000,sp.lp+(sp.kt||0)*f);fl.Q.value=sp.q||.4;
  if(sp.fenv){fl.frequency.setValueAtTime(cut*.4,t);fl.frequency.linearRampToValueAtTime(cut*sp.fenv,t+at+.03);fl.frequency.setTargetAtTime(cut,t+at+.03,.18)}else fl.frequency.value=cut;
  if(sp.form&&!lo){const m=a.createGain();m.gain.value=.9;sp.form.forEach(([ff,q])=>{const b=a.createBiquadFilter();b.type='bandpass';b.frequency.value=ff;b.Q.value=q;fl.connect(b);b.connect(m)});m.connect(g)}else fl.connect(g);
  const os=[];sp.w.forEach((w,i)=>{if(lo&&i>1)return;const o=a.createOscillator(),og=a.createGain();o.type=w;o.frequency.value=f;o.detune.value=(sp.det[i]||0)+rr(-2,2);og.gain.value=sp.mix[i];o.connect(og);og.connect(fl);o.start(t);o.stop(end);os.push(o)});
  vibr(a,t,sp,os,end);
  if(sp.breath&&!lo){const s=a.createBufferSource(),bf=a.createBiquadFilter(),bg=a.createGain();s.buffer=nbuf(a);s.loop=true;bf.type='bandpass';bf.frequency.value=f*2;bf.Q.value=2;bg.gain.setValueAtTime(0,t);bg.gain.linearRampToValueAtTime(v*sp.breath*4,t+.03);bg.gain.exponentialRampToValueAtTime(.0004,t+.25);s.connect(bf);bf.connect(bg);bg.connect(g);s.start(t,NR());s.stop(t+.3)}}
/* 打擊：定音鼓（依和弦根音）、大鼓、小鼓、銅鈸、吊鈸漸強、三角鐵、鑼、金屬敲擊 */
function playPerc(a,dry,wet,k,t,v,f){const o=a.createGain();o.gain.value=v;o.connect(dry);if(wet){const s=a.createGain();s.gain.value=k==='bd'?.15:.45;o.connect(s);s.connect(wet)}
  if(k==='timp'){const ff=f||73;T_(a,o,t,{f0:ff*1.03,f1:ff,fd:.08,d:1.1,v:.55});T_(a,o,t,{f0:ff*1.5,d:.5,v:.12});N_(a,o,t,{type:'lowpass',f0:320,d:.12,v:.35})}
  else if(k==='bd'){T_(a,o,t,{f0:62,f1:38,d:.6,v:.6});N_(a,o,t,{type:'lowpass',f0:160,d:.25,v:.4})}
  else if(k==='sn'){N_(a,o,t,{f0:1900,q:.7,d:.15,v:.32});T_(a,o,t,{w:'triangle',f0:195,f1:160,d:.07,v:.18})}
  else if(k==='cym'){N_(a,o,t,{type:'highpass',f0:5500,d:1.8,v:.18});N_(a,o,t,{f0:3200,q:1,d:.6,v:.08})}
  else if(k==='sus'){N_(a,o,t,{type:'highpass',f0:4800,d:1.6,v:.14,at:1.1})}
  else if(k==='tri'){T_(a,o,t,{f0:4200,d:.9,v:.05});T_(a,o,t,{f0:6150,d:.6,v:.03})}
  else if(k==='tam'){N_(a,o,t,{type:'lowpass',f0:420,f1:140,d:2.6,v:.35,at:.05});T_(a,o,t,{f0:82,d:2.2,v:.08})}
  else if(k==='metal'){metal(a,o,t,1050,.3,.06,[1,2.4,3.9])}}
/* ---------- 編曲器 ---------- */
function degM(tok,kr,mode){const m=/^([#b]?)([1-7])([',]*)$/.exec(tok);if(!m)return null;const sc=MODES[mode]||MODES.maj;let s=sc[+m[2]-1]+(m[1]==='#'?1:m[1]==='b'?-1:0);for(const c of m[3])s+=c==="'"?12:-12;return kr+s}
function chTones(tok,mode){const m=/^([1-7])([Mm]?)(7?)$/.exec(tok);if(!m)return [0,4,7];const d=+m[1]-1,base=mode==='hmin'?(d===4||d===6?MODES.hmin:MODES.min):(MODES[mode]||MODES.maj);
  const at=i=>{const j=d+i;return base[j%7]+12*Math.floor(j/7)};let r=at(0),t3=at(2),t5=at(4);if(m[2]==='M')t3=r+4;if(m[2]==='m')t3=r+3;const o=[r,t3,t5];if(m[3])o.push(at(6));return o}
function voice(tones,key,center){let r=key+tones[0];while(r<center-6)r+=12;while(r>=center+6)r-=12;return tones.map(x=>{let n=key+x;while(n<r)n+=12;while(n>=r+12)n-=12;return n}).sort((a,b)=>a-b)}
const PATS={
  pad:(e,sg,vc)=>e(sg.s,sg.len,vc),
  padlo:(e,sg,vc)=>e(sg.s,sg.len,[vc[0],vc[0]+7]),
  arp8:(e,sg,vc)=>{const seq=[0,1,2,3,2,1];for(let s=0,i=0;s<sg.len;s+=2,i++){const j=seq[i%6];e(sg.s+s,3,[j===3?vc[0]+12:vc[j]])}},
  arp16:(e,sg,vc)=>{const seq=[0,1,2,3,4,3,2,1];for(let s=0,i=0;s<sg.len;s++,i++){const j=seq[i%8];e(sg.s+s,2,[j>=3?vc[j-3]+12:vc[j]])}},
  pulse8:(e,sg,vc)=>{for(let s=0;s<sg.len;s+=2)e(sg.s+s,1.4,vc)},
  pulse16:(e,sg,vc)=>{for(let s=0;s<sg.len;s++)e(sg.s+s,.8,[vc[0],vc[2]||vc[1]],s%4===0?1:.72)},
  bass:(e,sg,vc)=>e(sg.s,sg.len,[vc[0]]),
  bass2:(e,sg,vc)=>{const h=sg.len/2;e(sg.s,h,[vc[0]]);e(sg.s+h,h,[vc[0]+7])},
  boct8:(e,sg,vc)=>{for(let s=0;s<sg.len;s+=2)e(sg.s+s,1.6,[vc[0]+(s%4?12:0)])},
  bdrive:(e,sg,vc)=>{const p=[1,0,1,1];for(let s=0;s<sg.len;s++)if(p[s%4])e(sg.s+s,.9,[vc[0]],s%4===0?1:.75)},
  pizz4:(e,sg,vc)=>{for(let s=0,i=0;s<sg.len;s+=4,i++)e(sg.s+s,2,[i%2?vc[0]+7:vc[0]])},
  march:(e,sg,vc)=>{const h=sg.len/2;e(sg.s,3,[vc[0]]);e(sg.s+h-2,1,[vc[0]]);e(sg.s+h,3,[vc[0]+7])}};
function compileSec(P,sec,ph0){const B=(P.beats||4)*4,ch=String(sec.ch).trim().split(/\s+/),bars=ch.length,Lst=bars*B,ev=Array.from({length:Lst},()=>[]);
  const put=(s,o)=>{ev[((s%Lst)+Lst)%Lst].push(o)};
  /* 旋律 */(sec.mel||[]).forEach(tr=>{const src=tr.n||sec.n;if(!src)return;let tk=src.replace(/\|/g,' ').trim().split(/\s+/);const u=tr.aug?4:2;
    let cur=null;tk.forEach((x,i)=>{const s=i*u;if(x==='-'){if(cur)cur.len+=u;return}if(x==='.'){cur=null;return}const m=degM(x,P.kr+12*(tr.o||0),P.mode);if(m==null){cur=null;return}
      cur={k:'n',i:tr.i,m:[m],len:u,v:tr.v||.4,ph:tr.ph||0,x1:tr.x1||0};put(s,cur)})});
  /* 和弦伴奏 */const segs=[];ch.forEach((c,b)=>{const parts=c.split('/');const L=B/parts.length;parts.forEach((p,j)=>segs.push({s:b*B+j*L,len:L,t:chTones(p,P.mode),bar:b}))});
  (sec.acc||[]).forEach(tr=>{const f=PATS[tr.p];if(!f)return;segs.forEach(sg=>{const vc=voice(sg.t,P.kr%12+48,tr.c||55);f((s,len,ms,acc)=>put(s,{k:'n',i:tr.i,m:ms,len,v:(tr.v||.3)*(acc||1),ph:tr.ph||0,x1:tr.x1||0}),sg,vc)})});
  /* 打擊 */(sec.perc||[]).forEach(tr=>{const p=tr.pat;for(let s=0;s<Lst;s++){const c=p[s%p.length];if(c==='.'||!c)continue;const sg=segs.find(g=>s>=g.s&&s<g.s+g.len)||segs[0];
      let f=0;if(tr.i==='timp'){let r=P.kr%12+36+sg.t[0];while(r>45)r-=12;while(r<36)r+=12;f=mtof(r)}
      const cres=tr.cres?(.25+.75*s/Lst):1;put(s,{k:'p',i:tr.i,v:(tr.v||.3)*(c==='X'?1.35:1)*cres,f,ph:tr.ph||0,x1:tr.x1||0})}});
  return {L:Lst,ev,B}}
const MCACHE={};
function compile(name){if(MCACHE[name])return MCACHE[name];const P=SCORE[name];if(!P)return null;const o={name,P,bpm:P.bpm,loop:compileSec(P,P),once:!!P.once,g:P.g||.5};if(P.intro)o.intro=compileSec(P,Object.assign({},P.intro));return MCACHE[name]=o}
/* ---------- 曲目 ---------- */
const TH="5, - 1 2 3 - - 5 | 4 - 3 - 2 - - - | 6, - 2 3 4 - - 6 | 5 - - - - - . . | 1' - 7 6 5 - 3 - | 4 - 5 6 5 - - - | 3 - 4 5 2 - 3 4 | 1 - - - - - . .";
const THCH="1 5 2 5 6 4 1/5 1",THCHm="1 5 4 5 6 4 1/5 1";
const SCORE={
  /* 登入主題：主旋律完整呈示（法國號＋小提琴八度），D 大調，莊嚴 */
  login:{t:'登入主題曲「蒼藍誓約」',kr:62,mode:'maj',bpm:76,g:.55,ch:THCH,n:TH,
    mel:[{i:'horn',v:.42},{i:'vln',o:1,v:.2}],
    acc:[{p:'pad',i:'str',c:57,v:.2},{p:'arp8',i:'harp',c:64,v:.2},{p:'bass',i:'cello',c:40,v:.34}],
    perc:[{i:'timp',pat:'x.......'+'.'.repeat(24),v:.4},{i:'cym',pat:'x'+'.'.repeat(127),v:.5}],
    intro:{ch:'1 5',acc:[{p:'pad',i:'str',c:57,v:.2},{p:'arp16',i:'harp',c:62,v:.16}],perc:[{i:'timp',pat:'x.x.x.x.xxxxxxxx',v:.22,cres:1},{i:'sus',pat:'.'.repeat(16)+'x'+'.'.repeat(15),v:.6}]}},
  /* 城鎮：主旋律開頭動機的輕快變奏（長笛＋撥弦），F 大調 */
  town:{t:'城鎮「晨星鎮」（主旋律變奏）',kr:65,mode:'maj',bpm:92,g:.5,ch:"1 5 1 5 4 1 5 1",
    n:"5, - 1 2 3 - 2 1 | 2 - 5, - 6, - 7, - | 1 - 3 - 5 - 4 3 | 2 - - - - - . . | 4 - 4 3 2 - 3 4 | 5 - 3 - 1 - 6, - | 7, - 2 - 4 - 3 2 | 1 - - - - - . .",
    mel:[{i:'flute',o:1,v:.34},{i:'clar',v:.14,x1:0}],
    acc:[{p:'arp8',i:'harp',c:62,v:.2},{p:'pizz4',i:'pizz',c:41,v:.32},{p:'pad',i:'str',c:57,v:.11}],
    perc:[{i:'tri',pat:'........x.......',v:.5}]},
  /* 首領：主旋律的小調變奏（銅管），第二階段加入合唱、小號八度與銅鈸 */
  boss:{t:'首領戰（主旋律小調變奏，含第二階段）',kr:62,mode:'hmin',bpm:152,g:.5,ch:THCHm,n:TH,
    mel:[{i:'horn',v:.42},{i:'tpt',o:1,v:.2,ph:2}],
    acc:[{p:'pulse16',i:'str',c:50,v:.17},{p:'bdrive',i:'cello',c:38,v:.32},{p:'pad',i:'str',c:58,v:.1,x1:1},{p:'pad',i:'choir',c:60,v:.2,ph:2}],
    perc:[{i:'timp',pat:'x.......x.x.....',v:.42},{i:'sn',pat:'....x.......x...',v:.22},{i:'bd',pat:'x.....x.x.......',v:.36},{i:'cym',pat:'x'+'.'.repeat(63),v:.45,ph:2},{i:'sn',pat:'..x...x...x..xxx',v:.12,ph:2}]},
  /* 最終首領：主旋律擴大（時值加倍）＋合唱，第二階段加入小號與快速低音 */
  final:{t:'最終首領（主旋律擴大變奏＋合唱，含第二階段）',kr:64,mode:'hmin',bpm:136,g:.5,ch:"1 1 5 5 4 4 5 5 6 6 4 4 1 5 1 1",n:TH,
    mel:[{i:'choir',v:.3,aug:1},{i:'horn',v:.3,aug:1},{i:'tpt',o:1,v:.18,aug:1,ph:2}],
    acc:[{p:'pulse16',i:'str',c:52,v:.18},{p:'bass',i:'cello',c:40,v:.32,x1:1},{p:'bdrive',i:'cello',c:40,v:.32,ph:2},{p:'pad',i:'str',c:59,v:.12}],
    perc:[{i:'timp',pat:'x.......x...x...',v:.45},{i:'bd',pat:'x.......x.......',v:.36},{i:'sn',pat:'....x.......x...',v:.18,ph:2},{i:'cym',pat:'x'+'.'.repeat(127),v:.5},{i:'tam',pat:'x'+'.'.repeat(255),v:.4}]},
  /* 普通戰鬥（原創，A 小調） */
  battle:{t:'普通戰鬥',kr:57,mode:'hmin',bpm:148,g:.5,ch:"1 4 6 5 1 6 4/5 1",
    n:"1' - 7 1' 5 - - 3 | 4 - 3 4 2 - - . | 6 - 5 6 3 - 1 2 | 3 - - 2 7, - - . | 1' - 7 1' 5 - 6 7 | 1' - 2' 3' 2' - 1' 7 | 6 - 4 6 7 - 2' 7 | 1' - - - - - . .",
    mel:[{i:'vln',v:.3},{i:'horn',o:-1,v:.22}],
    acc:[{p:'pulse16',i:'str',c:52,v:.16},{p:'boct8',i:'cello',c:36,v:.32},{p:'pad',i:'str',c:60,v:.08}],
    perc:[{i:'timp',pat:'x.......x.......',v:.36},{i:'sn',pat:'....x.......x..x',v:.18},{i:'bd',pat:'x.......x.......',v:.3},{i:'cym',pat:'x'+'.'.repeat(127),v:.4}]},
  /* 精英戰鬥（原創，D 小調，更緊湊） */
  elite:{t:'精英戰鬥',kr:62,mode:'hmin',bpm:160,g:.6,ch:"1 4 3 5 6 4 2/5 1",
    n:"5 - 5 6 5 - 3 - | 4 - 4 5 4 - 2 - | 3 - 3 4 5 - 1' - | 7 - - - - - . . | 1' - 7 6 5 - 4 3 | 4 - 5 6 5 - 3 1 | 2 - 3 4 7, - 2 - | 1 - - - - - . .",
    mel:[{i:'tpt',v:.3},{i:'vln',o:1,v:.16}],
    acc:[{p:'pulse16',i:'str',c:50,v:.17},{p:'bdrive',i:'cello',c:38,v:.32},{p:'pad',i:'choir',c:57,v:.14}],
    perc:[{i:'timp',pat:'x..x..x.x..x..x.',v:.32},{i:'sn',pat:'....x.......x.xx',v:.2},{i:'bd',pat:'x.......x.x.....',v:.36},{i:'cym',pat:'x'+'.'.repeat(63),v:.4}]},
  /* 副本／試煉之塔（原創，C 小調，神秘） */
  dungeon:{t:'副本・試煉之塔',kr:60,mode:'hmin',bpm:100,g:.5,ch:"1 1 6 5 3m 1 6 5",
    n:"1 - - 3 2 - - 7, | 1 - - - 5, - - . | 6, - - 1 7, - - 5, | 7, - - - - - . . | 3 - - 5 4 - - 2 | 3 - - - 1 - - . | 6, - 7, - 1 - 2 - | 7, - - - - - . .",
    mel:[{i:'clar',v:.32}],
    acc:[{p:'arp16',i:'cel',c:72,v:.08},{p:'pad',i:'str',c:55,v:.18},{p:'bass',i:'cello',c:36,v:.3}],
    perc:[{i:'bd',pat:'x...............',v:.18},{i:'tam',pat:'x'+'.'.repeat(63),v:.25}]},
  /* 10 地區（各自原創旋律與配器） */
  r_plain:{t:'地區 1 微風草原',kr:67,mode:'maj',bpm:108,g:.6,ch:"1 1 2 5 1 6 2/5 1",
    n:"3 - 5 - 1' - 7 6 | 5 - 3 - 2 - - - | 4 - 6 - 2' - 1' 7 | 6 - - 5 5 - . . | 3 - 5 - 1' - 7 6 | 5 - 6 7 1' - 3' - | 2' - 1' 7 6 - 7 - | 1' - - - - - . .",
    mel:[{i:'flute',v:.32},{i:'oboe',o:-1,v:.1}],acc:[{p:'arp8',i:'harp',c:62,v:.2},{p:'pad',i:'str',c:55,v:.14},{p:'pizz4',i:'pizz',c:43,v:.3}],perc:[{i:'tri',pat:'........x.......',v:.4}]},
  r_forest:{t:'地區 2 迷霧森林',kr:64,mode:'dor',bpm:88,g:.5,ch:"1 4 1 3 7 4 7/5 1",
    n:"1 - - 2 3 - 5 - | 4 - 3 - 2 - - - | 1 - - 2 3 - 6 - | 5 - - - - - . . | 7, - 1 - 2 - 3 - | 4 - - 6 5 - 3 - | 2 - 1 - 7, - 2 - | 1 - - - - - . .",
    mel:[{i:'clar',v:.3},{i:'flute',o:1,v:.12}],acc:[{p:'arp16',i:'harp',c:60,v:.14},{p:'pad',i:'str',c:52,v:.18},{p:'bass',i:'cello',c:40,v:.26}],perc:[{i:'bd',pat:'x...............',v:.14}]},
  r_mine:{t:'地區 3 廢棄礦坑',kr:60,mode:'min',bpm:96,g:.5,ch:"1 7 6 7 1 6 4/5 1",
    n:"1 - - 2 3 - 2 1 | 7, - 5, - - - . . | 6, - - 7, 1 - 2 3 | 2 - - - - - . . | 3 - 4 5 6 - 5 4 | 3 - 1 - 2 - - - | 4 - 3 2 1 - 7, 2 | 1 - - - - - . .",
    mel:[{i:'horn',v:.3}],acc:[{p:'pulse8',i:'str',c:48,v:.14},{p:'boct8',i:'cello',c:36,v:.3},{p:'pizz4',i:'pizz',c:48,v:.16}],perc:[{i:'timp',pat:'x.......x.......',v:.26},{i:'metal',pat:'....x.......x...',v:.35}]},
  r_snow:{t:'地區 4 霜雪山脈',kr:59,mode:'min',bpm:80,g:.5,ch:"1 7 6 5 3 4 7 1",
    n:"5 - - 4 3 - 1 - | 2 - 3 - 4 - - - | 3 - - 2 1 - 6, - | 7, - - - - - . . | 5 - - 6 7 - 1' - | 6 - 5 - 4 - 3 - | 4 - 3 - 2 - 7, - | 1 - - - - - . .",
    mel:[{i:'flute',o:1,v:.3}],acc:[{p:'arp8',i:'glock',c:71,v:.08},{p:'pad',i:'str',c:59,v:.2},{p:'bass',i:'cello',c:35,v:.26}],perc:[{i:'sus',pat:'.'.repeat(48)+'x'+'.'.repeat(15),v:.5}]},
  r_castle:{t:'地區 5 黑霧要塞',kr:62,mode:'hmin',bpm:116,g:.5,ch:"1 5 6 5 1 6 4/5 1",
    n:"1 - 1 2 3 - 2 1 | 7, - 1 - 5, - - - | 6, - 6, 7, 1 - 7, 6, | 5, - - - - - . . | 1 - 1 2 3 - 4 5 | 6 - 5 4 3 - 2 - | 4 - 3 2 7, - 2 - | 1 - - - - - . .",
    mel:[{i:'horn',v:.36},{i:'tpt',o:1,v:.1}],acc:[{p:'pulse8',i:'str',c:50,v:.16},{p:'march',i:'cello',c:38,v:.32}],perc:[{i:'sn',pat:'x.xxx.x.x.xxx.x.',v:.14},{i:'bd',pat:'x.......x.......',v:.28},{i:'timp',pat:'x...............',v:.26},{i:'cym',pat:'x'+'.'.repeat(127),v:.35}]},
  r_road:{t:'地區 6 灰石街道',kr:65,mode:'maj',bpm:112,g:1.05,ch:"1 5 4 1 4 1 5 1",
    n:"1 - 2 3 5 - 3 - | 2 - 1 2 3 - - - | 4 - 5 6 1' - 6 - | 5 - - - - - . . | 6 - 5 4 3 - 4 5 | 6 - 5 4 3 - 1 - | 2 - 3 4 3 - 2 - | 1 - - - - - . .",
    mel:[{i:'oboe',v:.3}],acc:[{p:'pulse8',i:'str',c:53,v:.12},{p:'pizz4',i:'pizz',c:41,v:.3},{p:'arp8',i:'harp',c:65,v:.14}],perc:[{i:'sn',pat:'..x...x...x...x.',v:.05},{i:'bd',pat:'x.......x.......',v:.16}]},
  r_archive:{t:'地區 7 王都地下書庫',kr:57,mode:'hmin',bpm:76,g:.5,ch:"1 4 4 5 1 5 4/5 1",
    n:"5 - - 1' 7 - 6 - | 5 - 3 - 4 - - - | 3 - - 6 5 - 4 - | 3 - - - 2 - . . | 1 - 2 - 3 - 4 - | 5 - 6 - 7 - 1' - | 6 - - 4 2 - 7, - | 1 - - - - - . .",
    mel:[{i:'cel',o:1,v:.2},{i:'clar',v:.22}],acc:[{p:'arp16',i:'harp',c:57,v:.12},{p:'pad',i:'str',c:57,v:.18},{p:'bass',i:'cello',c:33,v:.26}],perc:[]},
  r_dragon:{t:'地區 8 龍之山谷',kr:62,mode:'mix',bpm:100,g:.5,ch:"1 7 1 4 7 1 7/5 1",
    n:"1 - - 5, 1 - 2 3 | 4 - 3 - 7, - - - | 1 - - 5, 1 - 4 5 | 6 - - - 5 - . . | 7 - 6 5 4 - 5 6 | 5 - 4 3 2 - 1 - | 7, - 1 2 3 - 2 7, | 1 - - - - - . .",
    mel:[{i:'horn',v:.38},{i:'vln',o:1,v:.16}],acc:[{p:'pad',i:'choir',c:57,v:.14},{p:'pad',i:'str',c:50,v:.16},{p:'bass2',i:'cello',c:38,v:.3}],perc:[{i:'timp',pat:'x.......x...x...',v:.34},{i:'bd',pat:'x...............',v:.24},{i:'cym',pat:'x'+'.'.repeat(127),v:.38}]},
  r_rift:{t:'地區 9 地下裂谷',kr:61,mode:'phr',bpm:84,g:.6,ch:"1 1 6 4 1 4 2 1",
    n:"1 - - 2 1 - 7, - | 1 - - - 5, - - . | 6, - - 7, 6, - 5, - | 6, - - - 4, - - . | 1 - - 2 3 - 2 - | 4 - 3 - 2 - 1 - | 2 - - 1 7, - 6, - | 1 - - - - - . .",
    mel:[{i:'choir',v:.28},{i:'cello',o:-1,v:.22}],acc:[{p:'pulse16',i:'str',c:49,v:.09},{p:'bass',i:'cello',c:37,v:.3}],perc:[{i:'tam',pat:'x'+'.'.repeat(63),v:.3},{i:'timp',pat:'x...............',v:.26}]},
  r_oldcastle:{t:'地區 10 古城（主旋律預示）',kr:64,mode:'hmin',bpm:72,g:.5,ch:"1 5 1 5 6 4 1/5 1",
    n:"5, - 1 2 3 - - 5 | 4 - 3 - 2 - - - | 1 - 7, 1 2 - 3 - | 7, - - - - - . . | 6 - 5 4 3 - 4 5 | 6 - 5 4 3 - 2 - | 1 - 2 3 7, - 2 - | 1 - - - - - . .",
    mel:[{i:'choir',v:.26},{i:'vln',v:.2}],acc:[{p:'pad',i:'str',c:52,v:.2},{p:'bass',i:'cello',c:40,v:.3},{p:'arp8',i:'glock',c:64,v:.05}],perc:[{i:'timp',pat:'x...............',v:.24}]},
  /* 勝利／戰敗短樂章（不循環） */
  victory:{t:'勝利短樂章（主旋律開頭）',kr:60,mode:'maj',bpm:132,g:.55,once:1,ch:"1 4/5 1 1",
    n:"5, 1 2 3 5 - 3 5 | 6 - 4 6 1' - - 7 | 1' - - - - - - - | . . . . . . . .",
    mel:[{i:'tpt',v:.32},{i:'horn',o:-1,v:.24}],acc:[{p:'pad',i:'str',c:60,v:.2},{p:'bass',i:'cello',c:36,v:.3}],
    perc:[{i:'timp',pat:'x.......x.......x.x.x.xxxxxxxxxxX'+'.'.repeat(31),v:.3},{i:'cym',pat:'.'.repeat(32)+'x'+'.'.repeat(31),v:.5}]},
  defeat:{t:'戰敗短樂章',kr:57,mode:'hmin',bpm:64,g:.65,once:1,ch:"1/5 1 1",
    n:"5 - 4 - 3 - 7, - | 1 - - - - - - - | . . . . . . . .",mel:[{i:'oboe',v:.3}],acc:[{p:'pad',i:'str',c:55,v:.2},{p:'bass',i:'cello',c:33,v:.28},{p:'arp8',i:'harp',c:52,v:.08}],perc:[{i:'tam',pat:'x'+'.'.repeat(47),v:.2}]},
  /* ===== 3.2.0 新曲：岔路區域 10 首、小遊戲 6 首、世界首領、各地區首領 10 首 ===== */
  z_0:{t:'岔路 蘆葦濕地',kr:62,mode:'dor',bpm:96,beats:3,g:.55,ch:"1 4 1 5 1 3 4/5 1",
    n:"5 - - 6 5 3 | 2 - - 3 4 - | 5 - 3 2 1 - | 2 - - - . . | 5 - - 6 7 1' | 2' - 1' 7 6 - | 5 - 4 3 2 - | 1 - - - . .",
    mel:[{i:'oboe',v:.3},{i:'flute',o:1,v:.1}],acc:[{p:'arp8',i:'harp',c:60,v:.18},{p:'pad',i:'str',c:55,v:.12},{p:'bass',i:'cello',c:38,v:.26}],perc:[{i:'tri',pat:'......x.....',v:.3}]},
  z_1:{t:'岔路 螢光洞穴',kr:60,mode:'lyd',bpm:76,g:.55,ch:"1 2 1 2 6 2 5 1",
    n:"1 - 2 - 3 - 4 - | 5 - - - 3 - . . | 6 - 5 - 4 - 3 - | 2 - - - - - . . | 1' - 7 - 5 - 4 - | 3 - 4 - 5 - 7 - | 6 - 5 4 2 - 3 - | 1 - - - - - . .",
    mel:[{i:'cel',o:1,v:.22},{i:'flute',v:.16}],acc:[{p:'arp16',i:'glock',c:72,v:.05},{p:'pad',i:'str',c:55,v:.18},{p:'bass',i:'cello',c:36,v:.26}],perc:[{i:'sus',pat:'.'.repeat(112)+'x'+'.'.repeat(15),v:.4}]},
  z_2:{t:'岔路 地下溫泉',kr:65,mode:'maj',bpm:84,g:.55,ch:"1 1 4 5 4 1 2/5 1",
    n:"3 - 2 1 3 - 5 - | 6 - 5 - 3 - - - | 4 - 3 2 4 - 6 - | 5 - - - - - . . | 1' - 6 - 5 - 3 - | 4 - 3 - 2 - 1 - | 2 - 3 - 5 - 2 - | 1 - - - - - . .",
    mel:[{i:'clar',v:.3},{i:'flute',o:1,v:.08}],acc:[{p:'arp8',i:'harp',c:62,v:.2},{p:'pad',i:'str',c:57,v:.13},{p:'bass2',i:'cello',c:41,v:.24}],perc:[]},
  z_3:{t:'岔路 極光冰原',kr:61,mode:'min',bpm:70,g:.55,ch:"1 4 3 5 1 6 4/5 1",
    n:"1 - - 5 4 - 3 - | 4 - 5 - 6 - - - | 5 - - 3 2 - 1 - | 7, - - - - - . . | 1 - - 3 5 - 1' - | 7 - 6 - 5 - 4 - | 3 - 2 - 7, - 2 - | 1 - - - - - . .",
    mel:[{i:'flute',o:1,v:.3},{i:'vln',v:.1}],acc:[{p:'arp8',i:'glock',c:73,v:.07},{p:'pad',i:'choir',c:61,v:.12},{p:'pad',i:'str',c:55,v:.14},{p:'bass',i:'cello',c:37,v:.24}],perc:[{i:'sus',pat:'.'.repeat(48)+'x'+'.'.repeat(15),v:.45}]},
  z_4:{t:'岔路 失落兵工廠',kr:57,mode:'hmin',bpm:108,g:.5,ch:"1 1 4 5 6 4 7/5 1",
    n:"1 - 1 . 3 - 1 . | 4 - 3 - 2 - 7, - | 1 - 1 . 3 - 5 . | 4 - - - 3 - . . | 6 - 5 - 4 - 3 - | 4 - 3 - 2 - 1 - | 7, - 1 - 2 - 4 - | 1 - - - - - . .",
    mel:[{i:'horn',v:.34},{i:'cello',o:-1,v:.14}],acc:[{p:'pulse8',i:'str',c:50,v:.14},{p:'boct8',i:'cello',c:33,v:.28}],perc:[{i:'metal',pat:'x...x.x.x...x.x.',v:.3},{i:'timp',pat:'x.......x.......',v:.26},{i:'sn',pat:'....x.......x...',v:.1}]},
  z_5:{t:'岔路 斷橋水道',kr:64,mode:'dor',bpm:96,g:.55,ch:"1 4 7 5 1 7 4/5 1",
    n:"5 - 6 - 7 - 1' - | 6 - 5 - 4 - 3 - | 4 - 5 - 6 - 4 - | 5 - - - - - . . | 3 - 4 - 5 - 6 - | 7 - 1' - 2' - 7 - | 1' - 7 - 6 - 5 - | 1' - - - - - . .",
    mel:[{i:'flute',v:.3},{i:'clar',o:-1,v:.12}],acc:[{p:'arp16',i:'harp',c:60,v:.14},{p:'pad',i:'str',c:55,v:.14},{p:'bass',i:'cello',c:40,v:.26}],perc:[{i:'bd',pat:'x.......x.......',v:.12}]},
  z_6:{t:'岔路 禁閉藏書塔',kr:59,mode:'hmin',bpm:70,g:.55,ch:"1 5 1 5 6 4 4/5 1",
    n:"5 - - 4 3 - 2 - | 3 - - 1 7, - - - | 1 - - 2 3 - 4 - | 5 - - - - - . . | 6 - 5 - 4 - 3 - | 4 - 3 - 2 - 1 - | 2 - - 3 7, - - . | 1 - - - - - . .",
    mel:[{i:'cel',o:1,v:.2},{i:'clar',v:.22}],acc:[{p:'arp16',i:'harp',c:55,v:.1},{p:'pad',i:'str',c:55,v:.18},{p:'bass',i:'cello',c:35,v:.26}],perc:[{i:'tam',pat:'x'+'.'.repeat(127),v:.2}]},
  z_7:{t:'岔路 龍蛋孵化地',kr:62,mode:'mix',bpm:90,g:.55,ch:"1 1 4 5 4 1 7/5 1",
    n:"1 - 3 - 5 - 6 - | 5 - - 4 3 - - - | 4 - 6 - 1' - 7 - | 5 - - - - - . . | 1' - 7 - 6 - 5 - | 4 - 5 - 6 - 7 - | 1' - 5 - 3 - 2 - | 1 - - - - - . .",
    mel:[{i:'horn',v:.32},{i:'vln',o:1,v:.12}],acc:[{p:'pad',i:'choir',c:57,v:.13},{p:'arp8',i:'harp',c:62,v:.16},{p:'bass2',i:'cello',c:38,v:.26}],perc:[{i:'timp',pat:'x...............',v:.2}]},
  z_8:{t:'岔路 虛空回廊',kr:58,mode:'phr',bpm:66,g:.6,ch:"1 2 1 2 4 2 7 1",
    n:"1 - - 2 1 - - . | 7, - - 1 2 - - . | 3 - - 2 1 - 2 - | 1 - - - - - . . | 4 - - 3 2 - - . | 3 - 2 - 1 - 7, - | 1 - - 2 7, - - . | 1 - - - - - . .",
    mel:[{i:'choir',v:.28},{i:'cello',o:-1,v:.18}],acc:[{p:'pulse16',i:'str',c:46,v:.07},{p:'pad',i:'str',c:58,v:.12},{p:'bass',i:'cello',c:34,v:.28}],perc:[{i:'tam',pat:'x'+'.'.repeat(63),v:.28},{i:'metal',pat:'.'.repeat(40)+'x'+'.'.repeat(23),v:.2}]},
  z_9:{t:'岔路 英雄墓園',kr:55,mode:'hmin',bpm:66,g:.55,ch:"1 6 4 5 1 4 4/5 1",
    n:"3 - - 2 1 - 5, - | 6, - 7, - 1 - - - | 2 - - 3 4 - 3 - | 2 - - - - - . . | 5 - - 4 3 - 1 - | 6 - 5 - 4 - 3 - | 2 - 1 - 7, - 2 - | 1 - - - - - . .",
    mel:[{i:'vln',o:1,v:.26},{i:'cello',v:.2}],acc:[{p:'pad',i:'str',c:55,v:.18},{p:'pad',i:'choir',c:60,v:.08},{p:'bass',i:'cello',c:31,v:.26}],perc:[{i:'timp',pat:'x...............',v:.18}]},
  m_fish:{t:'小遊戲 湖畔釣魚',kr:67,mode:'maj',bpm:80,beats:3,g:.55,ch:"1 1 4 1 1 6 2/5 1",
    n:"3 - - 2 1 - | 2 - 3 - 5 - | 6 - - 5 3 - | 5 - - - . . | 3 - - 2 1 - | 6, - 1 - 2 - | 3 - 2 - 7, - | 1 - - - . .",
    mel:[{i:'flute',v:.3}],acc:[{p:'arp8',i:'harp',c:62,v:.2},{p:'pad',i:'str',c:57,v:.1},{p:'bass',i:'cello',c:43,v:.22}],perc:[{i:'tri',pat:'x...........',v:.25}]},
  m_farm:{t:'小遊戲 田園農場',kr:65,mode:'maj',bpm:116,g:.85,ch:"1 4 2 5 1 4 5 1",
    n:"1 1 3 5 1' - 5 - | 6 6 5 4 3 - - . | 2 2 4 6 5 - 3 - | 2 - - - 5, - . . | 1 1 3 5 1' - 5 - | 6 6 5 4 3 - 1 - | 2 - 3 4 3 - 2 - | 1 - - - - - . .",
    mel:[{i:'oboe',v:.28},{i:'clar',o:-1,v:.12}],acc:[{p:'pizz4',i:'pizz',c:41,v:.32},{p:'arp8',i:'harp',c:65,v:.13},{p:'pad',i:'str',c:57,v:.08}],perc:[{i:'tri',pat:'....x.......x...',v:.3},{i:'bd',pat:'x.......x.......',v:.12}]},
  m_dig:{t:'小遊戲 遺跡挖寶',kr:62,mode:'dor',bpm:104,g:.65,ch:"1 7 1 4 4 7 4/5 1",
    n:"1 . 1 2 3 - 1 . | 4 . 3 2 1 - 7, . | 1 . 1 2 3 - 5 . | 4 - - - 3 - . . | 5 . 4 3 4 - 2 . | 3 . 2 1 2 - 7, . | 1 . 2 3 4 - 2 . | 1 - - - - - . .",
    mel:[{i:'clar',v:.3},{i:'pizz',o:1,v:.14}],acc:[{p:'pizz4',i:'pizz',c:38,v:.3},{p:'pad',i:'str',c:55,v:.1}],perc:[{i:'metal',pat:'....x.......x...',v:.16},{i:'bd',pat:'x.....x.........',v:.14}]},
  m_kit:{t:'小遊戲 創意廚房',kr:70,mode:'maj',bpm:128,g:.75,ch:"1 5 1 5 1 5 4/5 1",
    n:"5 . 5 . 6 5 3 . | 4 . 4 . 5 4 2 . | 3 . 3 . 4 3 1 . | 2 - - - 5, . . . | 5 . 5 . 6 5 3 . | 4 . 4 . 5 4 2 . | 3 . 1' . 7 . 2 . | 1 - - - - - . .",
    mel:[{i:'flute',v:.28},{i:'glock',v:.08}],acc:[{p:'pizz4',i:'pizz',c:46,v:.32},{p:'pulse8',i:'pizz',c:58,v:.1}],perc:[{i:'sn',pat:'....x.......x...',v:.07},{i:'tri',pat:'..x...x...x...x.',v:.18}]},
  m_pet:{t:'小遊戲 寵物小屋',kr:72,mode:'maj',bpm:100,g:.8,ch:"1 4 2 5 1 4 5 1",
    n:"1 - 3 - 5 - 3 - | 4 - 6 - 5 - - - | 4 - 3 - 2 - 6, - | 7, - 2 - 5 - - - | 1 - 3 - 5 - 3 - | 4 - 6 - 1' - 6 - | 5 - 3 - 2 - 7, - | 1 - - - - - . .",
    mel:[{i:'glock',v:.22},{i:'flute',o:-1,v:.18}],acc:[{p:'arp8',i:'harp',c:62,v:.16},{p:'pizz4',i:'pizz',c:48,v:.24}],perc:[{i:'tri',pat:'........x.......',v:.3}]},
  m_petb:{t:'小遊戲 寵物對戰',kr:64,mode:'mix',bpm:146,g:.65,ch:"1 7 1 5 4 7 4/5 1",
    n:"1 - 1 2 3 - 5 - | 7 - 6 5 4 - 2 - | 3 - 3 4 5 - 1' - | 7 - - - 5 - . . | 1' - 7 6 5 - 4 3 | 4 - 5 6 7 - 5 - | 6 - 5 4 2 - 7, - | 1 - - - - - . .",
    mel:[{i:'tpt',v:.28},{i:'vln',o:1,v:.12}],acc:[{p:'pulse16',i:'str',c:52,v:.14},{p:'boct8',i:'cello',c:40,v:.28}],perc:[{i:'sn',pat:'....x.......x..x',v:.16},{i:'bd',pat:'x.......x.x.....',v:.28},{i:'cym',pat:'x'+'.'.repeat(127),v:.35}]},
  wboss:{t:'世界首領（含第二階段）',kr:60,mode:'hmin',bpm:140,g:.5,ch:"1 4 6 5 1 6 4/5 1",
    n:"1 - - 1 5 - - 3 | 4 - 3 - 2 - 7, - | 1 - - 1 6 - - 5 | 5 - - - - - . . | 1' - 7 6 5 - 4 3 | 4 - 5 6 5 - 3 - | 2 - 1 7, 2 - 5 - | 1 - - - - - . .",
    mel:[{i:'choir',v:.26},{i:'horn',v:.34},{i:'tpt',o:1,v:.18,ph:2}],
    acc:[{p:'pulse16',i:'str',c:51,v:.17},{p:'bdrive',i:'cello',c:36,v:.32},{p:'pad',i:'choir',c:58,v:.16,ph:2}],
    perc:[{i:'timp',pat:'x.......x.x.x...',v:.42},{i:'bd',pat:'x.....x.x.......',v:.36},{i:'sn',pat:'....x.......x.xx',v:.2},{i:'cym',pat:'x'+'.'.repeat(63),v:.45},{i:'tam',pat:'x'+'.'.repeat(255),v:.35,ph:2}]}};
/* 各地區首領：取該地區主題旋律改成戰鬥調式＋首領配器（主題動機一聽就知道是哪一區），血量一半進第二階段 */
[['r_plain','hmin',150,'horn'],['r_forest','dor',144,'vln'],['r_mine','hmin',148,'horn'],['r_snow','min',138,'vln'],['r_castle','hmin',156,'tpt'],
 ['r_road','hmin',150,'horn'],['r_archive','hmin',140,'vln'],['r_dragon','mix',150,'horn'],['r_rift','phr',136,'choir'],['r_oldcastle','hmin',146,'horn']].forEach(([r,mode,bpm,lead],i)=>{const R=SCORE[r];if(!R)return;
  SCORE['bs_'+i]={t:'首領戰 '+R.t.replace(/^地區 \d+ /,'').replace(/（.*）/,''),kr:R.kr,mode,bpm,g:.5,ch:R.ch,n:R.n,
    mel:[{i:lead,v:.38},{i:lead==='tpt'?'horn':'tpt',o:lead==='tpt'?-1:1,v:.18,ph:2}],
    acc:[{p:'pulse16',i:'str',c:50,v:.16},{p:i%2?'bdrive':'boct8',i:'cello',c:37,v:.32},{p:'pad',i:'str',c:58,v:.09,x1:1},{p:'pad',i:'choir',c:60,v:.18,ph:2}],
    perc:[{i:'timp',pat:i%2?'x.......x.x.....':'x...x...x.......',v:.4},{i:'sn',pat:'....x.......x...',v:.2},{i:'bd',pat:'x.....x.x.......',v:.34},{i:'cym',pat:'x'+'.'.repeat(63),v:.42,ph:2},{i:'sn',pat:'..x...x...x..xxx',v:.12,ph:2}].concat(r==='r_mine'?[{i:'metal',pat:'..x.......x.....',v:.25}]:r==='r_rift'||r==='r_archive'?[{i:'tam',pat:'x'+'.'.repeat(127),v:.3}]:[])}});

const REGION_ORDER=['r_plain','r_forest','r_mine','r_snow','r_castle','r_road','r_archive','r_dragon','r_rift','r_oldcastle'];
const FINALB=new Set(['castleguard','elderdragon_final','abysslord']);
/* ---------- 播放器：預排程（lookahead）、循環接點、淡入淡出、首領階段、短樂章 ---------- */
const MUS={cur:null,old:[],queue:undefined,holdEnd:0,timer:0,name:null};
function schedSec(a,p,sec,tEnd){const sd=60/p.spec.bpm/4;while(p.nt<tEnd){const evs=sec.ev[p.step]||[];const t=p.nt;
    for(const e of evs){if(e.ph&&e.ph>p.ph)continue;if(e.x1&&p.ph>1)continue;const v=e.v*rr(.94,1.04);
      if(e.k==='p')playPerc(a,p.dry,p.wet,e.i,t,v,e.f);else{const sp=INS[e.i];e.m.forEach(m=>playNote(a,p.dry,p.wet,e.i,t+rr(0,.008),mtof(m),e.len*sd*.96,v/Math.sqrt(e.m.length),sp?sp.rv:.5))}}
    p.nt+=sd;p.step++;if(p.step>=sec.L)return true}return false}
function schedP(a,p,tEnd){/* 回傳 false＝這首播完了（短樂章） */
  for(let g=0;g<4&&p.nt<tEnd;g++){if(p.inIntro){if(schedSec(a,p,p.spec.intro,tEnd)){p.inIntro=0;p.step=0}}
    else{/* 首領階段：只在小節開頭切換 */if(p.step%p.spec.loop.B===0&&p.want&&p.want!==p.ph)p.ph=p.want;
      if(schedSec(a,p,p.spec.loop,tEnd)){if(p.spec.once){p.end=p.nt;return false}p.step=0}}}return true}
function newP(a,name,fade){const spec=compile(name);if(!spec)return null;const X=a.__fx,t=a.currentTime;const pg=a.createGain();pg.gain.setValueAtTime(0,t);pg.gain.linearRampToValueAtTime(spec.g,t+Math.max(.02,fade));
  pg.connect(X.mus);const wet=a.createGain();wet.gain.value=1;pg.connect(wet);wet.connect(X.mrv);
  return {name,spec,dry:pg,wet:null,pg,step:0,inIntro:!!spec.intro,nt:t+.08,ph:1,want:1}}
function fadeOut(a,p,fade){const t=a.currentTime,g=p.pg.gain;g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);g.linearRampToValueAtTime(0,t+fade);p.dead=t+fade;MUS.old.push(p)}
function musTick(){const a=E.a;if(!a||!a.__fx||a.state!=='running'||E.off)return;const la=a.currentTime+.3;
  MUS.old=MUS.old.filter(p=>{if(a.currentTime>p.dead+.1){try{p.pg.disconnect()}catch(e){}return false}schedP(a,p,Math.min(la,p.dead));return true});
  const p=MUS.cur;if(!p)return;if(p.nt<a.currentTime-.2)p.nt=a.currentTime+.05;/* 分頁切回：不補播積欠的音符 */
  if(p.spec.P===SCORE.boss||p.spec.P===SCORE.final){try{p.want=(typeof B!=='undefined'&&B&&B.max&&B.hp/B.max<=.5)?2:1}catch(e){}}
  if(!schedP(a,p,la)){MUS.cur=null;MUS.holdEnd=p.end;MUS.old.push(Object.assign(p,{dead:p.end+2}));const q=MUS.queue;MUS.queue=undefined;nST(()=>{if(!MUS.cur)MUS.play(q===undefined?MUS.name:q,1.6)},Math.max(0,(p.end-a.currentTime-.3)*1000))}}
MUS.play=function(name,fade){if(name==='title')name='login';
  MUS.name=name;try{if(typeof BGMCUR!=='undefined')BGMCUR=name}catch(e){}
  const a=A();if(!a||!a.__fx)return;if(!MUS.timer)MUS.timer=setInterval(musTick,25);
  if(MUS.cur&&MUS.cur.spec.once){MUS.queue=name;return}
  if(MUS.cur&&MUS.cur.name===name)return;
  const isB=n=>/^(battle|elite|boss|final)$/.test(n||'');
  const fo=MUS.cur?(isB(name)?.35:1.2):0,fi=fade!=null?fade:(isB(name)?.25:1.5);
  if(MUS.cur)fadeOut(a,MUS.cur,fo);MUS.cur=null;if(!name||!SCORE[name])return;
  MUS.cur=newP(a,name,fi);musTick()};
MUS.stinger=function(n){if(FXOFF())return;if(SET.style==='retro'){try{(n==='victory'?SFX8.win:SFX8.lose)()}catch(e){}return}const a=A();if(!a||!a.__fx)return;if(!MUS.timer)MUS.timer=setInterval(musTick,25);
  if(MUS.cur){MUS.queue=MUS.cur.spec.once?MUS.queue:undefined;fadeOut(a,MUS.cur,.25)}MUS.cur=newP(a,n,.02);musTick()};
/* 遭遇：管弦重音（定音鼓＋銅管和弦＋銅鈸） */
MUS.hit=function(){const a=A();if(!a||!a.__fx)return;const X=a.__fx,t=a.currentTime+.02;playPerc(a,X.mus,X.mrv,'timp',t,.5,73.4);playPerc(a,X.mus,X.mrv,'cym',t,.35);[50,57,62,65].forEach(m=>playNote(a,X.mus,X.mrv,'tpt',t,mtof(m),.32,.08,.4))};
/* 場景 → 曲目 */
function sceneName(){try{if(typeof S==='undefined'||!S)return 'login';
  const RA=typeof RUN!=='undefined'&&RUN&&Number.isInteger(RUN.area)?cl(RUN.area,0,9):null;
  if(typeof B!=='undefined'&&B){if(B.wb36)return 'wboss';if(B.kind==='boss'||B.id==='shadow'){if(FINALB.has(B.id)||(RA===9&&B.kind==='boss'))return 'final';return RA!=null&&!RUN.tower&&!RUN.trial&&SCORE['bs_'+RA]?'bs_'+RA:'boss'}if(B.kind==='elite'||B.nm||B.mut)return 'elite';return 'battle'}
  /* 3.2.0 小遊戲各有自己的曲子 */
  const M=typeof MODAL!=='undefined'&&MODAL&&MODAL.k;if(M){if(M==='fish37')return 'm_fish';if(M==='farm37')return 'm_farm';if(M==='dig37')return 'm_dig';
    if(M==='inn'&&typeof INTAB!=='undefined'&&INTAB==='kit')return 'm_kit';if(M==='pet37')return (S.pb37&&!S.pb37.end)?'m_petb':'m_pet'}
  if(typeof RUN!=='undefined'&&RUN){if(RUN.tower||RUN.dg||RUN.trial)return 'dungeon';if(RUN.map&&RUN.map.loc===7&&SCORE['z_'+RA])return 'z_'+RA;return REGION_ORDER[RA|0]}
  return 'town'}catch(e){return 'town'}}
/* 舊 8-bit 曲的排程器：只在「復古」風格且曲名存在時執行（避免與新曲名混用時出錯） */
if(typeof bgmTick==='function'){const _bt=bgmTick;bgmTick=function(){try{if(SET.style!=='retro'||typeof BGM==='undefined'||!BGM[BGMCUR]){if(typeof BGMTIMER!=='undefined'&&BGMTIMER&&SET.style!=='retro'){clearInterval(BGMTIMER);BGMTIMER=null}return}}catch(e){return}return _bt.apply(this,arguments)}}
/* 本檔載入前，index.html 開機的 render() 可能已經用舊排程器開始播 8-bit 曲：停掉，避免新舊音樂同時播放 */
const stopOld=()=>{try{if(typeof BGMTIMER!=='undefined'&&BGMTIMER){clearInterval(BGMTIMER);BGMTIMER=null}}catch(e){}};stopOld();
if(typeof bgm==='function'&&typeof bgmAuto==='function'){const _bgm=bgm,_auto=bgmAuto;
  bgm=function(name){if(SET.style==='retro'){if(MUS.cur||MUS.name){MUS.play(null);MUS.name=null;try{BGMCUR=null}catch(e){}}return _bgm(name)}stopOld();if(typeof BGMOFF!=='undefined'&&BGMOFF)name=null;try{_bgm(null)}catch(e){}MUS.play(name&&SCORE[name]?name:name?sceneName():null)};
  bgmAuto=function(){if(SET.style==='retro'){if(MUS.cur||MUS.name){MUS.play(null);MUS.name=null;try{BGMCUR=null}catch(e){}}return _auto()}stopOld();if(typeof BGMOFF!=='undefined'&&BGMOFF){MUS.play(null);return}MUS.play(sceneName())}}

/* =================================================================================
   四、戰鬥演出：前置 → 蓄力 → 揮擊／施法 → 命中 → 命中停頓 → 受擊反應 → 局部震動 → 傷害數字 → 暴擊 → 收招 → 倒地
   ================================================================================= */
/* ---------- 分類：重量、武器、流派、魔物族群 ---------- */
const JOBW={J01:'sword',J02:'elem',J03:'bow',J04:'holy',J05:'shield',J06:'axe',J07:'elem',J08:'shadow',J09:'bow',J10:'dagger',J11:'holy',J12:'hammer',J13:'dual'};
const CLSW={swordsman:'sword',mage:'elem',ranger:'bow',cleric:'holy',knight:'shield',berserker:'axe',archmage:'elem',warlock:'shadow',sniper:'bow',assassin:'dagger',bishop:'holy',templar:'hammer',dual:'dual'};
const MAGIC={elem:1,holy:1,shadow:1};
function wpOf(k){const x=k&&typeof SK!=='undefined'&&SK[k];let w=x?JOBW[k.slice(0,3)]:CLSW[(typeof S!=='undefined'&&S&&(S.adv||S.cls))||'']||'sword';if(!w)w='sword';
  if(x){const n=x.n||'';if(w==='sword'&&/蓄力|重/.test(n))w='great';if(w==='shield'&&!/盾/.test(n))w=/重|破甲/.test(n)?'great':'sword'}return w}
/* 元素（音色／特效）：技能名稱、效果、標籤 */
function elOf(k){const x=k&&typeof SK!=='undefined'&&SK[k];const w=wpOf(k);if(!x)return w==='elem'?'arcane':w==='holy'?'holy':w==='shadow'?'shadow':'';
  const t=(x.n||'')+(x.fx||'')+(x.tags||[]).join('');
  if(/炎|火|焰|爆裂|灼/.test(t))return 'fire';if(/冰|寒|霜|凍/.test(t))return 'ice';if(/雷|電/.test(t))return 'thunder';if(/毒/.test(t)&&MAGIC[w])return 'poison';
  if(w==='holy'||/聖|審判|裁決|光/.test(t)&&w!=='bow')return MAGIC[w]||w==='hammer'?'holy':'';if(w==='shadow'||/暗|蝕|咒|噬|腐/.test(t))return MAGIC[w]?'shadow':'';if(w==='elem')return 'arcane';return ''}
/* 重量：輕型／一般／重型／強力招式；無傷害（治療、增益、護盾）＝soft（不用重擊震動） */
function wOf(k,fx){if(!k)return 'light';const x=typeof SK!=='undefined'&&SK[k];if(!x)return 'normal';if(!x.dmg||!x.pow||fx&&fx.d==null)return 'soft';
  const tg=(x.tags||[]).join('');if(/蓄力/.test(tg)||x.pow>=1.85)return 'ult';if(x.pow>=1.5)return 'heavy';if(x.pow<=1&&x.tg==='單體'&&!(x.dmg.h>1))return 'light';return 'normal'}
const HSR={light:[20,35],normal:[40,60],heavy:[65,90],crit:[80,110],ult:[100,130],soft:[0,0]};
function hsMs(w,cr,dead,str){if(!SET.hs)return 0;let k=w;if(cr&&w!=='ult')k='crit';const r=HSR[k]||HSR.normal;return Math.round(dead?r[1]:r[0]+(r[1]-r[0])*cl(str,0,1))}
const SHK={soft:0,light:1.5,normal:3,heavy:5,crit:6,ult:8};
const FAMS={beast:'beast',undead:'undead',golem:'golem',machine:'machine',dragon:'dragon',demon:'demon',elemental:'elemental',human:'human',slime:'slime',plant:'plant',insect:'insect'};
function famOf(id){if(!id)return 'beast';let r='beast';try{r=raceOf(id)}catch(e){}const n=((typeof MOBS!=='undefined'&&MOBS[id]&&MOBS[id].n)||(typeof MVAR!=='undefined'&&MVAR[id]&&MVAR[id].n)||'')+id;
  if(r==='construct')return /rust|weather|mech|gear|clock|drill|機|械|齒輪|發條|砲/.test(n)?'machine':'golem';
  if(r==='flyer'||r==='beast'){if(/龍|drake|wyvern|dragon/.test(n))return 'dragon';if(/魔(?!物)|鬼|demon|imp|abyss/.test(n))return 'demon';if(/靈|精|sprite|wisp|元素/.test(n))return 'elemental';if(/骨|亡|魂|wraith|ghost|skele|屍/.test(n))return 'undead';if(/傀儡|魔像|golem|石像/.test(n))return 'golem';if(/機|械|砲|機關/.test(n))return 'machine';return 'beast'}
  return {humanoid:'human',slime:'slime',plant:'plant',insect:'insect',undead:'undead',dragon:'dragon',demon:'demon',elemental:'elemental'}[r]||'beast'}
const kn=(pre,f)=>L[pre+f]?pre+f:L[pre+({slime:'beast',plant:'beast',insect:'beast'}[f]||'beast')]?pre+({slime:'beast',plant:'beast',insect:'beast'}[f]||'beast'):pre+'beast';
const COLS={sword:'#9fd0ff',great:'#cfe0ff',axe:'#ff7a3a',dual:'#5aa0ff',dagger:'#c99aff',bow:'#ffe9b0',hammer:'#ffd34a',shield:'#bfe2ff',fire:'#ff8a2a',ice:'#8fdcff',thunder:'#fff3a0',holy:'#ffe68a',shadow:'#a060ff',arcane:'#cfd8ff',poison:'#9fe060'};
/* ---------- 注入樣式（只加演出用 class，不動版面） ---------- */
{const css=`
#rtb.fxhs #xfield *,#rtb.fxhs #xfield,#rtb.fxhs .bhc,#rtb.fxhs .bhc *{animation-play-state:paused!important}
#rtb .fxcf{position:absolute;inset:0;pointer-events:none;mix-blend-mode:screen;animation:fxcf .32s ease-out forwards}
@keyframes fxcf{0%{opacity:0}12%{opacity:1}100%{opacity:0}}
#rtb .pop{animation-name:fxpop!important;animation-duration:1.05s!important;animation-timing-function:linear!important;animation-fill-mode:forwards!important}
@keyframes fxpop{0%{opacity:0;transform:translate(-50%,6px) scale(1.9)}7%{opacity:1;transform:translate(-50%,0) scale(.88)}13%{transform:translate(-50%,-2px) scale(1.08)}20%{transform:translate(-50%,-3px) scale(1)}70%{opacity:1;transform:translate(calc(-50% + var(--dx,0px)*.4),-18px) scale(1)}100%{opacity:0;transform:translate(calc(-50% + var(--dx,0px)),-34px) scale(.92)}}
#rtb .pop.c{animation-name:fxpopc!important;animation-duration:1.3s!important}
@keyframes fxpopc{0%{opacity:0;transform:translate(-50%,0) scale(2.7) rotate(-6deg);filter:brightness(3)}6%{opacity:1;transform:translate(-50%,0) scale(.84) rotate(2deg)}10%{transform:translate(calc(-50% + 4px),0) scale(1.16)}14%{transform:translate(calc(-50% - 4px),0) scale(1.06)}18%{transform:translate(-50%,0) scale(1.12);filter:brightness(1.5)}30%{transform:translate(-50%,-2px) scale(1.05);filter:none}76%{opacity:1;transform:translate(-50%,-16px) scale(1.05)}100%{opacity:0;transform:translate(-50%,-30px) scale(1)}}
#rtb .pop.h{animation-name:fxpoph!important;animation-duration:1.15s!important}
@keyframes fxpoph{0%{opacity:0;transform:translate(-50%,8px) scale(.8)}15%{opacity:1;transform:translate(-50%,0) scale(1.05)}25%{transform:translate(-50%,-2px) scale(1)}75%{opacity:1}100%{opacity:0;transform:translate(-50%,-28px)}}
#rtb .pop.d{animation-name:fxpopd!important;animation-duration:.95s!important;font-size:18px}
@keyframes fxpopd{0%{opacity:0;transform:translate(-50%,0) scale(.7)}15%{opacity:.95;transform:translate(-50%,-2px) scale(1)}100%{opacity:0;transform:translate(calc(-50% + var(--dx,0px)*.5),-22px)}}
#rtb .pop.k{animation-name:fxpopk!important;animation-duration:1.05s!important}
@keyframes fxpopk{0%{opacity:0;transform:translate(-50%,-10px) scale(1.6)}8%{opacity:1;transform:translate(calc(-50% - 3px),0) scale(.95)}14%{transform:translate(calc(-50% + 3px),0) scale(1.05)}20%{transform:translate(-50%,0) scale(1)}75%{opacity:1;transform:translate(-50%,8px)}100%{opacity:0;transform:translate(-50%,14px)}}
body.fx-rm #rtb .pop{animation-name:fxpoprm!important;animation-duration:1s!important}
@keyframes fxpoprm{0%{opacity:0}10%{opacity:1}80%{opacity:1}100%{opacity:0}}
body.fx-nodmg #rtb .pop:not(.t):not(.m):not(.p){display:none!important}
#rtb .bec.fxko .eart .art img{animation:fxko-beast .9s ease-in forwards}
#rtb .bec.fxko-undead .eart .art img{animation-name:fxko-undead!important;animation-duration:1.1s!important}
#rtb .bec.fxko-golem .eart .art img{animation-name:fxko-golem!important;animation-duration:1s!important}
#rtb .bec.fxko-machine .eart .art img{animation-name:fxko-machine!important;animation-duration:1.1s!important}
#rtb .bec.fxko-dragon .eart .art img{animation-name:fxko-dragon!important;animation-duration:1.4s!important}
#rtb .bec.fxko-demon .eart .art img{animation-name:fxko-demon!important;animation-duration:1.1s!important}
#rtb .bec.fxko-elemental .eart .art img{animation-name:fxko-elemental!important;animation-duration:.8s!important}
@keyframes fxko-beast{0%{transform:none;filter:brightness(2)}20%{filter:none}100%{transform:translate(10%,8%) rotate(8deg);opacity:.75;filter:grayscale(.6)}}
@keyframes fxko-undead{0%{filter:brightness(2.4);opacity:1}30%{opacity:.4}45%{opacity:.85}100%{transform:translateY(-8%) scale(1.04);opacity:.15;filter:grayscale(1) brightness(1.4)}}
@keyframes fxko-golem{0%{transform:none;filter:brightness(1.8)}20%{transform:translateX(-2%)}30%{transform:translateX(2%)}40%{transform:none}100%{transform:translateY(10%) scaleY(.9);opacity:.7;filter:grayscale(.8) brightness(.8)}}
@keyframes fxko-machine{0%{filter:brightness(2.2) hue-rotate(30deg)}10%{filter:brightness(.5)}20%{filter:brightness(2)}30%{filter:brightness(.6)}45%{transform:none;filter:brightness(1.4)}100%{transform:translateY(9%) rotate(-6deg);opacity:.7;filter:grayscale(1) brightness(.7)}}
@keyframes fxko-dragon{0%{transform:none;filter:brightness(2.2)}30%{transform:translateY(-3%) rotate(-3deg);filter:brightness(1.3)}100%{transform:translateY(12%) rotate(6deg);opacity:.7;filter:grayscale(.7)}}
@keyframes fxko-demon{0%{transform:none;filter:brightness(2) saturate(2)}40%{transform:skewX(8deg) scale(1.03);filter:brightness(.4) hue-rotate(-30deg)}100%{transform:scale(.7);opacity:.1;filter:brightness(0)}}
@keyframes fxko-elemental{0%{transform:none;filter:brightness(2.4)}40%{transform:scale(1.12);opacity:.8}100%{transform:scale(1.35);opacity:0;filter:brightness(3) blur(3px)}}
body.fx-rm #rtb .bec.fxko .eart .art img{animation:none!important;opacity:.6}
.panel.fxset .fxr{display:flex;align-items:center;gap:8px;margin:6px 0;font-size:13px}.panel.fxset .fxr span{flex:0 0 7.5em}.panel.fxset .fxr input{flex:1 1 auto;min-width:0}.panel.fxset .fxr b{flex:0 0 2.6em;text-align:right;font-variant-numeric:tabular-nums}
.panel.fxset .fxg{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.panel.fxset .fxg .btn{flex:1 1 30%}.panel.fxset .btn.on{outline:2px solid var(--exp,#ecd08a)}
.panel.fxset details{margin-top:8px}.panel.fxset summary{cursor:pointer;font-weight:700}`;
 const st=D.createElement('style');st.id='fxa-css';st.textContent=css;(D.head||D.documentElement).appendChild(st)}
/* ---------- 畫面工具 ---------- */
const rtbEl=()=>$q('#rtb'),foeImg=()=>$q('#rtb .bec.big .eart .art img:not(.under)'),heroEl=()=>$q('#rtb .bhc .hpt')||$q('#rtb .bhc');
let hsEnd=0;
function freeze(ms){const r=rtbEl();if(!r||ms<=0)return;const e=pnow()+ms;if(e<=hsEnd)return;hsEnd=e;r.classList.add('fxhs');nST(()=>{if(pnow()>=hsEnd-2)r.classList.remove('fxhs')},ms)}
function shake(px,dur,dir,vert){if(px<=0)return;const els=[$q('#xscene'),$q('#xew')].filter(Boolean);if(!els.length)return;const k=[{transform:'translate(0,0)'}],n=6;
  for(let i=1;i<=n;i++){const d=Math.pow(1-i/(n+1),1.4),s=i%2?1:-1;k.push({transform:`translate(${(vert?.35:1)*s*px*d*(dir||1)}px,${(vert?1:.4)*-s*px*d}px)`})}k.push({transform:'translate(0,0)'});
  els.forEach(e=>{try{e.animate(k,{duration:dur,easing:'ease-out',composite:'add'})}catch(x){try{e.animate(k,{duration:dur,easing:'ease-out'})}catch(y){}}})}
/* 受擊反應（族群） */
function reactKF(f,K,dir){const R=2+K*.25;switch(f){
  case 'undead':return [{opacity:1,transform:'none'},{opacity:.35,transform:`translateX(${dir*K*.5}px)`,offset:.15},{opacity:.9,transform:`translateX(${-dir*K*.3}px)`,offset:.3},{opacity:.5,offset:.45},{opacity:1,transform:'none'}];
  case 'golem':return [{transform:'none'},{transform:`translateX(${dir*K*.25}px) scale(1.01,.99)`,offset:.1},{transform:`translateX(${-dir*K*.2}px)`,offset:.2},{transform:`translateX(${dir*K*.15}px)`,offset:.3},{transform:`translateX(${-dir*K*.08}px)`,offset:.42},{transform:'none'}];
  case 'machine':return [{transform:'none',filter:'none'},{transform:`translate(${dir*K*.4}px,-1px)`,filter:'brightness(1.8) hue-rotate(25deg)',offset:.08},{transform:`translate(${-dir*K*.3}px,1px)`,filter:'none',offset:.16},{transform:`translate(${dir*K*.25}px,0)`,filter:'brightness(1.5)',offset:.24},{transform:`translate(${-dir*K*.1}px,0)`,filter:'none',offset:.34},{transform:'none',filter:'none'}];
  case 'dragon':return [{transform:'none'},{transform:`translate(${dir*K*.8}px,-3px) rotate(${dir*R*1.2}deg) scale(1.03)`,offset:.16},{transform:`translateX(${-dir*K*.25}px) rotate(${-dir*R*.4}deg)`,offset:.45},{transform:'none'}];
  case 'demon':return [{transform:'none',filter:'none'},{transform:`translateX(${dir*K*.7}px) skewX(${-dir*8}deg)`,filter:'saturate(2) hue-rotate(-25deg)',offset:.14},{transform:`translateX(${-dir*K*.25}px) skewX(${dir*4}deg)`,filter:'none',offset:.38},{transform:'none',filter:'none'}];
  case 'elemental':return [{transform:'none',filter:'none'},{transform:'scale(1.09,.92)',filter:'brightness(1.8) blur(1px)',offset:.12},{transform:'scale(.95,1.06)',filter:'none',offset:.3},{transform:'scale(1.03,.98)',offset:.5},{transform:'none',filter:'none'}];
  case 'slime':return [{transform:'none'},{transform:`translateX(${dir*K*.5}px) scale(1.22,.76)`,offset:.14},{transform:'scale(.9,1.12)',offset:.35},{transform:'scale(1.04,.97)',offset:.55},{transform:'none'}];
  case 'plant':return [{transform:'none'},{transform:`rotate(${dir*R*1.6}deg)`,offset:.18},{transform:`rotate(${-dir*R*.8}deg)`,offset:.45},{transform:`rotate(${dir*R*.3}deg)`,offset:.7},{transform:'none'}];
  case 'insect':return [{transform:'none'},{transform:`translateX(${dir*K*.6}px)`,offset:.08},{transform:`translateX(${-dir*K*.4}px)`,offset:.16},{transform:`translateX(${dir*K*.2}px)`,offset:.26},{transform:'none'}];
  default:return [{transform:'none'},{transform:`translateX(${dir*K}px) rotate(${dir*R}deg) scale(1.06,.92)`,offset:.12},{transform:`translateX(${-dir*K*.32}px) rotate(${-dir*R*.35}deg) scale(.97,1.04)`,offset:.36},{transform:`translateX(${dir*K*.12}px) scale(1.01,.99)`,offset:.58},{transform:'none'}]}}
const RK={soft:4,light:6,normal:10,heavy:16,crit:18,ult:24};
function critFx(hs){const x=$q('#xfield'),sc=$q('#xscene');if(!x||!sc)return;const d=D.createElement('div');d.className='fxcf';d.style.background='radial-gradient(circle at 70% 40%,rgba(255,236,170,.55),rgba(255,190,90,.18) 35%,transparent 65%)';sc.after(d);nST(()=>d.remove(),400);
  if(!SET.rm)[sc,$q('#xew')].forEach(e=>{if(e)try{e.animate([{transform:'scale(1)'},{transform:'scale(1.035)',offset:.25},{transform:'scale(1)'}],{duration:hs+260,easing:'ease-out',composite:'add'})}catch(z){}})}
/* ---------- 粒子：沿用原本的命中粒子（火花、斬痕、衝擊波、碎石、塵土），強度改由重量決定 ---------- */
function particles(side,str,cr,dead,fxn,w){const K=PFX.kit;if(!K||K.reduce())return;const {F,H,hitFx,debris,emit,shock,phys,fog,flash,spark,later,tint,run,locate}=K,PI=Math.PI;run();locate();
  const lo=SET.q==='low'?.55:SET.q==='med'?.8:1,T=side==='foe'?F:H,gy=T[1]+(T.g!=null?T.g:(side==='foe'?.17:.3)),dir=side==='foe'?1:-1;
  const WK={soft:.4,light:.42,normal:.6,heavy:.8,ult:.95}[w]||.6,hc=side==='foe'?'#fff3c0':'#ff8a7a';hitFx(T,hc,(WK+str*.2)*lo);const n=fxn||'',el=/fire|explo/.test(n)?'fire':/ice/.test(n)?'ice':/rock/.test(n)?'rock':/water/.test(n)?'water':/poison/.test(n)?'poison':/dark|purple/.test(n)?'dark':/holy/.test(n)?'holy':/light/.test(n)?'thunder':'';
  debris(T,el,str*(cr?1.4:1)*lo,dir);
  if(!el){const P=str*(cr?1.3:1)*lo*(WK+.35),sl=/slash/.test(n),cw=/claw/.test(n),gc=sl&&/gold/.test(n)?'#ffe27a':sl&&/purple/.test(n)?'#c99aff':cw||side==='me'?'#ff8a7a':'#fff3c0';
    emit({x:T[0],y:T[1],n:Math.round(10+P*16),a0:dir>0?-1.2:1.9,a1:dir>0?1.2:4.4,s0:.5,s1:1.4+P,l0:.18,l1:.4,z0:.004,z1:.009,c:['#ffffff',gc,gc],drag:3,grow:-.6});
    if(sl||cw){for(let i=0;i<(cw?3:1);i++)later(i*40,()=>emit({x:T[0]+(i-1)*.03,y:T[1],n:12,a0:-.7+dir*.1,a1:-.55+dir*.1,s0:.6,s1:1.3,l0:.12,l1:.22,z0:.005,z1:.008,c:['#ffffff',gc],drag:6}))}
    else{shock(T,gc,.18+P*.12,.35);later(60,()=>shock(T,'#ffffff',.1+P*.08,.3))}
    phys([T[0],T[1]],'chunk',Math.round(2+P*4),{spd:[.4,1],sz:[.004,.009],life:[.6,1],dir:-PI/2+dir*.5,spread:1.1});
    if(w==='heavy'||w==='ult'||lo>=1)fog([T[0]-dir*.02,gy-.02],'rgba(225,210,180,.75)',{R:.05+P*.04,n:6,rise:.03,life:.7,a:.55})}
  /* 暴擊：金色火花＋金色衝擊環（不再整片白閃，避免蓋住魔物與預告） */
  if(cr){shock(T,'#ffe27a',.3,.4);spark(T,'#ffe27a',.24,14,.3);later(40,()=>spark(T,'#ffffff',.16,8,.22))}
  if(w==='ult'&&!SET.rm){shock(T,'#fff6d8',.3,.45)}
  if(dead){phys(T,'chunk',8,{spd:[.5,1.2],sz:[.008,.016],life:[.9,1.3],dir:-PI/2+dir*.4,spread:1});phys(T,'smoke',7,{dir:-PI/2,spread:PI,spd:[.05,.25],sz:[.03,.05],life:[.9,1.4],a:.5});later(250,()=>{fog([T[0],gy-.04],'rgba(220,210,190,.8)',{R:.1,n:8,rise:.04});flash(T,'#ffffff',.16,.35)})}}
/* 3.2.0 技能餘韻：命中後依屬性／武器留下 0.6～1.2 秒的殘留效果，招式不再一閃就沒；大招的衝擊環改成屬性色 */
function aftermath(c,str,cr,dead){const K=PFX.kit;if(!K||K.reduce()||SET.rm||!c||!c.sk||c.w==='soft')return;const {F,emit,fog,flames,crystals,auraUp,twinkle,swirl,spark,shock,later,column}=K;
  const lo=SET.q==='low'?.5:SET.q==='med'?.8:1,big=c.w==='ult'||c.w==='heavy',P=Math.min(1,(big?.75:.45)+str*.4)*lo,col=COLS[c.el]||COLS[c.wp]||'#ffffff',up=-Math.PI/2;
  if(c.w==='ult')shock(F,col,.34,.5);
  const rise=(cs,n,l,sp)=>emit({x:F[0],y:F[1]+.04,n:Math.round(n*P),a0:up-.6,a1:up+.6,s0:.08,s1:sp||.35,l0:l*.6,l1:l,z0:.003,z1:.007,c:cs,drag:1.2,grow:-.4});
  switch(c.el){
    case 'fire':flames(F,col,{n:Math.round(5+6*P),life:big?1:.7,sp:.08});for(let i=0;i<3;i++)later(120+i*160,()=>rise(['#ffd27a','#ff8a2a','#ff5a1a'],10,.9));if(big)fog(F,'rgba(255,120,40,.45)',{R:.08,n:6,rise:.05,life:1,a:.45});break;
    case 'ice':crystals(F,col,{n:big?7:5,life:big?1:.75,sp:.13});later(140,()=>twinkle(F,'#e8fbff',Math.round(6+8*P),{life:1.1,sx:.12,sy:.12}));fog(F,'rgba(200,240,255,.5)',{R:.07,n:6,rise:.01,life:.9,a:.4});break;
    case 'thunder':for(let i=0;i<(big?5:3);i++)later(90+i*130,()=>spark([F[0]+(Math.random()-.5)*.12,F[1]+(Math.random()-.5)*.12],'#fff3a0',.1+.06*P,6,.18));break;
    case 'holy':auraUp(F,col,{life:big?1.1:.8,w:big?.13:.1});later(100,()=>twinkle(F,'#fff6c8',Math.round(6+8*P),{life:1.2,sx:.1,sy:.14}));if(big)later(60,()=>column(F,col,{life:.7,w:.07}));break;
    case 'shadow':case 'poison':{const cc=c.el==='poison'?'rgba(140,220,90,.5)':'rgba(120,60,200,.55)';swirl(F,col,{life:big?1:.75,R:.12});fog(F,cc,{R:.08,n:7,rise:.02,life:1.1,a:.5});later(150,()=>emit({x:F[0],y:F[1]-.05,n:Math.round(10*P),a0:up+Math.PI-.5,a1:up+Math.PI+.5,s0:.05,s1:.2,l0:.5,l1:.9,z0:.003,z1:.006,c:[col,'#2a1040'],drag:1}));break}
    case 'arcane':twinkle(F,col,Math.round(6+8*P),{life:1,sx:.12,sy:.12});swirl(F,col,{life:.7,R:.1});break;
    default:if(c.wp==='axe'||c.wp==='hammer'||c.wp==='great'||c.wp==='shield'){fog([F[0],F[1]+.1],'rgba(220,200,170,.6)',{R:.07+.04*P,n:7,rise:.03,life:.9,a:.5});if(big)later(80,()=>shock([F[0],F[1]+.08],col,.24,.45))}
      else if(c.wp==='bow')later(80,()=>twinkle(F,col,Math.round(4+5*P),{life:.7,sx:.08,sy:.08}));
      else later(60,()=>spark(F,col,.12+.08*P,8,.25))}}
/* ---------- 命中（取代 PFX.impact）：停頓、受擊、震動、粒子、音效同一時刻 ---------- */
let CUR=null,CURF=null;const SYNC=[];
function impactSnd(c,str,cr,dead,hs){const sk=!!c.sk,pr=cr||c.w==='ult'?4:c.w==='heavy'?3:2;
  const hit=c.el?'el_'+c.el:'hi_'+c.wp;sx(hit,{prio:pr,v:sk?.6:1,p:str,rv:c.el?.35:.2});
  if(c.w==='heavy'||c.w==='ult'||(cr&&!sk))sx('low',{prio:pr,p:c.w==='ult'?1:.55,v:.9,rv:.1});
  if(cr)sx('crit',{prio:4,v:.9,rv:.3});
  if(dead&&pnow()-lastKO<1500){}else if(dead){sx(kn('ko_',c.fam),{t:hs/1000+.02,prio:3,v:.9,rv:.3,dur:1});lastKO=pnow()}else sx(kn('mh_',c.fam),{t:hs/1000+.01,prio:2,v:.75,rv:.15});
  if(cr||c.w==='heavy'||c.w==='ult')duck(c.w==='ult'?5:3.5,260)}
function present(side,c,hs,str,cr,dead){const w=cr&&c.w!=='ult'?'crit':c.w,img=side==='foe'?foeImg():$q('#rtb .bhc .hface img'),dir=side==='foe'?1:-1;
  if(hs>0)freeze(hs);
  if(img){try{if(hs>0)img.animate([{filter:'brightness(2.5) saturate(.25)',transform:'scale(1.05,.95)'},{filter:'brightness(1.7) saturate(.5)',transform:'scale(1.04,.96)'}],{duration:hs});
    const K=RK[w]||10;if(SET.rm)img.animate([{filter:'brightness(1.6)'},{filter:'none'}],{duration:200,delay:hs});else if(!dead||side==='me')img.animate(reactKF(side==='foe'?c.fam:'human',side==='me'?K*.6:K,dir),{duration:420+K*12,delay:hs,easing:'ease-out'})}catch(e){}}
  const px=(SHK[w]||0)*(side==='me'?.7:1)*shakeK();if(px>0&&c.w!=='soft')nST(()=>shake(px,200+px*22,dir,w==='heavy'||w==='ult'),hs);
  if(cr&&side==='foe')critFx(hs);
  if(dead&&side==='foe'){const card=$q('#rtb .bec.big');if(card)nST(()=>{card.classList.add('fxko','fxko-'+c.fam)},hs)}}
if(typeof PFX!=='undefined'&&PFX.impact){
  PFX.impact=function(side,str,cr,dead,fxn){if(FXOFF())return;str=cl(+str||.3,.15,1);const n=pnow();
    const fb=typeof B!=='undefined'&&B?B.id:'';
    const c=side==='foe'?(CUR&&n-CUR.t0<3000?CUR:{w:'normal',wp:wpOf(null),el:'',fam:famOf(fb)}):(CURF&&n-CURF.t0<3000?CURF:{w:'light',fam:famOf(fb)});
    const hs=hsMs(c.w,cr,dead,str);particles(side,str,cr,dead,fxn,c.w);if(side==='foe')try{aftermath(c,str,cr,dead)}catch(e){}
    if(side==='foe')impactSnd(c,str,cr,dead,hs);else{sx('hurt',{prio:3,p:str,v:.95});if(c.el)sx('el_'+c.el,{prio:2,v:.5,p:str});if(c.w==='heavy'||cr)sx('low',{prio:3,p:.6,v:.8});if(c.w==='heavy')duck(3,240)}
    present(side,c,hs,str,cr,dead);
    try{const a=E.a;if(a&&SYNC.length<200)SYNC.push({side,w:c.w,cr:!!cr,hs,vis:+n.toFixed(1),aud:+a.currentTime.toFixed(4),lat:+(((a.baseLatency||0)+(a.outputLatency||0))*1000).toFixed(1)})}catch(e){}
    try{if(typeof buzz==='function')buzz(Math.round(20+str*40))}catch(e){}
    /* 原本 impact 外層的對話氣泡 */
    try{if(side==='foe'&&cr&&!dead)nST(()=>{try{talk('crit')}catch(e){}},350);else if(side==='foe'&&!dead&&B&&B.kind&&B.hp<B.max*.25&&!B.talkNear){B.talkNear=1;nST(()=>{try{talk('near')}catch(e){}},350)}if(side==='me'&&!dead&&lowHP())nST(()=>{try{talk('low')}catch(e){}},450)}catch(e){}}}
/* ---------- 出手：包住 rtFx（只讀 B.fx，取得演出時間點），並在重建／還原時丟棄 ---------- */
let CAP=null;
if(typeof rtFx==='function'){const _rtFx=rtFx;rtFx=function(){if(typeof B==='undefined'||!B||!B.rt)return _rtFx.apply(this,arguments);
  if(FXOFF()||B.fx&&burst()){/* 重播中：演出佇列直接丟掉（與原本播放後清空相同），不顯示也不播放 */B.fx=null;if(B.pops)B.pops=[];B.allyD=0;B.allyH=0;B.allyHit=0;return 0}
  const fx=B.fx,R=B.rt;let pre=null;try{if(fx)pre=before(fx,R)}catch(e){}
  CAP=[];let hold;try{hold=_rtFx.apply(this,arguments)}finally{const cap=CAP;CAP=null;try{if(fx)after(fx,R,cap,pre)}catch(e){}}return hold}}
function before(fx,R){const n=pnow();
  if(fx.by==='me'){const k=fx.skill&&typeof SK!=='undefined'&&SK[fx.skill]?fx.skill:null;const w=wOf(k,fx),wp=wpOf(k),el=elOf(k);
    CUR={t0:n,sk:k,w,wp,el,fam:famOf(B.id),boss:B.kind==='boss'};
    const col=COLS[el]||COLS[wp]||'#cfe8ff',he=heroEl();
    /* 前置：主角往後收一下（法術系發光）；重型、強力招式加蓄力 */
    if(he&&!SET.rm&&(fx.d!=null||k))try{he.animate(MAGIC[wp]?[{filter:'none'},{filter:`drop-shadow(0 0 6px ${col}) brightness(1.25)`,offset:.5},{filter:'none'}]:[{transform:'none'},{transform:'translateX(-4px) scale(.97)',offset:.4},{transform:'translateX(5px) scale(1.03)',offset:.7},{transform:'none'}],{duration:k?360:220,easing:'ease-out'})}catch(e){}
    if(k&&(w==='heavy'||w==='ult')){sx('charge',{prio:3,p:w==='ult'?1:.35,v:.8,dur:.6});try{const K=PFX.kit;if(!K.reduce())K.charge(K.H,col,{R:w==='ult'?.13:.09,life:.42})}catch(e){}}
    return {w}}
  if(fx.by==='foe'){const lw=R.lw||{},act=!fx.stun&&(fx.d!=null||fx.miss||fx.parry||fx.evade);if(!act)return null;const dl=!fx.af&&(fx.fsk||lw.k==='big')?480:170;
    const f=fx.af?fx.af:B,fam=famOf(f.id),sm=fx.fsk&&typeof SKM!=='undefined'?SKM[fx.fsk]:null,boss=B.kind==='boss'&&!fx.af;let el='';try{el=sm?MOBEL(sm):''}catch(e){}
    const big=!fx.af&&(lw.k==='big'||lw.dg),w=boss&&big?'heavy':fx.fsk||big?'normal':'light';
    CURF={t0:n,w,fam,el:el&&el!=='phys'?(el==='dark'?'shadow':el):'',big,boss};
    sx(kn('wu_',fam),{prio:boss?3:2,v:boss?1:.8,rv:.2,dur:.6});if(sm&&/orb|beam|wave|hex|void/.test(sm.fx||''))sx(el==='fire'?'cs_fire':el==='ice'?'cs_ice':el==='thunder'?'cs_thunder':el==='dark'?'cs_shadow':'cs_arcane',{t:.05,prio:2,v:.8});
    else sx('sw_'+(fam==='golem'||fam==='dragon'?'hammer':fam==='human'?'sword':'great'),{t:Math.max(0,dl/1000-.16),prio:2,v:.7});
    if(fx.parry)sx('block',{t:dl/1000,prio:4,v:1}),nST(()=>freeze(SET.hs?60:0),dl);else if(fx.evade||fx.miss&&!fx.d)sx('evade',{t:dl/1000,prio:2});
    return {dl}}
  return null}
function after(fx,R,cap,pre){if(fx.by!=='me'||!cap)return;const nums=cap.filter(p=>p.cls===''||p.cls==='c');const k=CUR&&CUR.sk;
  /* 普攻：揮動聲對準命中（命中在數字出現的那一刻） */
  if(!k&&(fx.d!=null)){const t0=(nums[0]?nums[0].dl:200)/1000;sx('sw_'+(CUR?CUR.wp:'sword'),{t:Math.max(0,t0-.11),prio:2,v:.9})}
  /* 多段：每一下都有輕命中聲與短停頓（第一下由 impact 處理） */
  if(nums.length>2){nums.slice(1,-1).forEach(p=>{sx('hi_'+(CUR?CUR.wp:'sword'),{t:p.dl/1000,prio:2,v:.45,p:.2});nST(()=>{if(!FXOFF())freeze(SET.hs?24:0)},p.dl)})}
  /* 收招：命中後主角回位 */const he=heroEl(),last=nums.length?nums[nums.length-1].dl:0;if(he&&!SET.rm&&last)nST(()=>{try{he.animate([{transform:'translateY(-2px)'},{transform:'none'}],{duration:220,easing:'ease-out'})}catch(e){}},last+180)}
/* ---------- rtPop：收集傷害數字的時間點；被動觸發（標籤）配輕微提示音 ---------- */
let lastTag=0;
if(typeof rtPop==='function'){const _rp=rtPop;rtPop=function(el,txt,cls,dl,lab){if(FXOFF())return;if(CAP)CAP.push({dl:dl||0,cls:cls||'',txt});
  if(cls==='t'&&pnow()-lastTag>300){lastTag=pnow();sx('passive',{t:(dl||0)/1000,prio:1,v:.8,rv:.4,dur:.3})}return _rp.apply(this,arguments)}}
/* ---------- 首領／魔物技能預告（DANGER）：低音銅管漸強；首領加心跳。原本的計時器與畫面不變 ---------- */
if(typeof rtWarn==='function'){const _rw=rtWarn;rtWarn=function(n,dur){const r=_rw.apply(this,arguments);try{if(!FXOFF())sx('warn',{prio:3,p:typeof B!=='undefined'&&B&&B.kind==='boss'?1:0,v:.9,dur:1.2})}catch(e){}return r}}
/* ---------- 取得、稀有掉落、升級、任務完成 ---------- */
if(typeof toast==='function'){const _to=toast;toast=function(t){const r=_to.apply(this,arguments);try{if(!FXOFF()){const s=String(t);
  if(/^升級！/.test(s))sx('lvup',{bus:'ui',prio:3,rv:.2,dur:1.6});else if(/委託完成|任務完成|主線完成|章節完成/.test(s))sx('quest',{bus:'ui',prio:3,dur:1.6});else if(/^(取得|獲得|購買了|兌換了|合成了|開出了)/.test(s))sx('get',{bus:'ui',prio:1})}}catch(e){}return r}}
const SEEN=new WeakSet();
if(typeof dropFx==='function'){const _df=dropFx;dropFx=function(){const h=_df.apply(this,arguments);try{if(typeof DROPS!=='undefined'&&DROPS&&DROPS.length){let mx=-1,n=0;DROPS.forEach(g=>{if(g&&typeof g==='object'&&!SEEN.has(g)){SEEN.add(g);n++;mx=Math.max(mx,g.r|0)}});
  if(n&&!FXOFF())sx(mx>=4?'rare':'get',{bus:'ui',prio:mx>=4?3:1,dur:mx>=4?1.2:.4,t:.15})}}catch(e){}return h}}
/* 強化演出（enhFx 原樣保留，計時器不變）：依畫面狀態換成鐵砧聲與成功／大成功／失敗音 */
{const ef=()=>$q('.enhfx .ef-box');const s0=SFX.slash,h0=SFX.holy,u0=SFX.hurt;
  SFX.slash=function(t,n){const b=ef();if(b&&!b.matches('.ok,.great,.ng'))return sx('anvil',{bus:'ui',prio:3,rv:.3});return s0.apply(this,arguments)};
  SFX.holy=function(t){const b=ef();if(b&&b.matches('.great'))return sx('enh_great',{bus:'ui',prio:3,dur:1.4});if(b&&b.matches('.ok'))return sx('enh_ok',{bus:'ui',prio:3,dur:1});return h0.apply(this,arguments)};
  SFX.hurt=function(t){const b=ef();if(b&&b.matches('.ng'))return sx('enh_ng',{bus:'ui',prio:3,dur:1});return u0.apply(this,arguments)}}

/* =================================================================================
   五、設定畫面（設定 → 聲音與演出）＋試聽
   ================================================================================= */
const PV={bgm:null};
const SFXDEMO={
  '劍士・單手劍':()=>{sx('sw_sword',{force:1});sx('hi_sword',{t:.11,force:1,p:.4});sx('mh_beast',{t:.15,force:1})},
  '狂戰士・巨斧':()=>{sx('charge',{force:1,p:.35});sx('sw_axe',{t:.35,force:1});sx('hi_axe',{t:.6,force:1,p:.8});sx('low',{t:.6,force:1,p:.6});sx('mh_beast',{t:.68,force:1})},
  '刺客・匕首':()=>{sx('sw_dagger',{force:1});sx('hi_dagger',{t:.06,force:1});sx('sw_dagger',{t:.16,force:1,k:1.05});sx('hi_dagger',{t:.22,force:1,p:.5})},
  '法師・火／冰／雷':()=>{sx('cs_fire',{force:1});sx('el_fire',{t:.35,force:1,p:.5});sx('cs_ice',{t:1.2,force:1});sx('el_ice',{t:1.55,force:1,p:.5});sx('cs_thunder',{t:2.4,force:1});sx('el_thunder',{t:2.75,force:1,p:.5})},
  '神官・神聖':()=>{sx('cs_holy',{force:1});sx('el_holy',{t:.4,force:1,p:.5});sx('heal',{t:1.4,force:1})},
  '暴擊':()=>{sx('sw_great',{force:1});sx('hi_great',{t:.2,force:1,p:.8});sx('crit',{t:.2,force:1});sx('low',{t:.2,force:1,p:.6})},
  '格擋／迴避':()=>{sx('block',{force:1});sx('evade',{t:.7,force:1})},
  '草原首領出手':()=>{sx('warn',{force:1,p:1});sx('wu_human',{t:1.6,force:1});sx('sw_great',{t:1.8,force:1});sx('hurt',{t:1.95,force:1,p:.8});sx('low',{t:1.95,force:1,p:.6})},
  '魔物受擊（七族群）':()=>['beast','undead','golem','machine','dragon','demon','elemental'].forEach((f,i)=>sx('mh_'+f,{t:i*.55,force:1})),
  '升級／任務完成':()=>{sx('lvup',{bus:'ui',force:1});sx('quest',{bus:'ui',t:1.9,force:1})},
  '取得／稀有掉落':()=>{sx('get',{bus:'ui',force:1});sx('rare',{bus:'ui',t:.7,force:1})},
  '強化成功／失敗':()=>{sx('anvil',{bus:'ui',force:1});sx('enh_ok',{bus:'ui',t:.5,force:1});sx('anvil',{bus:'ui',t:1.6,force:1});sx('enh_ng',{bus:'ui',t:2.1,force:1})}};
function setPanel(){const pct=v=>Math.round(v*100),sl=(k,n,max)=>`<label class="fxr"><span>${n}</span><input type="range" min="0" max="${max||100}" step="5" data-fxs="${k}" value="${pct(SET[k])}"><b>${pct(SET[k])}</b></label>`,
  tg=(k,n,on,off)=>`<button class="btn ${SET[k]?'on':''}" data-fxt="${k}">${n}：${SET[k]?on:off}</button>`;
  const M=typeof MUTE!=='undefined'&&MUTE,BO=typeof BGMOFF!=='undefined'&&BGMOFF,SO=typeof SHAKEOFF!=='undefined'&&SHAKEOFF;
  return `<div class="panel fxset"><h3>聲音與演出</h3>
  <div class="row"><button class="btn grow" data-a="mute">戰鬥音效：${M?'關閉':'開啟'}</button><button class="btn grow" data-a="bgmT">音樂：${BO?'關閉':'開啟'}</button></div>
  <div class="row" style="margin-top:6px"><button class="btn grow" data-a="shakeT">畫面震動＋手機震動：${SO?'關閉':'開啟'}</button></div>
  ${sl('mv','主音量')}${sl('bv','背景音樂')}${sl('sv','戰鬥音效')}${sl('uv','介面音效')}${sl('sh','震動強度',150)}
  <div class="fxg">${tg('mute','全部靜音','開','關')}${tg('hs','命中停頓','開','關')}${tg('dmg','傷害數字','顯示','隱藏')}${tg('rm','減少動態效果','開','關')}</div>
  <div class="fxg">${['high','med','low'].map(q=>`<button class="btn ${SET.q===q?'on':''}" data-fxq="${q}">特效品質：${{high:'高',med:'中',low:'低'}[q]}</button>`).join('')}</div>
  <div class="fxg">${[['orch','管弦（新）'],['retro','復古 8-bit（舊）']].map(([k,n])=>`<button class="btn ${SET.style===k?'on':''}" data-fxst="${k}">音樂風格：${n}</button>`).join('')}</div>
  <p class="sub">設定只存在這台裝置。命中停頓與震動只影響畫面，不影響戰鬥時間與結果。</p>
  <details><summary>試聽背景音樂</summary><div class="fxg">${Object.keys(SCORE).map(k=>`<button class="btn ${PV.bgm===k?'on':''}" data-fxp="bgm:${k}">${SCORE[k].t.replace(/（.*）/,'')}</button>`).join('')}<button class="btn" data-fxp="bgm:">停止試聽</button></div></details>
  <details><summary>試聽音效</summary><div class="fxg">${Object.keys(SFXDEMO).map(k=>`<button class="btn" data-fxp="sfx:${k}">${k}</button>`).join('')}</div></details></div>`}
if(typeof MV!=='undefined'&&typeof MV.settings==='function'){const _ms=MV.settings;MV.settings=function(){const r=_ms.apply(this,arguments);try{if(r&&typeof r.b==='string')r.b=r.b.replace(/<div class="panel"><h3>聲音<\/h3>[\s\S]*?data-a="shakeT"[\s\S]*?<\/div><\/div>/,setPanel())}catch(e){}return r}}
D.addEventListener('input',e=>{const t=e.target;if(!t||!t.dataset||!t.dataset.fxs)return;const k=t.dataset.fxs;SET[k]=(+t.value)/100;const b=t.parentNode.querySelector('b');if(b)b.textContent=t.value;applySet();saveSet();
  if(k==='sv')sx('hi_sword',{force:1,v:.7});if(k==='uv')sx('ui',{bus:'ui',force:1});if(k==='sh')shake(4*SET.sh,260,1)});
D.addEventListener('click',e=>{const t=e.target&&e.target.closest&&e.target.closest('[data-fxt],[data-fxq],[data-fxst],[data-fxp]');if(!t)return;unlock();const d=t.dataset;
  if(d.fxt){SET[d.fxt]=SET[d.fxt]?0:1;applySet();saveSet()}
  else if(d.fxq){SET.q=d.fxq;applySet();saveSet()}
  else if(d.fxst){SET.style=d.fxst;saveSet();try{bgmAuto()}catch(x){}}
  else if(d.fxp){const [ty,k]=d.fxp.split(':');if(ty==='bgm'){PV.bgm=k||null;if(SET.style==='retro'&&k){SET.style='orch';saveSet()}MUS.play(k||sceneName())}else if(SFXDEMO[k]){try{SFXDEMO[k]()}catch(x){}}}
  /* 只重畫這個面板（保留試聽區展開狀態），不重建整個視窗 */
  try{const pn=t.closest('.panel.fxset');if(pn){const op=[...pn.querySelectorAll('details')].map(d=>d.open);const w=D.createElement('div');w.innerHTML=setPanel();const np=w.firstElementChild;np.querySelectorAll('details').forEach((d,i)=>{d.open=!!op[i]});pn.replaceWith(np)}}catch(x){}});
/* 試聽中：設定視窗開著時不被場景音樂蓋掉；關掉視窗就回到場景音樂 */
if(typeof bgmAuto==='function'){const _ba=bgmAuto;bgmAuto=function(){if(PV.bgm){if(typeof MODAL!=='undefined'&&MODAL)return;PV.bgm=null}return _ba.apply(this,arguments)}}
setInterval(()=>{if(PV.bgm&&typeof MODAL!=='undefined'&&!MODAL){PV.bgm=null;try{bgmAuto()}catch(e){}}},500);
/* 介面按鈕：輕點擊聲（戰鬥指令已有自己的音效） */
let lastUi=0;D.addEventListener('click',e=>{const t=e.target&&e.target.closest&&e.target.closest('button,[data-a]');if(!t||t.closest('#rtb')||t.disabled)return;const n=pnow();if(n-lastUi<60)return;lastUi=n;sx('ui',{bus:'ui',prio:0,rv:0,v:.8,dur:.05})},true);
if(D.readyState==='loading')D.addEventListener('DOMContentLoaded',applySet);else applySet();

/* =================================================================================
   六、測試介面（離線算繪 WAV、峰值、同步紀錄）：window.FXAUU
   ================================================================================= */
function mkOffline(sec,sr,ch){const off=new OfflineAudioContext(ch||2,Math.round(sec*sr),sr);const real=off.destination;const X=buildBus(off,real);Object.defineProperty(off,'destination',{value:X.legacy,configurable:true});return off}
function wav(buf){const ch=buf.numberOfChannels,n=buf.length,sr=buf.sampleRate,ab=new ArrayBuffer(44+n*ch*2),v=new DataView(ab);const ws=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
  ws(0,'RIFF');v.setUint32(4,36+n*ch*2,true);ws(8,'WAVE');ws(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,ch,true);v.setUint32(24,sr,true);v.setUint32(28,sr*ch*2,true);v.setUint16(32,ch*2,true);v.setUint16(34,16,true);ws(36,'data');v.setUint32(40,n*ch*2,true);
  const C=[...Array(ch)].map((_,i)=>buf.getChannelData(i));let o=44;for(let i=0;i<n;i++)for(let c=0;c<ch;c++){const s=cl(C[c][i],-1,1);v.setInt16(o,s<0?s*32768:s*32767,true);o+=2}
  let bin='';const u=new Uint8Array(ab);for(let i=0;i<u.length;i+=32768)bin+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(bin)}
function stats(buf){let pk=0,ss=0,n=0;for(let c=0;c<buf.numberOfChannels;c++){const d=buf.getChannelData(c);for(let i=0;i<d.length;i++){const a=Math.abs(d[i]);if(a>pk)pk=a;ss+=d[i]*d[i];n++}}const db=x=>x>0?+(20*Math.log10(x)).toFixed(2):-120;return {peak:db(pk),rms:db(Math.sqrt(ss/n)),clip:pk>=.999}}
async function renderWith(sec,sr,fn,ch){const off=mkOffline(sec,sr,ch);let base=0;Object.defineProperty(off,'currentTime',{get:()=>base,configurable:true});E.off=off;
  try{await fn(off,t=>{base=t})}finally{E.off=null}delete off.currentTime;const buf=await off.startRendering();return {wav:wav(buf),...stats(buf),sec,sr}}
W.FXAU={SET,applySet,sx,L,SCORE,MUS,compile,SYNC,SXLOG,VM,famOf,wOf,wpOf,elOf,hsMs,HSR,SHK,sceneName,FXOFF,gated,SFXDEMO,
  /* BGM：從頭算繪 sec 秒（含前奏），最後 1.5 秒淡出；phase=2 測首領第二階段 */
  renderMusic(name,sec,sr,phase){return renderWith(sec,sr||22050,(off,setT)=>{const X=off.__fx,spec=compile(name);if(!spec)throw new Error('no score '+name);const pg=off.createGain();pg.gain.setValueAtTime(spec.g,0);pg.gain.setValueAtTime(spec.g,Math.max(0,sec-1.5));pg.gain.linearRampToValueAtTime(0,sec-.05);pg.connect(X.mus);pg.connect(X.mrv);
    const p={spec,dry:pg,wet:null,pg,step:0,inIntro:!!spec.intro,nt:.05,ph:phase||1,want:phase||1};schedP(off,p,sec-.2);if(!spec.once)while(p.nt<sec-.2)schedP(off,p,sec-.2)})},
  /* 音效序列：[[秒, 函式], …]（函式內可用 sx／SN7／技能配方） */
  renderSeq(items,sec,sr,ch){return renderWith(sec,sr||44100,(off,setT)=>{for(const [t,f] of items){setT(t);try{f()}catch(e){console.warn(e)}}},ch)},
  /* 技能配方的聲音（v7）＋本系統的命中層，依實際時間點排列 */
  skillSnd(k){const r=W.FX7V&&W.FX7V.recipe(k);if(r&&r.s)r.s();return {w:wOf(k,{d:1}),wp:wpOf(k),el:elOf(k)}},
  impactLayer(k,cr,fam){const w=wOf(k,{d:1}),wp=wpOf(k),el=elOf(k);if(w!=='soft')impactSnd({sk:k,w,wp,el,fam:fam||'beast'},.5,!!cr,false,hsMs(w,!!cr,false,.5));return {w,wp,el}},
  coverage(){const ks=Object.keys(SK);const act=ks.filter(k=>SK[k].act),pas=ks.filter(k=>!SK[k].act);const o={total:ks.length,active:act.length,passive:pas.length,recipe:0,noRecipe:[],byW:{},byWp:{},byEl:{}};
    act.forEach(k=>{const r=W.FX7V&&W.FX7V.recipe(k);if(r&&r.s&&r.v)o.recipe++;else o.noRecipe.push(k);const w=wOf(k,{d:1}),wp=wpOf(k),el=elOf(k)||'phys';o.byW[w]=(o.byW[w]||0)+1;o.byWp[wp]=(o.byWp[wp]||0)+1;o.byEl[el]=(o.byEl[el]||0)+1});return o}};
})();

/* 3.2.0：開關視窗（小遊戲）時也換曲 */
try{if(typeof drawModal==='function'&&typeof bgmAuto==='function'){const _dm=drawModal;drawModal=function(){const r=_dm.apply(this,arguments);try{bgmAuto()}catch(e){}return r}}}catch(e){}
