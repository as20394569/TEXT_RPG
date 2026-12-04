/* 3.0.3 UI 點擊掃描：每個畫面按遍所有按鈕，不可有例外、不可停在壞畫面。用法：node tools/test_v303_ui_click.cjs . <職業> */
const {load}=require(require('path').join(__dirname,'test_v245_server.cjs'));
const CLS=process.argv[3]||'swordsman';   // swordsman / mage / ranger / cleric
(async()=>{const W=await load();const errs=[];W.addEventListener('error',e=>errs.push(String(e.message||e.error)));const ce=W.console.error;W.console.error=(...a)=>{errs.push('console:'+a.join(' ').slice(0,200))};W.__errs=errs;W.__CLS=CLS;
const r=W.eval(`(()=>{const out={screens:0,clicks:0,exc:[],noop:[],bad:[]};
AUTH.newChar('ui','`+CLS+`','f','ui'+'`+CLS+`',Date.parse('2026-12-04T08:00:00Z'));STORY=null;RUN=null;B=null;AUTH.ruleVersion='24.6';AUTH.on=false;AUTH.replay=false;
S.lv=20;S.gold=500000;S.pts=3;S.cleared={'0':1};S.sp=5;for(const k of ['MAT011','MAT012','MAT013','MAT014','MAT015','MAT021','MAT022','MAT023','MAT024','MAT016','ING01','ING02','GEM01','GSA01','GSB01','GSE01','IT011','IT012','Pzwaaa','Pzwabm'])S.items[k]=40;
for(const k of ['SWORD','STAFF','B_HEAVY','H_LIGHT','F_CLOTH','NECK','RING','SHIELD','BOW']){const g=genGear(k,15,2);bagAdd(g)}for(const x of NM36.slice(0,4)){bagAdd(mkNamed36(x,'B'))}
try{ACT.autoEq()}catch(e){}
const txt=()=>((document.getElementById('app')||{}).innerHTML||'')+'|'+((document.getElementById('modal')||{}).innerHTML||'');
const toastT=()=>[...document.querySelectorAll('.toast,#toast')].map(e=>e.textContent).join('|');
const stateKey=()=>JSON.stringify(S)+JSON.stringify(authUiGet())+txt()+toastT()+String(!!RUN)+String(!!B)+String(!!STORY);
const snap=()=>({S:JSON.stringify(S),ui:authUiGet(),run:RUN?JSON.stringify(RUN):null});
const restore=s=>{S=JSON.parse(s.S);authUiSet(s.ui);RUN=s.run?JSON.parse(s.run):null;B=null;STORY=null;EFC=null;try{document.querySelectorAll('.toast').forEach(e=>e.remove())}catch(e){}try{render();if(MODAL)drawModal()}catch(e){}};
const SKIP=/^(onl|acc|logout|rank$|bcReload|fbSend|setName|reset|del|wipe|impSave|expSave|xfer|gLogin|bgm|mute|shake|cosSel|cosBuy)/;
const visit=(name,prep)=>{try{prep();render();if(MODAL)drawModal()}catch(e){out.exc.push(name+' open: '+e.message);return}out.screens++;const base=snap();
  const vis=b=>{for(let e=b;e&&e!==document.body;e=e.parentElement){if(e.hidden||(e.style&&e.style.display==='none'))return false}return true};const btns=[...document.querySelectorAll('[data-a]')].filter(b=>!b.disabled&&vis(b)).map(b=>[b.dataset.a,b.dataset.v==null?null:b.dataset.v]).filter((x,i,a)=>a.findIndex(y=>y[0]===x[0]&&y[1]===x[1])===i);
  for(const [a,v] of btns){if(SKIP.test(a))continue;restore(base);const k0=stateKey();const e0=window.__errs.length;let ex=null;
    try{const el=[...document.querySelectorAll('[data-a="'+a+'"]')].find(b=>(b.dataset.v==null?null:b.dataset.v)===v&&!b.disabled);if(el)el.click();else ACT[a](v)}catch(e){ex=e.message}
    out.clicks++;if(ex||window.__errs.length>e0)out.exc.push(name+' → '+a+'='+v+': '+(ex||window.__errs.slice(e0).join(';')).slice(0,160));
    else{let k1;try{k1=stateKey()}catch(e){k1=k0}if(k1===k0)out.noop.push(name+' → '+a+'='+v)}
    const t=txt().replace(/<[^>]*>/g,' ');const m=t.match(/.{0,20}(undefined|NaN|\\[object Object\\]).{0,20}/);if(m)out.bad.push(name+' → '+a+'='+v+': '+m[0])}
  restore(base)};
const town=()=>{RUN=null;B=null;MODAL=null;STORY=null;TAB='town'};
visit('town',town);
for(const t of ['adv','bag','quest'])visit('tab '+t,()=>{town();TAB=t});
for(const c of ['main','attr','gear','skill','tal'])visit('char '+c,()=>{town();TAB='char';CTAB=c});
for(const q of ['main','board','story','side','daily'])visit('quest '+q,()=>{town();TAB='quest';QTAB=q});
for(const f of ['guild','smith','shop','inn','altar','temple'])visit('fac '+f,()=>{town();ACT.fac(f)});
for(const t of ['enh','reforge','refine','sock','craft','bcraft','dis','order','mx36','bx36'])visit('smith '+t,()=>{town();ACT.fac('smith');SMTAB=t;SMSEL=S.gear[3].u});
for(const t of ['weapon','armor','item','mat','brew','sell','wh','supply'])visit('shop '+t,()=>{town();ACT.fac('shop');ACT.shTab(t)});
for(const m of ['settings','news','dex','ach','fb'])visit('modal '+m,()=>{town();openM(m)});
visit('map',()=>{town();TAB='adv';startRun(0)});
out.exc=[...new Set(out.exc)];out.bad=[...new Set(out.bad)];return JSON.stringify(out)})()`);console.log(r);const o=JSON.parse(r);const ok=o.screens>=40&&o.clicks>1000&&!o.exc.length&&!o.bad.length&&!errs.length;console.log(ok?'UI CLICK OK':'UI CLICK FAIL');process.exit(ok?0:1)})().catch(e=>{console.error(e);process.exit(1)});
