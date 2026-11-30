'use strict';
/* v24.5 approved economics: scenario/report only. Does not modify game data or run combat. */
const fs=require('fs'),path=require('path'),assert=require('assert'),crypto=require('crypto');
const ROOT=path.resolve(__dirname,'..'),OUT=path.join(ROOT,'docs');
async function main(){
 const gameFiles=['v6_gear.js','v6_mob.js','v7_map.js','v6data.js'];const initialHashes=Object.fromEntries(gameFiles.map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT,f))).digest('hex')]));
 const worker=fs.readFileSync(path.join(__dirname,'sim_worker.js'),'utf8').split('let chain = build()')[0]+'\nmodule.exports={build,get W(){return W}};';
 const m={exports:{}};new Function('require','module','__dirname','process',worker)(require,m,__dirname,{...process,argv:['node','sim',ROOT]});await m.exports.build();const W=m.exports.W;
 const get=q=>JSON.parse(W.eval('JSON.stringify('+q+')'));
 const D=get('({zones:ZN6.map((z,i)=>({i,name:AREAS[i].n,lo:z.lo,hi:z.hi})),fork:V6.FORKW,drop:V6.DROP,grp:V6.GRPP,groupMul:V6.GRPM,enh:V6.ENH,slots:SL6,dis:DISST})');
 const marg=[];for(let col=0;col<5;col++){const a=Object.entries(D.fork).map(([k,ps])=>[k,ps[col]]),sum=a.reduce((s,x)=>s+x[1],0),p={};for(const [k,w]of a)p[k]=col===3?w/sum/2:(w/sum+a.filter(x=>x[0]!==k).reduce((s,[j,v])=>s+v/sum*w/(sum-v),0))/2;if(col===3)p.camp=.5;marg.push(p)}
 const rarEV=rk=>D.drop[{N:0,E:1,B:2}[rk]].r.reduce((s,p,i)=>s+p*D.dis[i]/100,0);
 const types={main:'SWORD',off:'SHIELD',head:'H_HEAVY',body:'B_HEAVY',feet:'F_HEAVY',neck:'NECK',ring:'RING'};assert.equal(D.slots.length,7);assert.deepEqual(Object.keys(types),D.slots);
 W.eval("AUTH.newChar('Scenario','swordsman','m','v245-scenario',1795996800000);AUTH.on=false;AUTH.replay=true;AUTH.historical=false;AUTH.rules='24.5';render=()=>{};save=()=>{};S.adv=null");
 const rows=[],zones=[];
 for(const z of D.zones){
  const level=z.lo+4;W.eval(`S.lv=${level};S.gear=[];S.eq={};`);
  let u=1;for(const [slot,k]of Object.entries(types)){W.eval(`S.gear.push({u:${u},k:'${k}',lv:${level},p:0,r:1,af:[],sock:[]});S.eq['${slot}']=${u}`);u++}
  const set=get('SL6.map(sl=>{const g=gearBy(S.eq[sl]);return {slot:sl,type:g.k,level:g.lv,legal:canEquip(g,sl)&&eqGenOk6(g.k,g.lv),slotPriceMultiplier:slotPm(g.k)}})');assert(set.every(g=>g.legal));
  const costs={};for(const target of [5,10,15]){let stones=0,gold=0;for(let p=0;p<target;p++){const c=get(`(()=>{const g={k:'SWORD',lv:${level},p:${p}};return {stones:enhStone(g),gold:enhCost(g),probability:enhRate(g)/100}})()`);stones+=c.stones/c.probability;gold+=c.gold/c.probability}for(const k of Object.values(types)){const other=get(`Array.from({length:${target}},(_,p)=>{const g={k:'${k}',lv:${level},p};return enhCost(g)/(enhRate(g)/100)}).reduce((a,b)=>a+b,0)`);assert(Math.abs(other-gold)<1e-9)}costs[target]={single:{stones,gold},fullSet7:{stones:stones*7,gold:gold*7}}}
  // Same conservative route-weight model as v24.5 economy report, re-extracted from current game.
  const probs=D.grp[z.i===0?0:z.i===1?1:2].p;
  const normal=cap=>probs.reduce((s,p,i)=>{const n=Math.min(cap,i+1);return s+p*n*D.groupMul[n-1].drop*.12*rarEV('N')},0);
  const elite=.4*rarEV('E')+(z.i>=2?1:0)*.12*rarEV('N');
  const group=(cell,amb)=>(cell===3||cell===6||amb)?.35*elite+.65*normal(cell===0?2:cell===1?3:4):normal(cell===0?2:cell===1?3:4);
  let dismantle=group(0,false)+.5*rarEV('B')+.5*.12*rarEV('N')+.7*rarEV('B'),chest=0;
  for(let c=0;c<5;c++){const p=marg[c],cell=[1,2,3,5,6][c];dismantle+=p['普通戰鬥']*group(cell,false)+p['伏擊']*group(cell,true)+p['稀有怪']*.6*rarEV('E');chest+=p['寶箱']}
  dismantle+=chest*.4*D.drop[0].r.reduce((s,p,i)=>s+p*D.dis[Math.max(1,i)]/100,0);
  const direct=1+chest*.15;
  for(const minutes of [5,10,15,20])for(const salvage of [.25,.5,.75,1])for(const target of [5,10,15])for(const scope of ['single','fullSet7']){
   const c=costs[target][scope],stoneTrip=direct+salvage*dismantle,stoneHour=stoneTrip*60/minutes,stoneHours=c.stones/stoneHour;
   rows.push({zone:z.i+1,zoneName:z.name,equipmentLevel:level,tripMinutes:minutes,salvagePercent:salvage*100,target,scope,pieces:scope==='single'?1:7,directStonePerTrip:direct,dismantleStonePerTrip:salvage*dismantle,totalStonePerTrip:stoneTrip,stonePerHour:stoneHour,expectedStoneCost:c.stones,expectedGoldCost:c.gold,stoneSupplyHours:stoneHours,goldSupplyHours:null,requiredNetGoldPerHourToKeepPace:c.gold/stoneHours,requiredNetGoldPerTripToKeepPace:c.gold/(c.stones/stoneTrip),goldSupplyHoursFormula:`${c.gold}/netGoldPerHour`,jointHoursFormula:`max(${stoneHours},${c.gold}/netGoldPerHour)`});
  }
  zones.push({...z,representativeLevel:level,representativeSet:set,costs,directStonePerTrip:direct,allDismantledStonePerTrip:dismantle});
 }
 assert.equal(rows.length,960);assert(rows.every(r=>r.stoneSupplyHours>0&&r.expectedGoldCost>0));
 for(const z of zones)for(const t of [5,10,15])assert(Math.abs(z.costs[t].fullSet7.stones/7-z.costs[t].single.stones)<1e-9);
 const same=(a,b)=>Math.abs(a-b)<1e-9;assert(same(zones[0].costs[15].single.stones,410.49191314361593));
 const hashes={};for(const f of ['v6_gear.js','v6_mob.js','v7_map.js','v6data.js'])hashes[f]=crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT,f))).digest('hex');
 assert.deepEqual(hashes,initialHashes);
 const out={version:'24.5',kind:'approved-economy scenario analysis only',sourceHashes:hashes,formulas:{stones:'sum(enhStone(g_p)/(enhRate(g_p)/100))',gold:'sum(enhCost(g_p)/(enhRate(g_p)/100))',enhCost:'round(V6.ENH[p+1].g * max(0.1, equipmentLevel/100)); NO weapon/slot multiplier',stoneHour:'(directStonePerTrip + salvageFraction * allDismantledStonePerTrip) * 60/tripMinutes',stoneSupplyHours:'expectedStoneCost/stonePerHour',goldSupplyHours:'expectedGoldCost/actualNetGoldPerHour',jointSupplyHours:'max(stoneSupplyHours,goldSupplyHours) only if both incomes concurrently earned'},assumptions:{scenarioMinutes:[5,10,15,20],salvagePercent:[25,50,75,100],targetPlus:[5,10,15],scopes:['one SWORD','seven equipped legal swordsman items'],route:'equal branch choice, camp50%, normal cleared exploration, regionboss final, no defeat, no nightmare, no bonuses; excludes optional event/combat loot',salvage:'fraction of expected stone VALUE of equipment drops, assumed independent of rarity. If selectively retaining legendary/mythic then actual stone yield may be lower.',zone:'Lv5/15/.../95 representative inside each zone; gearLv+-2 remains same zone. Revisit lower zone to supply lower-tier equipment.',gold:'No measured or asserted fixed gold/hour. Gold supply hours intentionally null; costs and minimum net gold rate to match stone horizon are provided. Net gold excludes potion/rest/crafting/other expenses. Do not call stoneSupplyHours total enhancement time.',initialAssets:'zero starting stones/gold; NPC limited, weekly, one-time and market incomes excluded; any eligible bonus reduces time but cannot be assumed unlimited',slotPm:'used in craft/sale pricing, NOT enhancement. Actual enhancement gold is same for all seven types at same level. Seven-slot set explicitly validates shield offhand legality.'},zones,rows,checks:{runtimeLegalSetTenZones:true,rows960:true,actualRuntimeEnhFunctions:true,unchangedGameEconomicFiles:true,noCombatSimulation:true}};
 fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(path.join(OUT,'v245-enhance-scenarios.json'),JSON.stringify(out,null,2));
 const cols=Object.keys(rows[0]),esc=x=>'"'+String(x??'').replaceAll('"','""')+'"';fs.writeFileSync(path.join(OUT,'v245-enhance-scenarios.csv'),'\ufeff'+[cols.map(esc).join(','),...rows.map(r=>cols.map(k=>esc(r[k])).join(','))].join('\n'));
 let md='# v24.5 強化供給情境（不更動已批准數值）\n\n10區域 × 每趟5/10/15/20分鐘 × 分解25/50/75/100% × +5/+10/+15 × 單件/全套7件，共960列。CSV/JSON提供每列完整數值。只跑數學核算與裝備合法性，不跑戰鬥模擬。\n\n**stoneSupplyHours 是強化石取得情境時間，不是金幣已足夠的總養成時間。** 金幣取得時數需要實際淨金幣/小時，本次未測，所以欄位留空，不能假造固定金幣時速。每列提供追上該石頭供給時間所需的最低淨金幣/小時及每趟，總資源時間公式=max(石頭時間, 金幣需求/實際淨金幣時速)。\n\n代表套裝：劍士單手劍＋合法副手盾＋重甲頭身腳＋項鍊＋戒指，共7件。10區各以Lv5/15/…/95同級全套驗證canEquip與eqGenOk6。其他使用雙手武器且不能裝副手的職業實際可強化件數較少，不應套用7件。\n\n強化金幣實際公式為round(該級ENH.g×max(0.1,裝備等級/100))，不乘slotPm。slotPm只影響製作/售價，不能誤套到強化。失敗不降級，因此每階消耗除以成功率再加總。\n\n|區域|裝等|單件+5石/G|單件+10石/G|單件+15石/G|全套+15石/G|\n|---|---:|---:|---:|---:|---:|\n';
 for(const z of zones){const cell=(t,sc='single')=>z.costs[t][sc].stones.toFixed(2)+' / '+z.costs[t][sc].gold.toFixed(2);md+=`|${z.name}|${z.representativeLevel}|${cell(5)}|${cell(10)}|${cell(15)}|${cell(15,'fullSet7')}|\n`}
 for(const z of zones){md+=`\n## ${z.name}：Lv.${z.representativeLevel}\n\n下表每格為「單件+5 / +10 / +15 / 全套7件+15」石頭供給小時；各階金幣需求見上表，金幣不足時另加限制。\n\n|每趟分鐘|分解25%|分解50%|分解75%|分解100%|\n|---:|---:|---:|---:|---:|\n`;for(const minutes of [5,10,15,20]){const cells=[25,50,75,100].map(s=>[[5,'single'],[10,'single'],[15,'single'],[15,'fullSet7']].map(([t,sc])=>rows.find(r=>r.zone===z.i+1&&r.tripMinutes===minutes&&r.salvagePercent===s&&r.target===t&&r.scope===sc).stoneSupplyHours.toFixed(2)).join(' / '));md+=`|${minutes}|${cells.join('|')}|\n`}}
 md+='\n## 模型邊界\n\n- 兩條分岔等機率、營地選擇率50%，重複正常探索且100%通關、最後是區域首領並取金冠箱。直接石=首領箱1＋寶箱15%判定；怪物本體不直接掉強化石。分解來源依當前掉落與稀有度機率核算；未算事件額外戰鬥、事件裝備、掉落加成、惡夢。\n- 分解率指掉落裝備的預期石價值比例。如果專門留下高稀有度裝備，實際石量可能低於同件數隨機分解模型。副本、每日任務、每日3石商店、每週訂單和一次性獎勵都不當成每趟無限供給。\n- 每區用內側Lv5/15/…/95，避免裝備Lv±2跨區。玩家裝備升級不能把低等石變成高等石；低區裝備仍需回低區收集。\n- 所有時間是假設趟速與分解率的期望情境，非實測時速或保證。保留裝備、敗退、補給金幣、職業與操作差異均會改變結果。\n- 未變更已批准的採集量、首領製作、限額、強化成功率、成本、倍率或繼承規則。\n';
 fs.writeFileSync(path.join(OUT,'v245-enhance-scenarios.md'),md);
 console.log(JSON.stringify({rows:rows.length,zones:zones.length,slots:D.slots.length,stoneCost:zones[0].costs,example:rows.find(r=>r.zone===10&&r.tripMinutes===20&&r.salvagePercent===25&&r.target===15&&r.scope==='fullSet7'),checks:out.checks}));W.close();
}
main().catch(e=>{console.error(e);process.exit(1)});