const {load}=require('/home/claude/text_rpg/tools/test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{
AUTH.newChar('sim','swordsman','m','sim10',Date.now());AUTH.ruleVersion='24.6';
AUTH.play.open({S:JSON.stringify(S),log:[],seed:'s1',dseed:'d1',rulesVersion:'24.6',ui:{TAB:'town',AUTO:true,MODAL:null}});
let bvt=0,vt=0,n=0,cid=1000,log=[],gates=[],kills=0,deaths=0,fights=0,gathers=0;const L=t=>{if(log.length<400)log.push(Math.round(vt/60000)+'m Lv'+S.lv+' '+t)};
const step=(acts,want)=>{const st=AUTH.play.step({acts:acts||[],want:want||300,seed:'a'+(n++),dseed:'b'+n});vt+=st.vt||0;if(st.res&&st.res.gate&&st.res.gate.length)gates.push(...st.res.gate.slice(0,3));return st};
const act=(a,v,extra)=>step([...(extra||[]),[a,v===undefined?null:v]],200);
const story=()=>{let k=0;while(STORY&&k++<50)act('storySkip')};
const drops={},dropN=[0];const battle=()=>{let k=0;fights++;const v0=vt;const u0=new Set(S.gear.map(g=>g.u));while(B&&k++<400){step([],3000);story()}bvt+=vt-v0;for(const g of S.gear)if(!u0.has(g.u)){dropN[0]++;drops[SLOTS[GEAR[g.id].slot]]=(drops[SLOTS[GEAR[g.id].slot]]||0)+1}if(S.hp<=0||(RUN&&RUN.view&&/敗|撤/.test(RUN.view.title||''))){deaths++;L('戰敗')}};
const town=()=>{if(RUN&&!B){act('mapHome6');story();if(RUN&&RUN.view&&RUN.view.type==='res')act('finish')}};
const lv0={},lvT={};let guard=0,fails=0,feat={},bossTry=0;
while(S.lv<10&&guard++<4000){if(!lvT[S.lv])lvT[S.lv]={m:Math.round(vt/60000),k:kills};
  if(!lv0[S.lv]){lv0[S.lv]=1;L('升到 Lv'+S.lv+'，金幣 '+S.gold)}
  story();
  if(!RUN&&!B){ // 城鎮
    act('tab','town');
    const m=S.main;
    if(false){act('mainAccept');story();L('接主線第 '+(m.ch+1)+' 章：'+CH[m.ch].t+(m.acc?'':'（失敗）'))}
    else if(m.acc&&mainReady()){act('mainDone');story();L('完成主線 → 第 '+(S.main.ch+1)+' 章')}
    {act('tab','char');act('ctab','attr');while(S.pts>0){const p0=S.pts;act('addPt',S.pts%3===0?'VIT':'STR');if(S.pts===p0)break;feat.pt=(feat.pt||0)+1}
     act('ctab','tal');for(let k=0;k<5&&talFree6()>0;k++){const t=TALS().find(talCan6);if(!t)break;const f0=talFree6();act('talSel',t.id);act('talUp',t.id);if(talFree6()<f0){feat.tal=(feat.tal||0)+1;L('點天賦「'+t.n+'」')}else break}
     act('tab','town');act('openM','smith');for(const sl of ['main','body','head','feet','off']){const g=S.eq[sl]?gearBy(S.eq[sl]):null;if(!g)continue;act('smSel',g.u);let k=0;while(canEnh(g)&&g.p<6&&k++<6){const p0=g.p;try{ACT.enh(g.u)}catch(e){}step([],2000);if(g.p>p0){feat.enh=(feat.enh||0)+1}}}act('closeM');
     act('tab','char');act('ctab','gear');const e0=JSON.stringify(S.eq);act('autoEq');act('ctab','build');if(JSON.stringify(S.eq)!==e0)L('自動換上更好的裝備');
     for(const x of MAT36.filter(x=>(S.items[x.id]||0)>0)){const r=refine36(x.id);if(r.ok)feat.refine=(feat.refine||0)+1}
     const g0=S.gold;act('tab','bag');{const s0=JSON.stringify(S.items);try{ACT.disAll()}catch(e){}if(JSON.stringify(S.items)!==s0)feat.dis=(feat.dis||0)+1}/* 分解、強化、精煉是伺服器擲骰的城鎮動作，本機模擬直接呼叫 */if(S.gold>g0){L('賣裝備 +'+(S.gold-g0)+'G');feat.sell=(feat.sell||0)+1}
     if(false){for(const q of Q36.filter(q=>q.r===0&&q.a<=Math.floor((S.lv-1)/2))){const st0=(S.q6||{})[q.id];if(!st0||(!st0.acc&&!st0.done)){act('q6acc',q.id);if(S.q6&&S.q6[q.id]&&S.q6[q.id].acc)feat.qacc=(feat.qacc||0)+1}else if(st0.acc&&q6Prog(q)>=q.c){const gg=S.gold;act('q6done',q.id);if(!(S.q6[q.id]||{}).acc){feat.qdone=(feat.qdone||0)+1;L('完成委託「'+q.n+'」')}}}act('tab','town')}}
    if(S.hp<stats().HP*.7){const g0=S.gold;act('openM','inn');act('rest');act('closeM');if(S.gold<g0)L('旅店休息 -'+(g0-S.gold)+'G');else{L('沒錢住旅店（'+S.gold+'G），賣東西');act('tab','bag');act('sellAll',2);act('tab','town');act('openM','inn');act('rest');act('closeM')}}
    // 區域：主線章節對應的地區（最多到已開放）
    const ar=Math.min(S.main.ch,AREAS.length-1);const a=areaOpen6(ar)?ar:0;
    act('tab','adv');act('startRun',a);if(!RUN){L('出發失敗 '+gates.slice(-2).join(','));break}continue}
  if(RUN&&RUN.view&&RUN.view.type==='res'){act('runNext');continue}
  if(B){battle();continue}
  if(!RUN.map){act('runNext');continue}
  if(S.hp<stats().HP*.35){L('回城補血');town();continue}
  const a=RUN.area,st=null;
  // 主線首領
  if(st&&st.type==='boss'&&bossReady(a)&&S.lv>=ZN6[a].hi-1&&S.hp>=stats().HP*.9&&(bossTry=(bossTry||0)+1)%4===1){act('mapLoc6',4);step([['fieldOk',a+'|4|30|'+(cid++)],['mapDo6','boss|'+a+'|4|30']],300);story();if(RUN&&RUN.view&&RUN.view.type==='gate')act('bossGo');if(B){L('挑戰主線首領 '+B.m.n+'（我方 HP '+S.hp+'/'+stats().HP+'、攻 '+stats().ATK+'、武器 +'+((gearBy(S.eq.main)||{}).p||0)+'、防具 +'+((gearBy(S.eq.body)||{}).p||0)+'）');battle();L(S.cleared[a]?'首領擊敗':'首領未擊敗')}else{act('runNext');story()}continue}
  // 選區域：依等級
  const j=Math.max(0,Math.min(4,Math.floor((S.lv-ZN6[a].lo)/2)));if(RUN.map.loc!==j)act('mapLoc6',j);
  const P=mapSlots6(a,j);
  // 主線擊殺目標優先
  let tgt=null;if(st&&st.type==='kill'){tgt=P.find(x=>x.k==='N'&&MOB36.find(m=>m.id===x.id&&m.art===st.mob))}
  if(!tgt){const qt=P.filter(x=>x.k==='N'&&qTgt36(x.id));if(qt.length&&Math.random()<.7)tgt=qt[Math.floor(Math.random()*qt.length)]}
  if(!tgt){const cand=P.filter(x=>x.k==='N'&&x.lv<=S.lv+1);tgt=cand[Math.floor(Math.random()*cand.length)]||P[0]}
  if(false){const g=P.find(x=>x.k==='G');step([['fieldOk',a+'|'+j+'|'+g.s+'|'+(cid++)],['mapGather6',a+'|'+j+'|'+g.s]],300);gathers++;if(B)battle();else if(RUN&&RUN.view&&RUN.view.type==='res')act('runNext');}
  step([['fieldOk',a+'|'+j+'|'+tgt.s+'|'+(cid++)],['mapFight6',a+'|'+j+'|'+tgt.s]],300);
  if(B){kills++;battle()}else{L('開打失敗 view='+(RUN&&RUN.view&&RUN.view.type)+' loc='+(RUN&&RUN.map&&RUN.map.loc)+' tgt='+JSON.stringify(tgt)+' story='+!!STORY+' modal='+JSON.stringify(MODAL));if(RUN&&RUN.view&&RUN.view.type!=='map'){act('runNext');log.pop()}else if(++fails>5)break}
}
town();
const bag=Object.entries(S.items).filter(([k,v])=>v>0).slice(0,15).map(([k,v])=>itemN6(k)+'×'+v).join('、');
return JSON.stringify({dropN:dropN[0],drops,lvT,battleMin:Math.round(bvt/60000),kills,feat,lv:S.lv,minutes:Math.round(vt/60000),fights,deaths,gathers,gold:S.gold,main:S.main,cleared:S.cleared,gear:S.gear.length,named:Object.keys((S.dex||{}).nm||{}).length,rep:S.rep36,pets:Object.keys(S.pets36||{}),bag,gates:[...new Set(gates)].slice(0,10),log:log.slice(-15)});
})()`);console.log(out);process.exit(0)})();
