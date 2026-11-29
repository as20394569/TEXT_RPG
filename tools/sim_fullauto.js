/* 全自動掛機（ACT.fullAuto）：v17.1 決定廢除，v22.1 從正式遊戲移除。
   只供本機模擬測試：在瀏覽器主控台貼上本檔內容執行（線上角色伺服器仍會拒絕 fullAuto）。 */
function faDraw(){const b=$('#fab');if(!b)return;b.hidden=!S||!(FA||(RUN&&TAB==='adv'));b.className=(FA?'on':'')+(B&&TAB==='adv'?' inb':'');b.textContent=FA?'全自動 開':'全自動 關'}
function faSmartFork(){if(!RUN||!RUN.view||RUN.view.type!=='fork')return false;const st=stats(),o=RUN.view.opts||[],low=S.hp<st.HP*.4||S.mp<st.MP*.15,i=o.findIndex(n=>n==='rest'||(n&&n.t==='rest'));
  if(low&&i>=0){const b=document.querySelector(`#main [data-a="pickFork"][data-v="${i}"]`);if(b){toast('全自動：狀態不佳，走向營地');b.click();return true}}
  if(S.hp<st.HP*.5&&o.some(n=>n==='ambush')){const j=o.findIndex(n=>n!=='ambush'&&n!=='battle');const b=j>=0&&document.querySelector(`#main [data-a="pickFork"][data-v="${j}"]`);if(b){toast('全自動：避開埋伏');b.click();return true}}
  return false}
function faStop(m){if(!FA)return;FA=null;if(B){B.auto=AUTO=false}faDraw();if(m)toast(m)}
function faClick(sel,rnd){const bs=[...document.querySelectorAll(sel)].filter(b=>!b.disabled&&b.offsetParent!==null);if(!bs.length)return false;(rnd?pick(bs):bs[0]).click();return true}
function faDice(sel,lab){const bs=[...document.querySelectorAll(sel)].filter(b=>!b.disabled&&b.offsetParent!==null);if(bs.length<2)return faClick(sel);FA.busy=1;
  const ov=document.createElement('div');ov.className='fadice';ov.innerHTML=`<div class="fd-box"><div class="fd-t">${lab||'命運的骰子'}</div><div class="fd-die">1</div><div class="fd-r">1～3 走左邊　4～6 走右邊</div></div>`;document.body.appendChild(ov);
  const die=ov.querySelector('.fd-die'),d=1+Math.floor(Math.random()*6);let n=0;FA.dv={ov};const iv=FA.dv.iv=setInterval(()=>{die.textContent=1+Math.floor(Math.random()*6);die.style.transform=`rotate(${Math.random()*40-20}deg) scale(${.9+Math.random()*.2})`;if(++n>=13){clearInterval(iv);die.textContent=d;die.style.transform='';die.classList.add('done');const right=d>3,b=right?bs[bs.length-1]:bs[0];ov.querySelector('.fd-r').innerHTML=`擲出 <b>${d}</b>　→　<b>${right?'右邊':'左邊'}</b>`;b.classList.add('fd-pick');
    FA.dv.tm=setTimeout(()=>{ov.remove();if(FA){FA.busy=0;FA.dv=null;if(b.isConnected)b.click()}},1050)}},90);return true}
/* 全自動中玩家自己點了選項：取消骰子，照玩家的選擇走 */
function faCancelDice(){if(!FA||!FA.dv)return;clearInterval(FA.dv.iv);clearTimeout(FA.dv.tm);FA.dv.ov.remove();FA.dv=null;FA.busy=0}
document.addEventListener('click',e=>{if(!e.isTrusted||!FA)return;const t=e.target.closest&&e.target.closest('[data-a="pickFork"],[data-a="evPick"],[data-a="storyPick"]');if(t){faCancelDice();FA.hold=Date.now()}},true);
function faDeep(){if(!RUN||!RUN.dg||!document.querySelector('#main [data-a="dgNext"]'))return false;const st=stats(),pots=potCount('hp'),ok=S.hp>=st.HP*(DG[RUN.dg.d].segs.length>=3?.3:.5)||pots>=3;if(!ok){toast('全自動：傷太重，先回城');return faClick('#main [data-a="finish"]')}return faClick('#main [data-a="dgNext"]')}
function faCamp(){const s=stats(),low=S.hp<s.HP*.6||S.mp<s.MP*.4,k=low?'rest':!honeMax()?'hone':!RUN.raid&&S.hp>=s.HP*.8?'raid':'rest';toast(`全自動：營地選擇「${CAMPO[k][1]}」`);campPick(k)}
function faDelay(){if(!FA)return 1100;if(MODAL||($('#story')&&!$('#story').hidden))return 3500;if(RUN&&RUN.view&&['fork','event','shrine','gate','camp'].includes(RUN.view.type))return 3500;return 1750}
function faLoop(){try{faTick()}catch(e){}setTimeout(faLoop,faDelay())}
function faTick(){faDraw();if(!FA||!S||FA.busy)return;if(FA.hold&&Date.now()-FA.hold<1500)return;
  if(faClick('#tip [data-a="tipOk"]'))return;
  const st=$('#story');if(st&&!st.hidden){(document.querySelector('#story [data-a="storyPick"]')&&faDice('#story [data-a="storyPick"]','劇情抉擇'))||faClick('#story [data-a="storyNext"]');return}
  if(MODAL){if(B&&MODAL.k==='foe')return;if(B&&MODAL.k!=='msg'){closeM();return}faClick('#modal .sheet-b [data-a="closeM"].pri')||faClick('#modal .x');return}
  if(B){if(!B.auto){B.auto=AUTO=true;render();setTimeout(autoAct,200)}return}
  if(RUN){if(TAB!=='adv'){TAB='adv';render();return}
    if(RUN.view&&RUN.view.type==='gate'){const L=MOBS[AREAS[RUN.area].boss].lv+(RUN.nm?10:0)+(RUN.dg?[0,1,3][RUN.dg.diff||0]:0),st=stats();if(((!S.cleared[RUN.area]||(RUN.dg&&RUN.dg.diff))&&S.lv<L-1)||(S.hp<st.HP*.35&&!potCount('hp'))){toast('全自動：首領太強，先撤退練功');FA.selfRet=1;faClick('#main [data-a="retreat"]');if(FA)FA.selfRet=0}else{if(!RUN.prep){if(S.hp<st.HP*.6)doPrep('camp');else if(S.gold>=prepCost(L)*3)doPrep('scout');else if(potCount('hp')>2)doPrep('trap')}faClick('#main [data-a="bossGo"]')}return}
    (RUN.view&&RUN.view.type==='camp'&&(faCamp(),1))||((RUN.view&&RUN.view.type==='kiln'&&!RUN.view.done)?(kilnPick(S.hp>=stats().HP*.65?'forge':'rest'),true):false)||faClick('#main [data-a="bossBox"]',1)||faClick('#main [data-a="core"][data-fit]:not([data-v="greed"]):not([data-v="temper"])',1)||faClick('#main [data-a="core"]:not([data-v="greed"]):not([data-v="temper"])',1)||(document.querySelector('#main [data-a="pickFork"]')&&(faSmartFork()||faDice('#main [data-a="pickFork"]','岔路')))||(document.querySelector('#main [data-a="evPick"]')&&faDice('#main [data-a="evPick"]','事件抉擇'))||faClick('#main [data-a="evFight"]')||faClick('#main [data-a="bless"]',1)||faDeep()||faClick('#main [data-a="runNext"]')||faClick('#main [data-a="towerNext"]')||faClick('#main [data-a="finish"]');return}
  /* 回城：休息後重新出發同一地區 */
  if(FA.tower){faStop('離開霧淵');return}
  if(!FA.towned){FA.towned=1;faTown();return}
  const s=stats();if(S.hp<s.HP*.7||S.mp<s.MP*.5){const c=S.lv*4;if(S.gold>=c){ACT.rest();return}if(S.hp<s.HP*.4){faStop('金幣不足以休息，全自動停止');return}}
  FA.towned=0;TAB='adv';if(FA.dg){DGDIFF=FA.dg.diff;startDg(FA.dg.d,0);if(!RUN)faStop('進不了副本，全自動停止')}else startRun(FA.area,FA.nm)}
/* 全自動回城整備：配點、技能、換裝、補藥、領每日、換地區 */
function faTown(){const msgs=[];try{checkDaily();
  if(!S.daily.sign){ACT.sign();msgs.push('簽到')}
  for(const d of DAILY)if(!S.daily.got[d.k]&&(S.daily[d.k]||0)>=d.c){ACT.dailyGet(d.k);msgs.push('領每日')}
  if(typeof fortune==='function'&&!fortune()&&S.main.ch>=1){ACT.fortune()}
  if(S.pts>0){const main={'力':'STR','敏':'DEX','智':'INT'}[jobEq().main_attr]||'STR';let n=0;while(S.pts>0&&n<999){const k=(n++%3===2)?'VIT':main;if(S.attr[k]>=ATTRMAX){const o=Object.keys(ATTR).find(x=>S.attr[x]<ATTRMAX);if(!o)break;S.pts--;S.attr[o]++;continue}S.pts--;S.attr[k]++}msgs.push('配點')}
  if(S.sp>0){const ks=mySkills().filter(k=>(S.skl[k]||1)<5&&SK[k].dmg).sort((a,b)=>(S.skl[a]||1)-(S.skl[b]||1));const all=ks.length?ks:mySkills().filter(k=>(S.skl[k]||1)<5);let i=0;while(S.sp>0&&all.length){const k=all[i++%all.length];if((S.skl[k]||1)<5){S.sp--;S.skl[k]=(S.skl[k]||1)+1}else if(all.every(x=>(S.skl[x]||1)>=5))break}msgs.push('升技能')}
  {const ch=autoEquip6();if(ch)msgs.push(`換上 ${ch} 件裝備`)}
  const keep=(typeof supKeep7==='function')?supKeep7():S.lv*4*3;let bought=0;
  if(typeof supRestock8==='function')bought=supRestock8(keep);else for(const [kind,want] of [['hp',6],['mp',3]]){const k=potShop(kind);while(potCount(kind)<want&&ITEMS[k]&&S.gold-ITEMS[k].price>=keep){S.gold-=ITEMS[k].price;addItem(k,1);bought++}}
  if(bought)msgs.push(`補了 ${bought} 瓶藥`);
  const top=AREAS.reduce((a,A,i)=>S.main.ch>=i&&A.base<=S.lv?i:a,0);if(!FA.nm&&!FA.tower&&!FA.dg&&top>FA.area&&S.cleared[FA.area]){FA.area=top;msgs.push('前往'+AREAS[top].n)}
  save()}catch(e){}if(msgs.length)toast('全自動整備：'+msgs.join('、'))}
ACT.fullAuto=()=>{if(FA){faStop('全自動已關閉');return}
  if(RUN)FA={area:RUN.area,nm:!!RUN.nm,tower:!!RUN.tower,dg:RUN.dg?{d:RUN.dg.d,diff:RUN.dg.diff||0}:null};
  else{let i=0;AREAS.forEach((a,k)=>{if(S.main.ch>=k&&a.base<=S.lv+2)i=k});FA={area:i,nm:false,tower:false}}
  toast('全自動開啟');faDraw();faTick()};
{const _lose=lose;lose=function(){_lose.apply(this,arguments);faStop('戰敗，全自動停止')}}
faLoop();
