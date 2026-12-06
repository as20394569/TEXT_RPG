'use strict';
/* 3.0.3 裝備改版：防具統一、品質倍率、詞條池、小怪品質上限、具名來源倍率與專屬數值、小效果、鑲嵌孔、晶石、裝備觸發狀態、反傷 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n);checks.push(n)}
 AUTH.newChar('eq','mage','m','eq303',Date.parse('2026-12-04T08:00:00Z'));STORY=null;S.ach=S.ach||{};for(const a of ACH)if(/^(lf_|ev_|gr_)/.test(a.id))S.ach[a.id]=1;RUN=null;B=null;AUTH.ruleVersion='24.6';S.lv=20;S.gold=1e6;
 /* ① 防具統一 */
 ok(['H','B','F'].every(p=>['HEAVY','LIGHT','CLOTH'].every(t=>V6.EQ[p+'_'+t].type==='防具')),'all armor types are 防具');
 ok(JSON.stringify(V6.EQ.B_HEAVY.st)===JSON.stringify(V6.EQ.B_CLOTH.st)&&V6.EQ.H_LIGHT.st.hp[9]>0,'same base stats; head has HP too');
 ok(canUseType('B_HEAVY','body')&&canUseType('H_LIGHT','head')&&!canUseType('B_HEAVY','head'),'mage can wear any armor in its slot');
 ok(eqJobs6('F_CLOTH').length===V6.JOBEQ.length,'armor shows all jobs');
 const old={u:S.uid++,id:'B_LIGHT_010',k:'B_LIGHT',lv:10,r:3,p:2,af:[{id:'CRIT',t:1,v:1.2}],sock:['GEM01'],set:null,my:null,lock:true};S.gear.push(old);
 ok(gearName(old).indexOf('皮甲')>=0&&old.af[0].id==='CRIT'&&old.sock[0]==='GEM01'&&old.lock,'old armor keeps name, affixes, gems, lock');
 /* ② 品質、詞條、上限 */
 ok(RAR.map(r=>r.m).join()==='1,1.08,1.16,1.25,1.35,1.5'&&RAR[5].a===5,'quality multipliers and mythic 5 affixes');
 const FL=new Set(['STR','VIT','INT','AGI','LUK','PATK','MATK','HP','MP','DEF','RES']);let bad=0;for(let i=0;i<300;i++){const g=genGear(pick(['SWORD','STAFF','B_HEAVY','NECK','RING','SHIELD']),20,5);for(const a of g.af)if(!FL.has(a.id))bad++}
 ok(bad===0,'random affixes are flat stats only');
 let hi=0;for(let i=0;i<2000;i++){const r=rollRar6('N',3);if(r>2)hi++}ok(hi===0,'mob drops capped at 稀有');
 let e3=0;for(let i=0;i<2000;i++)if(rollRar6('E')>=3)e3++;ok(e3>50,'elite table still reaches 史詩+ ('+e3+')');
 /* ③ 具名來源倍率 */
 const scare=NM36.find(x=>x.lv===4&&MOB36.find(m=>m.id===x.src&&m.k==='B')&&x.k==='STAFF')||NM36.find(x=>x.lv===4&&MOB36.find(m=>m.id===x.src&&m.k==='B'));
 const gs=mkNamed36(scare,'B');gs.r=3;gs.p=0;const base=V6.EQ[gs.k].st,k0=Object.keys(base)[0];
 ok(gs.lv===4&&gearStat(gs)[k0]===Math.round(base[k0][9]*1.25*GBM37*tierB37(gTier6(gs.lv))),'area boss Lv4 named uses Lv10 stage × quality ('+gearName(gs)+' '+k0+' '+gearStat(gs)[k0]+')');
 const el=NM36.find(x=>MOB36.find(m=>m.id===x.src&&m.k==='E'));const ge=mkNamed36(el,'E');ge.r=1;ge.p=0;const b2=V6.EQ[ge.k].st,k2=Object.keys(b2)[0];
 ok(gearStat(ge)[k2]===Math.round(b2[k2][stage37(ge.lv)-1]*1.08*1.3*GBM37*tierB37(gTier6(ge.lv))),'elite named ×1.3');
 const mn=NM36.find(x=>/^MAIN/.test(x.src));if(mn){const gm=mkNamed36(mn,'M');gm.r=0;gm.p=0;const b3=V6.EQ[gm.k].st,k3=Object.keys(b3)[0];ok(gearStat(gm)[k3]===Math.round(b3[k3][stage37(gm.lv+10)-1]*GBM37*tierB37(gTier6(gm.lv))),'region boss named +10 levels')}
 /* 專屬數值 */
 const sh=NM36.find(x=>x.id==='N3002');const gsh=mkNamed36(sh,'B');gsh.r=0;const _lv=S.lv;S.lv=gsh.lv;const ex=exSt37(gsh);ok(ex.def===8&&ex.hp===40&&ex.block===5,'exclusive stats N3002 (DEF+8 HP+40 BLOCK5)');
 gsh.r=3;ok(exSt37(gsh).hp===50,'exclusive scaled by quality (史詩 ×1.25)');ok(/專屬數值/.test(eqInfo6(gsh))&&/格擋/.test(eqInfo6(gsh)),'exclusive shown in detail');
 ok(gearAll(gsh).block>=6,'exclusive counted in gearAll');S.lv=_lv;
 /* 小效果 */
 let fx=0,fl=0;for(let i=0;i<2000;i++){const g=genGear('SWORD',10,2);if(g.fx37){fx++;if(g.fx37.k&&['hp','mp','atk','mag','def','mres'].includes(g.fx37.k))fl++}}
 ok(fx>400&&fx<600,'rare mob gear ~25% small effect ('+fx+'/2000)');ok(fl/fx>.5&&fl/fx<.7,'~60% of small effects are flat ('+fl+'/'+fx+')');
 let fx0=0;for(let i=0;i<300;i++){if(genGear('SWORD',10,1).fx37)fx0++}ok(fx0===0,'精良 has no small effect');
 ok(!mkNamed36(el,'E').fx37,'named gear has no small effect');
 const gf=genGear('B_HEAVY',10,2);gf.fx37={k:'hp',v:40};ok(gearAll(gf).hp>=40+gearStat(gf).hp&&/小效果/.test(eqInfo6(gf)),'small effect counted and shown');
 /* 鑲嵌孔 */
 const sc=[0,0,0];for(let i=0;i<3000;i++)sc[genGear('BOW',10,0).sock.length]++;ok(sc[0]>2200&&sc[0]<2600&&sc[2]>20&&sc[2]<110,'mob sockets ~80/18/2 ('+sc+')');
 let acc=0;for(let i=0;i<300;i++)acc+=genGear('RING',10,4).sock.length;ok(acc===0,'accessories never have sockets');
 const bs=[0,0,0];for(let i=0;i<2000;i++)bs[mkNamed36(scare,'B').sock.length]++;ok(bs[0]<1050&&bs[2]>120,'boss named sockets ~45/45/10 ('+bs+')');
 /* 晶石 */
 ok(ITEMS.GSA01&&ITEMS.GSA01.gem6.atkp===2&&ITEMS.GSA20.gem6.atkp===21&&ITEMS.GSG01.gem6.mpen===3,'gem items exist with scaling');
 const w=genGear('STAFF',20,0);w.sock=[null,null];S.gear.push(w);S.items.GSB01=7;S.items.GSH01=1;S.items.GSE01=2;
 ACT.sockIn(w.u+'|GSH01');ok(w.sock[0]===null,'護體 cannot go in a weapon');
 ACT.sockIn(w.u+'|GSB01');ok(w.sock[0]==='GSB01','魔導 into staff');ACT.sockIn(w.u+'|GSB01');ok(w.sock[1]===null,'no two of the same gem type');
 ACT.sockIn(w.u+'|GSE01');ok(w.sock[1]==='GSE01','血月 anywhere');ok(gearAll(w).magp===2&&gearAll(w).ls===1,'gem stats counted');
 const gold=S.gold;ACT.gemMerge37('GSB01');ok(S.items.GSB01===3&&S.items.GSB02===1&&S.gold===gold-150,'3 → 1 merge costs gold');
 SMTAB='sock';SMSEL=w.u;ok(/晶石/.test(MV.smith().b)&&/gemMerge37/.test(MV.smith().b),'smithy socket tab lists gems');ok(AUTH_TOWNECO.test('gemMerge37'),'merge is a server-checked town action');
 /* 狀態觸發、反傷 */
 const sw=NM36.find(x=>x.k==='STAFF'&&/hit:/.test(NMD37[x.id]||''));const pv=+(/hit:[A-Z]+?(\\d+)/.exec(NMD37[sw.id])[1]),ps=/hit:([A-Z]+?)\\d/.exec(NMD37[sw.id])[1];const gw=mkNamed36(sw,'B');gw.lv=1;S.gear.push(gw);
 const ar=NM36.find(x=>x.id==='N3099');const ga=mkNamed36(ar,'M');ga.lv=1;S.gear.push(ga);
 S.eq.main=gw.u;S.eq[slotsOfType(ga.k)[0]]=ga.u;S.lv=5;EFC=null;const P=procs37();ok(P.hit[ps]===pv,'hit proc collected from equipped named ('+gearName(gw)+')');
 ok(stats().THORN>=8,'thorn works ('+stats().THORN+')');
 startBattle('zwaab','elite');let got=0;for(let i=0;i<400&&!got;i++){if(B.st)B.st={};proc37(P.hit,B,'');got=B.log.join().indexOf(STN37[ps])>=0?1:0}ok(got,'proc applies '+ps+' in battle');
 /* 晶石掉落 */
 const elite=MOB36.find(m=>m.k==='S'&&m.r===0);if(elite){let n=0;for(let i=0;i<60;i++){startBattle(elite.id,'elite');B.hp=0;const before=Object.keys(S.items).filter(k=>/^GS/.test(k)).reduce((s,k)=>s+S.items[k],0);spoil();const after=Object.keys(S.items).filter(k=>/^GS/.test(k)).reduce((s,k)=>s+S.items[k],0);if(after>before)n++}ok(n>8&&n<45,'rare monster drops gems ~40% ('+n+'/60)')}
 ok(NM36.every(x=>{const sp=nmSpec37(x.id);return sp&&Object.keys(sp.st).length>=1}),'all '+NM36.length+' named items have exclusive stats');
 ok(new Set(NM36.map(x=>NMD37[x.id])).size===NM36.length,'every named item has a different exclusive profile');
 /* 全身 % 上限：爆擊上限 25 */
 B=null;RUN=null;for(const sl of SL6)S.eq[sl]=null;EFC=null;const c0=stats().CRIT;
 const rg=genGear('STAFF',20,0);rg.af=[];rg.fx37={k:'crit',v:20};rg.sock=['GSC20',null];S.gear.push(rg);S.eq.main=rg.u;EFC=null;
 ok(gearPct37().crit===20+ITEMS.GSC20.gem6.crit&&Math.abs(stats().CRIT-(c0+25))<0.01,'gear crit '+gearPct37().crit+'% counted only up to the 25% cap (CRIT '+c0+' → '+stats().CRIT+')');
 CTAB='gear';TAB='char';render();ok(/裝備 % 合計／上限/.test(document.getElementById('app').innerHTML)&&/超出不計/.test(document.getElementById('app').innerHTML),'character gear tab shows totals vs caps and marks the excess');
 S.eq.main=null;EFC=null;
 ok(BX36.n===30,'boss forge needs 30 materials');
 ok(regPen6(S.lv,S.lv-1)===.6&&regPen6(20,15)===.05,'level-over-zone exp penalty strengthened');
 {RUN=null;B=null;MODAL=null;STORY=null;S.items.MAT014=12;const g0=S.gold,pr=sellPrice('MAT014');TAB='bag';BAGTAB='mat';render();const h=document.getElementById('app').innerHTML;ok(h.includes('data-v="MAT014|5"')&&h.includes('data-v="MAT014|10"'),'bag shows quick sell +5 / +10');
  ACT.sellItem('MAT014|10');ok(S.items.MAT014===2&&S.gold>=g0+pr*10,'bag +10 sells ten');render();const h2=document.getElementById('app').innerHTML;ok(!h2.includes('data-v="MAT014|5"'),'+5 hidden when fewer than 5');
  S.items.MAT014=7;const g1=S.gold;ACT.shopSellItem('MAT014|5');ok(S.items.MAT014===2&&S.gold>=g1+pr*5,'shop +5 sells five');ACT.shopSellItem('MAT014|10');ok(S.items.MAT014===2,'shop +10 refused with only 2')}
 ok(Math.abs(need(18)/(NEEDV2[17]*needMul246(18)*PACE304*paceF319(18))-2.3)<.01&&Math.abs(need(17)/(NEEDV2[16]*needMul246(17)*PACE304*paceF319(17))-1)<.01&&Math.abs(need(20)/(NEEDV2[19]*needMul246(20)*PACE304*paceF319(20))-2.3)<.01,'zone wall: last 3 levels of each zone need ×2.3');
 {const r0=RUN;RUN={area:1};const f=mkFoe(AREAS[1].boss,'boss');RUN=null;const g=mkFoe(AREAS[1].boss,'boss');RUN=r0;ok(f.rb37&&f.max>g.max*3,'zone main boss gets the wall multiplier on the field map ('+f.max+' vs '+g.max+')')}
 {RUN=null;B=null;MODAL=null;STORY=null;S.lv=18;S.gold=99999;S.items.MAT025=50;S.items.MAT015=50;
  const g=genGear('SWORD',5,3);bagAdd(g);const af0=JSON.parse(JSON.stringify(g.af)),a0=gearStat(g).atk||gearStat(g).ATK||0;ok(upOk37(g)&&upTo37(g)===10,'rare+ gear Lv5 can be raised one tier (3.0.4 cap +5 → Lv10)');
  const c=upCost37(g),g0=S.gold,m0=S.items[c.id];ACT.up37(g.u);ok(g.lv===10&&g.id===tplId('SWORD',10)&&g.r===3,'up37 raises level, keeps rarity');ok(S.gold===g0-c.gold&&S.items[c.id]===m0-c.m,'up37 charges gold and zone stones ('+c.gold+'G, '+c.m+')');
  ok(g.af.length===af0.length&&g.af.every((f,i)=>f.id===af0[i].id&&f.v>=af0[i].v),'affixes kept and scaled up');ok((gearStat(g).atk||gearStat(g).ATK||0)>a0,'base stats rise after raising');
  ok(!upOk37(g),'cannot raise past the cap');S.lv=40;ok(upTo37(g)===10&&!upOk37(g),'raise cap: at most 5 levels above the original (Lv5 → Lv10)');S.lv=18;const cm=genGear('SWORD',5,1);bagAdd(cm);ok(!upOk37(cm),'common/fine gear cannot be raised');
  const nm=mkNamed36(NM36.find(x=>x.lv<=6&&x.k==='SWORD')||NM36[0],'B');bagAdd(nm);nm.r=3;const nl=nm.lv,na=JSON.stringify(gearAll?0:0);if(upOk37(nm)){const t5=upTo37(nm);ACT.up37(nm.u);ok(nm.lv===t5&&t5<=gTier6(nl+5)&&nm.nm,'named gear raised (cap +5) keeps its name id')}else ok(nm.lv>=15||nm.r<2,'named gear skipped');
  MODAL={k:'smith'};SMTAB='up37';const h=MV.smith().b;ok(h.includes('data-v="up37"')&&h.includes('升階'),'smith shows the 升階 tab and list');SMTAB='dis';const h2=MV.smith().b;ok(h2.includes('data-v="up37">升階</button>'),'升階 tab button next to 分解');MODAL=null;
  const r3=genGear('SWORD',15,3);bagAdd(r3);const gs0=Object.keys(S.items).filter(k=>/^GS/.test(k)).reduce((t,k)=>t+S.items[k],0);ACT.dis(r3.u);const gs1=Object.keys(S.items).filter(k=>/^GS/.test(k)).reduce((t,k)=>t+S.items[k],0);ok(gs1===gs0+1,'dismantling an epic gives 1 gem');
  const r1=genGear('SWORD',15,1);bagAdd(r1);ACT.dis(r1.u);const gs2=Object.keys(S.items).filter(k=>/^GS/.test(k)).reduce((t,k)=>t+S.items[k],0);ok(gs2===gs1,'dismantling fine gear gives no gem')}
 return {passed:checks.length,checks}})()`);console.log(JSON.stringify(out));process.exit(0)})().catch(e=>{console.error(e);process.exit(1)});
