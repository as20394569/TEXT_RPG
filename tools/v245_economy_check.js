'use strict';
// No combat simulation: exact route-weight expectations and runtime boundary checks.
const fs=require('fs'),path=require('path'),assert=require('assert'),vm=require('vm');
const ROOT=path.resolve(__dirname,'..');
async function main(){
 const worker=fs.readFileSync(path.join(__dirname,'sim_worker.js'),'utf8').split('let chain = build()')[0]+'\nmodule.exports={build,get W(){return W}};';
 const m={exports:{}};new Function('require','module','__dirname','process',worker)(require,m,__dirname,{...process,argv:['node','sim',ROOT]});await m.exports.build();const W=m.exports.W;
 const get=s=>JSON.parse(W.eval('JSON.stringify('+s+')'));
 const D=get('({fork:V6.FORKW,enh:V6.ENH,drop:V6.DROP,grp:V6.GRPP,groupMul:V6.GRPM,zones:ZN6.map((z,i)=>({i,n:AREAS[i].n,lo:z.lo,hi:z.hi})),mats:V6.MAT,quests:V6.QUEST,daily:DAILY,weekly:WEEKLY,main:CH.map(x=>x.rw),side:SQ.map(q=>({id:q.id,ch:q.ch,rw:q.rw})),bounty:NPC8CFG.bounty,recipe:BCN6,quality:BCW6,gather:GATHER_BASE6})');
 const weights=Object.keys(D.fork),marg=[];
 for(let col=0;col<5;col++){
  const a=weights.map(k=>[k,D.fork[k][col]]),sum=a.reduce((s,x)=>s+x[1],0),p={};
  for(const [k,w]of a)p[k]=col===3?w/sum/2:(w/sum+a.filter(x=>x[0]!==k).reduce((s,[j,v])=>s+v/sum*w/(sum-v),0))/2;
  if(col===3)p['營地']=.5; assert(Math.abs(Object.values(p).reduce((a,b)=>a+b,0)-1)<1e-12);marg.push(p);
 }
 const gather=marg.reduce((s,p)=>s+p['採集'],0),storyGather=gather-marg[1]['採集'];
 const rarEV=rank=>D.drop[{N:0,E:1,B:2}[rank]].r.reduce((s,p,i)=>s+p*[1,2,3,5,8,12][i]/100,0);
 const amount={};for(const target of [5,10,15])amount[target]=D.enh.slice(1,target+1).reduce((s,e)=>s+e.mat/(e.p/100),0);
 const reports=[];
 for(const z of D.zones){
  // Conservative repeatable field model: regular encounters + rare + both fixed strong/boss nodes + chest only.
  // Excludes optional event combat/gear, drop/luck buffs, nightmare bonus and one-time quests.
  const probs=D.grp[z.i===0?0:z.i===1?1:2].p;
  const normal=(cap)=>probs.reduce((s,p,i)=>{const n=Math.min(cap,i+1);return s+p*n*D.groupMul[n-1].drop*.12*rarEV('N')},0);
  const elite=.4*rarEV('E')+(z.i>=2?1:0)*.12*rarEV('N');
  const group=(cell,amb)=>((cell===3||cell===6||amb)?.35*elite+.65*normal(cell===0?2:cell===1?3:4):normal(cell===0?2:cell===1?3:4));
  let dis=group(0,false)+.5*rarEV('B')+.5*.12*rarEV('N')+.7*rarEV('B');
  let chestCount=0;
  for(let col=0;col<5;col++){const p=marg[col],cell=[1,2,3,5,6][col];dis+=p['普通戰鬥']*group(cell,false)+p['伏擊']*group(cell,true)+p['稀有怪']*.6*rarEV('E');chestCount+=p['寶箱'];}
  const chestR=D.drop[0].r.reduce((s,p,i)=>s+p*[1,2,3,5,8,12][Math.max(1,i)]/100,0);dis+=chestCount*.4*chestR;
  const direct=1+chestCount*.15; // Gold boss box; monster bodies do not directly drop stones.
  const rate=direct+dis,mins=[2,5,10];
  const mainStone=D.main[z.i]?.items?.stone||0,sideStone=D.side.filter(x=>x.ch===z.i).reduce((s,q)=>s+(q.rw.items?.stone||0),0);
  reports.push({...z,oreBefore:gather/2,herbBefore:gather/2,oreAfter:gather*9/2,herbAfter:gather*9/2,storyOreAfter:storyGather*9/2,gatherAffix20:gather*9.2/2,directStoneLowerBound:direct,dismantleStoneLowerBound:dis,stoneTotalLowerBound:rate,stoneHourScenarios:Object.fromEntries(mins.map(m=>[m,rate*60/m])),enhHours5min:Object.fromEntries(Object.entries(amount).map(([k,v])=>[k,v/(rate*12)])),enhGoldExpectedAtZoneMid:Object.fromEntries([5,10,15].map(t=>[t,D.enh.slice(1,t+1).reduce((s,e)=>s+Math.round(e.g*Math.max(.1,(z.lo+z.hi)/2/100))/(e.p/100),0)])),mainQuestStoneOnce:mainStone,sideQuestStoneOnce:sideStone,oreGeneralCraftRuns:4/(gather*9/2),oreBossCraftRuns:8/(gather*9/2),herbPotionRuns:2/(gather*9/2)});
 }
 // Actual runtime checks, not mirrored arithmetic: force each category via deterministic random, run the final runNext chain.
 W.eval("AUTH.newChar('EconomyCheck','swordsman','m','v245-economy',1795996800000);AUTH.on=false;AUTH.replay=true;render=()=>{};save=()=>{};S.lv=100;S.cleared={};S.main={ch:0,acc:true,mid:false};B=null;STORY=null");
 assert.equal(W.eval("potShop('hp')"),'IT011');
 W.eval("S.items.pot2=7;migratePots6()");assert.equal(W.eval("S.items.IT101"),7); // Existing legacy potions retain historical level conversion.
 W.eval("AUTH.historical=true;Math.random=()=>.75");assert.equal(W.eval('gatherQty6()'),1);assert.equal(W.eval('BCN6.mark'),10);assert.equal(W.eval("potShop('hp')"),'IT101');W.eval('AUTH.historical=false');
 const tests=[];
 for(let z=0;z<10;z++)for(const [r,k] of [[.25,1],[.75,2]]){
  W.eval(`S.items={};S.z6={};RUN={area:${z},step:-1,nodes:['gather'],loot:{items:[]},view:{}};Math.random=()=>${r};runNext()`);
  assert.equal(W.eval(`S.items[matId(${z},${k})]`),9);assert.equal(W.eval(`zst6(${z}).ga`),1);tests.push({z,kind:k,n:9});
 }
 assert.equal(D.recipe.mark,30);assert.deepEqual(D.quality,[0,0,61.5,35,3.25,.25]);
 const out={version:'24.5',method:'exact weight enumeration; deterministic runtime tests; no combat simulation',assumptions:{routeChoice:'each offered branch equally likely; camp chosen50%; repeated cleared field zone; finalregionboss; nofirststoryoverride except story column',stoneModel:'conservative expected field income; dismantle ALL dropped gear; gold boss box; excludes events/buffs/new equipment retained; success100%; monster level atzone interior',hourly:'2/5/10minute scenario only, NOT measured player hourlyrate',levelBoundary:'gear +/-2 level can move stones to adjacentzone; reported pertrip total assumesinteriorlevel. Stoneuse tied equipmentlevel.',npc:'bossbounty1stone x3/day/zone; gearorders2/week x1stone; daily quests5+allcomplete3=8/day; shop3/day account-character stock sharedzones; weeklyquests15/week. Count onlyeligible clearedlimits; notpertrip recurring'},forkMarginals:marg,gatherNodes:gather,storyGatherNodes:storyGather,enhanceStoneExpected:amount,disStoneRarityEV:{N:rarEV('N'),E:rarEV('E'),B:rarEV('B')},zones:reports,runtimeTests:tests,checks:{runNextTenZonesBothResources:true,legacyPotionAssetsPreserved:true,highLevelLockedZoneSupply:true,bossRecipe30:true,bossQualityUnchanged:true,historicalGatherRecipePotionReplay:true}};
 fs.mkdirSync(path.join(ROOT,'docs'),{recursive:true});fs.writeFileSync(path.join(ROOT,'docs/v24.5-economy.json'),JSON.stringify(out,null,2));
 let md='# v24.5 素材與強化石核算\n\n以當前程式權重與配方計算，沒有大型戰鬥模擬。二選一路徑等機率，營地選擇率50%；實際玩家路線偏好會改變平均。\n\n採集權重完全保留，避免排擠戰鬥、劇情及其他事件；單次由1提高到9，採集詞條仍最多20%機率額外1個。每趟礦石與草藥各由'+(gather/2).toFixed(4)+'提高至'+(gather*4.5).toFixed(4)+'；20%採集詞條各'+(gather*4.6).toFixed(4)+'。首次主線插入劇情的趟次各'+(storyGather*4.5).toFixed(4)+'。同區採集，10區一致；回低區探索仍取得低區素材。\n\n首領製作：同區印記30、礦石8、獸材4，金幣維持原公式。一般製作礦石4＋獸材2；藥水草藥1或2；寶石魔晶3＋礦石2；每週素材訂單10，皆維持。礦石8約'+(8/(gather*4.5)).toFixed(2)+'趟，礦石4約'+(4/(gather*4.5)).toFixed(2)+'趟；草藥2約'+(2/(gather*4.5)).toFixed(2)+'趟。\n\n強化不降級、失敗只扣消耗，所以每級期望材料=單次材料/成功率。+5='+amount[5].toFixed(3)+'、+10='+amount[10].toFixed(3)+'、+15='+amount[15].toFixed(3)+'。取消繼承後每件重新支付，7件+15合計'+(7*amount[15]).toFixed(3)+'石。成功率、金幣與倍率均未修改。\n\n|區域|直接石/趟下界|全分解石/趟下界|合計|5分鐘/趟石/小時|+5時|+10時|+15時|\n|---|---:|---:|---:|---:|---:|---:|---:|\n';
 for(const z of reports)md+=`|${z.n}|${z.directStoneLowerBound.toFixed(3)}|${z.dismantleStoneLowerBound.toFixed(3)}|${z.stoneTotalLowerBound.toFixed(3)}|${z.stoneHourScenarios[5].toFixed(2)}|${z.enhHours5min[5].toFixed(2)}|${z.enhHours5min[10].toFixed(2)}|${z.enhHours5min[15].toFixed(2)}|\n`;
 md+='\n上表為保守數學模型：通關率100%、首領選金冠箱、掉落裝備全部分解、無掉落/幸運加成、不含事件額外戰鬥與裝備。怪物本體不直接掉石，直接來源為首領箱1及寶箱15%石。2/5/10分鐘僅敏感度情境，不是實測時速；保留裝備、通關失敗、戰鬥速度與裝備Lv±2跨區會延長同區養成。明確公式和三種時速見JSON。\n\n限額補充（不可當每趟無限產出）：每區首領懸賞每日最多3石；兩張裝備訂單合計2石/週但交出裝備有分解機會成本；每日任務5＋全完成3=8石/日（毛收入，要先強化一次；最低+1支出2石，淨額至多6石）；每週任務15石（含霧淵/煉獄條件）；每日商店仍3石但各區共用額度。主線及支線一次性石收益各區見JSON，不列持續時速。市場僅玩家間轉移，關閉期間不計新增供給。\n\n成本判斷：+5低成本，+10可作換裝常態；+15多件裝備有明顯重複養成成本。暫不改費用、成功率或倍率；建議先觀察正常通關時間、實際保留裝備率與分區石庫存。若實測瓶頸成立，可由製作人定案有限額的每週訂單石獎勵提高或每日3石供應調整，避免恢復無限購買或強化繼承。\n\n驗證：20個最終runNext同區採集案例（10區×礦石/草藥）皆9個；角色Lv100但只開草原補給仍IT011；舊pot2持有7轉換保留7個原Lv100對應藥品；新操作30印記與品質表未變；已提交歷史重播保留採集1、印記10及舊藥品區域映射。\n';
 fs.writeFileSync(path.join(ROOT,'docs/v24.5-economy.md'),md);console.log(JSON.stringify({gather:gather,eachBefore:gather/2,eachAfter:gather*4.5,storyEach:storyGather*4.5,enh:amount,stone:reports.map(z=>[z.n,z.stoneTotalLowerBound,z.enhHours5min[15]]),checks:out.checks}));W.close();
}
main().catch(e=>{console.error(e);process.exit(1)});