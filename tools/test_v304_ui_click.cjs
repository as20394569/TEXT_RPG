/* 3.0.4 UI 點擊掃描（含 Lv50 全解鎖：聲望商店、公會週貢獻、誓約、霧紋、生活、升階、岔路地圖）：每個畫面按遍所有按鈕，不可有例外、不可停在壞畫面。用法：node tools/test_v303_ui_click.cjs . <職業> */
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
/* ---- 3.0.4：Lv50、全區首領已打、各系統資源齊全 ---- */
try{S.lv=50;S.gold=5e6;for(let i=0;i<70;i++)S.cleared[String(i)]=1;S.rep36={};S.tok37={};try{for(const F of FAC36){S.rep36[F.id]=99999;S.tok37[F.id]=9999}}catch(e){}
 S.vow37={on:1,w:abW(),n:5};S.rift37=Object.assign(S.rift37||{},{sh:999});S.gw37={w:abW(),k:1200,b:gwBase37(),cl:0};for(const k in S.items)S.items[k]=99;
 for(const k of ['SWORD','B_HEAVY','RING']){const g=genGear(k,45,3);bagAdd(g)}const gm=genGear('SWORD',40,5);window.gm_u=()=>gm.u;gm.my=gm.my||'MY01';bagAdd(gm);}catch(e){out.exc.push('lv50 setup: '+e.message)}
visit('L50 town',town);
for(const t of ['adv','bag','quest'])visit('L50 tab '+t,()=>{town();TAB=t});
for(const q of ['main','board','story','side','daily'])visit('L50 quest '+q,()=>{town();TAB='quest';QTAB=q});
for(const id of PETS36.slice(0,4).map(p=>p.id))S.pets36=Object.assign(S.pets36||{},{[id]:{x:1200}});S.pt37=PETS36.slice(0,3).map(p=>p.id);S.items.PB37=2;S.items.PEG37=1;S.items.PCN37=3;
for(const t of ['field','ws','ord','dex'])visit('L50 farm '+t,()=>{town();ACT.fac('farm37');FRT37=t});
visit('L50 quest board expedition',()=>{town();TAB='quest';QTAB='board';EXM37=0});
visit('L50 handbook',()=>{town();openM('book37')});
visit('L50 inn kitchen',()=>{town();STORY=null;openM('inn');INTAB='kit'});
for(const t of ['dig','tool','mus'])visit('L50 dig '+t,()=>{town();ACT.fac('dig37');DGT37=t});
for(const t of ['fish','gear','dex'])visit('L50 fish '+t,()=>{town();ACT.fac('fish37');FTAB37=t});
for(const t of ['pets','team','tower','breed','help'])visit('L50 pet '+t,()=>{town();ACT.fac('pet37');PTAB37=t});
for(const f of ['guild','smith','shop','inn','altar','temple','fish37','farm37','dig37','pet37'])visit('L50 fac '+f,()=>{town();ACT.fac(f)});
for(const t of ['up37','sock','enh','dis','mx36','bx36'])visit('L50 smith '+t,()=>{town();ACT.fac('smith');SMTAB=t;SMSEL=S.gear[S.gear.length-1].u});
for(const m of ['settings','news','dex','ach','fb','rank','online','market','lshop','lo7','guild'])visit('L50 modal '+m,()=>{town();openM(m)});
visit('L50 gear myth',()=>{town();openM('gear',gm_u())});
for(const a of [0,1,2,3,4])visit('L50 map '+a,()=>{town();TAB='adv';startRun(a)});
out.exc=[...new Set(out.exc)];out.bad=[...new Set(out.bad)];return JSON.stringify(out)})()`);console.log(r);const o=JSON.parse(r);const ok=o.screens>=80&&o.clicks>3000&&!o.exc.length&&!o.bad.length&&!errs.length;console.log(ok?'UI CLICK OK':'UI CLICK FAIL');process.exit(ok?0:1)})().catch(e=>{console.error(e);process.exit(1)});
