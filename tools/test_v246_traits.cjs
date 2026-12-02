'use strict';
/* v24.6 怪物特性與惡夢詞綴：照說明生效（24.6 規則）；24.5 錄製的戰鬥維持舊行為（只顯示、不生效）。 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n);checks.push(n)}
 const now=Date.parse('2026-12-01T04:00:00Z');AUTH.newChar('trait','swordsman','m','trait246',now);STORY=null;RUN=null;B=null;
 const battle=ver=>{AUTH.ruleVersion=ver;B=null;RUN=null;S.main.ch=Math.max(S.main.ch||0,1);S.lv=20;S.hp=stats().HP;
   try{ACT.startRun(0)}catch(e){}if(RUN&&RUN.map&&!B){ACT.fieldOk(RUN.area+'|0|0|1');ACT.mapFight6(RUN.area+'|0|0')}for(let i=0;i<40&&!B;i++){try{ACT.runNext()}catch(e){}}if(!B)throw Error('no battle');
   B.adds=[];B.kind='normal';B.st={};B.fb=[];B.aff=[];B.max=B.hp=100000;B.ac=0;B.turn=0;B.block6=0;B.dr6First=0;B.critRes6=0;B.eres6=null;B.thorn6=0;return B};
 const mod=(o)=>foeDmgMod6(1000,Object.assign({stat:'ATK',cr:false,o:{}},o));
 /* 鋼皮 */
 battle('24.6');B.trait='iron';ok(Math.round(mod({}))===650,'iron: -35% when not stunned');
 battle('24.5');B.trait='iron';ok(Math.round(mod({}))===1000,'iron: 24.5 unchanged');
 /* 魔障：魔法 -40%，爆擊打破 2 次行動 */
 battle('24.6');B.trait='ward';ok(Math.round(mod({stat:'MAG'}))===600,'ward: magic -40%');mod({stat:'MAG',cr:true});ok(Math.round(mod({stat:'MAG'}))===1000,'ward: broken by crit');B.ac=2;ok(Math.round(mod({stat:'MAG'}))===600,'ward: restored after 2 actions');
 /* 疊甲 */
 battle('24.6');B.trait='plate';const p=[mod({}),mod({}),mod({}),mod({}),mod({})].map(Math.round);ok(p.join()==='1000,850,700,550,400','plate: stacks to -60% '+p.join());B.ac=1;ok(Math.round(mod({}))===1000,'plate: resets after its action');
 /* 霧隱 */
 battle('24.6');B.trait='veil';ok(Math.round(mod({}))===500&&Math.round(mod({}))===1000,'veil: first hit per action halved');
 /* 尖刺：反彈 20%，不致死 */
 battle('24.6');B.trait='spike';S.hp=stats().HP;const h0=S.hp;mod({});ok(h0-S.hp===200,'spike: reflects 20%');S.hp=50;mod({});ok(S.hp===1,'spike: never lethal');
 battle('24.5');B.trait='spike';S.hp=stats().HP;const h1=S.hp;mod({});ok(S.hp===h1,'spike: 24.5 unchanged');
 /* 惡夢反射 */
 battle('24.6');B.aff=['reflect'];S.hp=stats().HP;const h2=S.hp;const d2=mod({});ok(h2-S.hp===Math.round(d2*.15),'nightmare reflect: 15% '+(h2-S.hp)+' of '+d2);
 /* 狂怒：行動 8 次後攻擊 ×1.8 */
 battle('24.6');B.trait='enrage';const atk=()=>{let t=0;for(let i=0;i<400;i++){const r=foeHit6(B,null,stats(),{sure:1});t+=r.d}return t/400};
 B.turn=0;const a0=atk();B.turn=8;const a8=atk();ok(a8/a0>1.6&&a8/a0<2.0,'enrage: x1.8 after 8 actions '+(a8/a0).toFixed(2));
 battle('24.5');B.trait='enrage';B.turn=0;const b0=atk();B.turn=8;const b8=atk();ok(b8/b0>.85&&b8/b0<1.15,'enrage: 24.5 unchanged');
 /* 磨刃：營地傷害加成算進傷害 */
 const hit=()=>{let t=0;for(let i=0;i<400;i++){B.hp=B.max;const r=hitFoe('ATK',1,{sure:1});t+=r.d}return t/400};
 battle('24.6');RUN.tower=0;RUN.trial=0;RUN.hone=0;const n0=hit();RUN.hone=1;const n1=hit();ok(n1/n0>1.07&&n1/n0<1.17,'hone: +12% damage '+(n1/n0).toFixed(3));
 battle('24.5');RUN.tower=0;RUN.trial=0;RUN.hone=0;const o0=hit();RUN.hone=1;const o1=hit();ok(o1/o0>.94&&o1/o0<1.06,'hone: 24.5 unchanged');
 /* 淨化：清掉新系統的持續傷害 */
 battle('24.6');B.trait='cleanse';stAdd(B,'BURN',{dur:3,src:{atk:10,mag:10}});ok(has6(B,'BURN'),'burn applied');B.hp=B.max-5000;tick6(stats());ok(!has6(B,'BURN')&&B.hp>B.max-5000,'cleanse: clears v6 burn and heals');
 return {passed:checks.length,checks}})()`);W.close();console.log(JSON.stringify(out))})().catch(e=>{console.error(e);process.exit(1)});
