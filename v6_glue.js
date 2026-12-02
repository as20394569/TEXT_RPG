/* 大改版 V6.3：三條線之間的接線（主線維護）
   - 怪物被動在玩家打怪時生效（A 放在怪物身上的欄位）
   - 裝備神話／套裝的增傷（B 的 gearDmgMul6）
*/
function foeDmgMod6(d,c){const f=c.f||B,o=c.o||{},s=stats();if(!f)return d;
  /* 首次受擊減傷、爆擊減傷、元素抗性 */
  if(f.dr6First&&!f.dr6Used){f.dr6Used=1;d*=1-f.dr6First/100}
  if(c.cr&&f.critRes6)d*=1-f.critRes6/100;
  const el={FIRE:'fire',ICE:'ice',THUNDER:'thunder',HOLY:'holy',DARK:'dark'}[o.tag||''];
  if(el&&f.eres6&&f.eres6[el])d*=1-f.eres6[el]/100;
  /* 格擋率：成功 ×0.65 */
  if(f.block6&&Math.random()*100<Math.min(35,f.block6)){d*=.65;try{B.log.push(`${f.name} 擋下了一部分傷害`)}catch(e){}}
  /* 神話與套裝增傷 */
  try{const has=id=>typeof stHas==='function'&&stHas(f,id);
    if(c.cr&&c.stat==='MAG')gearCrit6(1);
    d*=gearDmgMul6({my1:o.skill&&B.my1?1:0,hpPct:S.hp/s.HP,foeHpPct:f.hp/f.max,mag:c.stat==='MAG',
      foe:{burn:has('BURN'),slow:has('SLOW')||has('FROST'),poison:has('POISON'),debuff:typeof V6!=='undefined'&&V6.STAT.some(x=>x.bad&&has(x.id))}})}catch(e){}
  /* v24.6：怪物特性與惡夢詞綴照說明生效（舊版只顯示文字、沒有效果）；以牠自己的行動次數為窗口 */
  if(typeof rule246==='function'&&rule246()&&d>0){const tr=f.trait,ac=f===B?(B.ac||B.turn||0):(f.ac||0),has=id=>typeof has6==='function'&&has6(f,id);
    if(tr==='iron'&&!(has('STUN')||(f.st&&f.st.stun>0)))d*=.65;
    if(tr==='ward'&&c.stat==='MAG'&&!((f.wardBrk6||0)>ac))d*=.6;
    if(tr==='ward'&&c.cr&&!((f.wardBrk6||0)>ac)){f.wardBrk6=ac+2;try{B.log.push(`${f.name} 的【魔障】被爆擊打破了`)}catch(e){}}
    if(tr==='plate'){if(f.plAc6!==ac){f.plAc6=ac;f.plN6=0}d*=1-Math.min(.6,.15*(f.plN6||0));f.plN6=(f.plN6||0)+1}
    if(tr==='veil'&&!(has('BURN')||has('POISON')||has('BLEED')||has('CORRODE'))){if(f.vlAc6!==ac){f.vlAc6=ac;f.vlU6=0}if(!f.vlU6){f.vlU6=1;d*=.5;try{B.log.push(`${f.name} 的【霧隱】擋掉一半傷害`)}catch(e){}}}
    const rf=(tr==='spike'?d*.2:0)+(tr==='rebound'&&d>f.max*.12?(d-f.max*.12)*.3:0)+((f.aff||[]).includes('reflect')?d*.15:0);
    if(rf>=1&&S.hp>1){const r=Math.min(S.hp-1,Math.round(rf));S.hp-=r;try{B.log.push(`${f.name} 的【${tr==='spike'?'尖刺':tr==='rebound'?'反震':'反射'}】震回 ${r} 傷害`)}catch(e){}}}
  /* 反刺：直接傷害的一部分彈回 */
  const th6=(f.thorn6||0)+(typeof stVal==='function'?stVal(f,'thorn'):0);if(th6&&d>1){const r=Math.max(1,Math.round(d*th6/100));S.hp=Math.max(1,S.hp-r);try{B.log.push(`${f.name} 的尖刺反彈 ${r} 傷害`)}catch(e){}}
  return d}
/* 怪物韌性：已由 v6_skill.js stAdd 本體處理；這裡原本又縮短一次（CODE_AUDIT P1-1），v20.9 移除 */
/* 一鍵換上最強組合（v20.9）：只挑這個職業能用的；考慮套裝件數與神話效果，逐格嘗試替換直到整套分數不再提高 */
function autoEquip6(){const cur={};for(const sl of SL6)cur[sl]=gearBy(S.eq[sl])||null;
  /* 副手是否可用看「這套組合」的主手（不是身上現在的主手）：雙手武器占用副手 */
  const two=g=>!!(g&&V6.EQ[g.k].occ===2);
  const ok=(g,sl,eq)=>canUseType(g.k,sl)&&g.lv<=S.lv&&!SL6.some(s=>s!==sl&&eq[s]===g)&&!(sl==='off'&&(!offTypes6(jobEq()).length||two(eq.main)));
  const climb=eq=>{let best=eqScore6(eq);for(let pass=0;pass<4;pass++){let imp=false;
      for(const sl of SL6){for(const g of [null,...S.gear]){if(g===eq[sl]||(g&&!ok(g,sl,eq)))continue;const t=Object.assign({},eq,{[sl]:g});if(sl==='main'&&two(g))t.off=null;
        /* 雙手→單手時同時試配副手，避免卡在「單手單拿 < 雙手」的局部解 */
        const cs=[t];if(sl==='main'&&!two(g)&&!t.off)for(const o of S.gear)if(o!==g&&ok(o,'off',t))cs.push(Object.assign({},t,{off:o}));
        for(const c of cs){const v=eqScore6(c);if(v>best+1e-6){best=v;Object.assign(eq,c);imp=true}}}}
      if(!imp)break}return best};
  let eq=Object.assign({},cur),best=climb(eq);
  /* 單格替換找不到套裝（湊到 2 件前沒有加成），所以每個套裝再試一次「先把這套湊滿」 */
  for(const id of [...new Set(S.gear.filter(g=>g.set).map(g=>g.set))]){const t=Object.assign({},eq);
    for(const sl of SL6){if(!SETSL.has(sl))continue;let b=null;for(const g of S.gear)if(g.set===id&&ok(g,sl,t)&&(!b||gearPower(g)>gearPower(b)))b=g;if(b)t[sl]=b}
    const v=climb(t);if(v>best+1e-6){best=v;eq=t}}
  let n=0;for(const sl of SL6){if(eq[sl]===cur[sl])continue;if(eq[sl]){if(eqSet(eq[sl],sl))n++}else if(cur[sl]){S.eq[sl]=null;n++}}
  return n}
Object.assign(ACT,{autoEq(){const n=autoEquip6();toast(n?`換上 ${n} 件裝備`:'已經是最好的組合');save();render()}});
