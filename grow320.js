/* ====== 3.2.2 升級演出：LEVEL UP 大字＋能力變化（HP／MP／攻擊／防禦…舊→新）＋這次拿到的點數；點一下或 2.8 秒自動收起
   只改畫面：不寫存檔、不用遊戲亂數；重播／背景結算時不顯示。必須在 auth10.js 之前載入。 ====== */
(function(){try{const st=document.createElement('style');st.textContent=`
#lvup32{position:fixed;inset:0;z-index:9000;display:flex;align-items:center;justify-content:center;background:radial-gradient(rgba(40,30,0,.55),rgba(0,0,0,.72));animation:lvIn .25s ease-out;cursor:pointer}
#lvup32 .bx{position:relative;min-width:250px;max-width:86vw;padding:18px 22px 14px;border-radius:14px;background:linear-gradient(180deg,#2a2210,#15110a);border:1px solid #ecd08a;box-shadow:0 0 30px rgba(236,208,138,.45);text-align:center;color:#f3e6c4}
#lvup32 h2{margin:0;font-size:34px;letter-spacing:.12em;color:#ffe08a;text-shadow:0 0 16px #ff9a3d,0 2px 0 #000;animation:lvPop .45s cubic-bezier(.2,1.6,.4,1)}
#lvup32 .lv{font-size:15px;margin:2px 0 10px;color:#fff}#lvup32 .lv b{font-size:22px;color:#ffe08a}
#lvup32 table{margin:0 auto;border-collapse:collapse;font-size:14px}#lvup32 td{padding:2px 8px}#lvup32 td:first-child{text-align:left;color:#cdb98a}#lvup32 td.o{color:#9a8f78}#lvup32 td.n{color:#fff;font-weight:700}#lvup32 td.d{color:#7dffb5;font-weight:700}
#lvup32 .pt{margin-top:10px;font-size:13px;color:#ffd76a}#lvup32 .tap{margin-top:8px;font-size:11px;color:#8a7f68}
#lvup32 .ray{position:absolute;left:50%;top:22%;width:420px;height:420px;margin:-210px 0 0 -210px;background:repeating-conic-gradient(rgba(255,220,120,.16) 0 8deg,transparent 8deg 22deg);border-radius:50%;animation:lvSpin 6s linear infinite;pointer-events:none;mask:radial-gradient(#000 20%,transparent 70%);-webkit-mask:radial-gradient(#000 20%,transparent 70%)}
@keyframes lvIn{from{opacity:0}to{opacity:1}}@keyframes lvPop{0%{transform:scale(.3);opacity:0}100%{transform:scale(1);opacity:1}}@keyframes lvSpin{to{transform:rotate(360deg)}}`;document.head.appendChild(st)}catch(e){}})();
const LVUP32={q:null,t:0},LV_ST32=window.setTimeout.bind(window),LV_CT32=window.clearTimeout.bind(window);   /* 原生計時器：升級發生在遊戲邏輯裡，不能用被記錄的計時器 */
function lvupQuiet32(){try{if(typeof AUTH!=='undefined'&&(AUTH.replay||AUTH.booting||AUTH.worker||(AUTH.pr&&AUTH.pr.rec)))return true}catch(e){}return !document.body||window.__AUTHW}
function lvupShow32(){const q=LVUP32.q;LVUP32.q=null;if(!q||lvupQuiet32())return;const old=document.getElementById('lvup32');if(old)old.remove();
  const rows=[['HP','HP'],['MP','MP'],['攻擊','ATK'],['魔攻','MAG'],['防禦','DEF'],['魔防','MRES']].filter(([,k])=>q.a[k]!=null&&q.b[k]!=null&&q.b[k]!==q.a[k]).map(([n,k])=>`<tr><td>${n}</td><td class="o">${q.a[k]}</td><td>→</td><td class="n">${q.b[k]}</td><td class="d">+${q.b[k]-q.a[k]}</td></tr>`).join('');
  const d=document.createElement('div');d.id='lvup32';d.innerHTML=`<div class="bx"><div class="ray"></div><h2>LEVEL UP</h2><div class="lv">Lv.${q.l0} → <b>Lv.${q.l1}</b></div>${rows?`<table>${rows}</table>`:''}<div class="pt">屬性點 +${q.pts}${q.sp?'　技能點 +'+q.sp:''}${q.tal?'　天賦點 +'+q.tal:''}</div><div class="tap">點一下關閉</div></div>`;
  d.onclick=()=>d.remove();document.body.appendChild(d);LV_ST32(()=>{if(d.isConnected)d.remove()},2800)}
{const _g=gainExp;gainExp=function(n){if(lvupQuiet32()||!S)return _g.apply(this,arguments);let a=null,l0=S.lv,p0=S.pts,s0=S.sp;try{a=stats()}catch(e){}
  const r=_g.apply(this,arguments);
  try{if(S.lv>l0&&a){const b=stats(),q=LVUP32.q;let tal=0;for(let L=l0+1;L<=S.lv;L++)if(L%5===0&&L<=100)tal++;
    LVUP32.q={l0:q?q.l0:l0,l1:S.lv,a:q?q.a:a,b,pts:(q?q.pts:0)+S.pts-p0,sp:(q?q.sp:0)+S.sp-s0,tal:(q?q.tal:0)+tal};LV_CT32(LVUP32.t);LVUP32.t=LV_ST32(lvupShow32,450)}}catch(e){}return r}}
/* 3.2.3 屬性分配預覽：每個屬性旁邊顯示「再加 1 點會多多少」（暫時加 1 算完立刻還原，不存檔） */
const APV32={ATK:['物攻',0],PEN:['物穿',1],HP:['HP',0],DEF:['物防',0],MRES:['魔抗',0],REGEN:['回血',1],MP:['MP',0],MAG:['魔攻',0],MPCUT:['省 MP',1],EVA:['迴避',1],SPD:['速度',1],CRIT:['爆擊',1],CD:['爆傷',1],DOUBLE:['連擊',1]};
(function(){try{const st=document.createElement('style');st.textContent='.apv32{display:block;font-size:11px;color:#7dffb5;margin-top:1px;letter-spacing:.02em}';document.head.appendChild(st)}catch(e){}})();
function apvPaint32(){try{if(!S||!S.attr||typeof CTAB==='undefined'||CTAB!=='attr')return;const bs=document.querySelectorAll('#app [data-a="addPt"]');if(!bs.length)return;const a=stats();
  bs.forEach(btn=>{const k=btn.dataset.v;if(!(k in S.attr))return;const row=btn.closest('.item,.row,div');if(!row||row.querySelector('.apv32'))return;let b;S.attr[k]++;try{b=stats()}finally{S.attr[k]--}
    const t=Object.keys(APV32).filter(x=>typeof b[x]==='number'&&Math.abs(b[x]-a[x])>1e-9).map(x=>`${APV32[x][0]} +${APV32[x][1]?(+(b[x]-a[x]).toFixed(2))+'%':Math.round(b[x]-a[x])}`).join('　');
    if(!t)return;const tgt=row.querySelector('small,.sub')||row.firstElementChild;if(!tgt)return;const sp=document.createElement('span');sp.className='apv32';sp.textContent='每 +1：'+t;tgt.appendChild(sp)})}catch(e){}}
{const _r=render;render=function(){const r=_r.apply(this,arguments);apvPaint32();return r}}
/* 3.2.10 天賦畫面：分支投入點數與門檻進度、節點用圓點表示等級、可以點的節點會發光、未解鎖的上鎖、節點之間有連線、剛投入的節點閃一下 */
(function(){try{const st=document.createElement('style');st.textContent=`
.tal-c32{display:flex;flex-direction:column;gap:6px;position:relative}
.tal-c32 .tbar{height:6px;border-radius:3px;background:rgba(255,255,255,.1);overflow:hidden;margin:2px 4px 2px}.tal-c32 .tbar i{display:block;height:100%;background:linear-gradient(90deg,#d9ae4c,#ffe08a)}
.tal-c32 .tpt{font-size:10px;text-align:center;opacity:.8}
.tal-c32 .tal-n{position:relative}
.tal-c32 .tal-n+.tal-n::before{content:'';position:absolute;left:50%;top:-7px;width:2px;height:7px;margin-left:-1px;background:rgba(217,174,76,.35)}
.tal-c32 .tal-n.on+.tal-n.on::before{background:#ffd76a;box-shadow:0 0 4px #ffd76a}
.tal-c32 .tal-n small.pip{border:0!important;width:auto!important;height:auto!important;border-radius:0!important;background:none!important;box-shadow:none!important;display:flex;gap:3px;justify-content:center;align-items:center;margin-top:2px;font-size:9px;opacity:1}.tal-c32 .tal-n .pip i{display:inline-block;width:6px;height:6px;border-radius:50%;background:rgba(255,255,255,.18)}.tal-c32 .tal-n .pip i.f{background:#ffd76a;box-shadow:0 0 3px #ffd76a}
.tal-c32 .tal-n.can{animation:talG 1.4s ease-in-out infinite}
.tal-c32 .tal-n.lock{opacity:.45}.tal-c32 .tal-n.lock>span::before{content:'🔒';font-size:9px;margin-right:2px}
.tal-c32 .tal-n.up{animation:talU .6s ease-out}
@keyframes talG{0%,100%{box-shadow:0 0 0 0 rgba(255,215,106,0)}50%{box-shadow:0 0 8px 1px rgba(255,215,106,.55)}}
@keyframes talU{0%{transform:scale(1.25);background:rgba(255,224,138,.6)}100%{transform:scale(1)}}`;document.head.appendChild(st)}catch(e){}})();
let TALUP32=null;
{const _a=ACT.talUp;if(typeof _a==='function')ACT.talUp=function(v){const n0=(S.tal||{})[v]||0;const r=_a.apply(this,arguments);if(((S.tal||{})[v]||0)>n0)TALUP32=v;return r}}
{const _t=talTab6;talTab6=function(){let h=_t.apply(this,arguments);try{const T=TALS();if(!T.length)return h;const br=[...new Set(T.map(t=>t.br))];
  const col=b=>{const p=talBrPts6(b),goal=p<6?6:p<ULT_PTS6?ULT_PTS6:null;return `<div class="tal-c32"><b class="tal-h">${esc(b)}</b><div class="tpt">已投入 ${p} 點${goal?`・${goal===6?'第 5 層':'終極'}還差 ${goal-p}`:'・全部解鎖'}</div><div class="tbar"><i style="width:${Math.min(100,p/ULT_PTS6*100)}%"></i></div>${T.filter(t=>t.br===b).map(t=>{const n=(S.tal||{})[t.id]||0,can=talCan6(t),lock=!n&&/^未解鎖/.test(talWhy6(t));
    return `<button class="tal-n ${talUlt6(t)?'ult':''} ${n?'on':''} ${can?'can':''} ${lock?'lock':''} ${TALSEL===t.id?'sel':''} ${TALUP32===t.id?'up':''}" data-a="talSel" data-v="${t.id}"><span>${talUlt6(t)?'★':''}${esc(t.n)}</span><small class="pip">${'<i class="f"></i>'.repeat(n)}${'<i></i>'.repeat(Math.max(0,t.max-n))}${S.lv<t.lv?`<span style="margin-left:3px">Lv${t.lv}</span>`:''}</small></button>`}).join('')}</div>`};
  h=h.replace(/<div class="tal-g">(?:<div class="tal-c">[\s\S]*?<\/div>)+<\/div>/,`<div class="tal-g">${br.map(col).join('')}</div>`);TALUP32=null}catch(e){}return h}}
