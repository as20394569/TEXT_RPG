'use strict';
const assert=require('assert');
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const tests=W.eval(`(()=>{
 const passed=[];function ok(v,n){if(!v)throw Error(n);passed.push(n)}
 const OLD=Date.parse('2026-11-22T12:00:00Z'),NOW=Date.parse('2026-11-30T04:00:00Z');
 AUTH.newChar('isolated','swordsman','m','auth245',OLD);STORY=null;RUN=null;B=null;
 ACT.probe245=function(){S.probe245={now:authEconomyNow(),d:day8(),wk:week8(),historical:!!AUTH.historical}};AUTH_FREE.add('probe245');
 const seed='auth245',base=JSON.stringify(S);
 let r=AUTH.job({S:base,seed,ui:{TAB:'town'},tmin:OLD,tmax:NOW,now:NOW,gate:'enforce',log:[['a','probe245',null,0,OLD]]});
 let s=JSON.parse(r.S);ok(s.probe245.now===NOW,'new request uses server receive time');ok(s.probe245.d==='2026-11-30','old log cannot revisit previous daily period');ok(s.probe245.wk==='2026-11-30','old log cannot revisit previous weekly period');ok(!s.probe245.historical,'new request is not historical');ok(AUTH.econNow===0,'economy time does not leak between jobs');
 r=AUTH.job({S:base,seed,ui:{TAB:'town'},tmin:OLD,tmax:NOW,now:NOW,rules:'legacy',log:[['a','probe245',null,0,OLD]]});s=JSON.parse(r.S);ok(s.probe245.now===OLD&&s.probe245.historical,'committed replay retains original time');
 r=AUTH.job({S:base,seed,ui:{TAB:'town'},tmin:OLD,tmax:NOW,now:NOW,gate:'enforce',log:[['a','setTitle','old',0,OLD]]});ok(r.res.bad===1&&JSON.parse(r.S).title!=='old','retired title cannot enter new request');
 r=AUTH.job({S:base,seed,ui:{TAB:'town'},tmin:OLD,tmax:NOW,now:NOW,rules:'legacy',log:[['a','setTitle','old',0,OLD]]});ok(r.res.bad===0&&JSON.parse(r.S).title==='old','old title replay compatibility only');
 for(const name of AUTH_RETIRED){r=AUTH.job({S:base,seed,ui:{TAB:'town'},tmin:OLD,tmax:NOW,now:NOW,gate:'enforce',log:[[AUTH_SROLL.has(name)?'x':'a',name,null,0,OLD]],xseeds:['v245']});ok(r.res.bad===1,'new request denied '+name)}
 S=JSON.parse(base);S.lv=10;S.gold=1000000;const ck=craftKs6()[0],cost=bcCost6(ck,10);S.items[cost.mark]=30;S.items[cost.ore]=8;S.items[cost.beast]=4;const craftBase=JSON.stringify(S),gold0=S.gold;
 r=AUTH.job({S:craftBase,seed,ui:{TAB:'town',MODAL:{k:'smith'},SMTAB:'bcraft',SMCK:ck,SMBL:10},tmin:OLD,tmax:NOW,now:NOW,gate:'enforce',log:[['x','bcraft6',ck+'|10',0,OLD]],xseeds:['craft245']});s=JSON.parse(r.S);ok(!r.res.bad&&!r.res.gate,'boss craft accepted through actual server replay gate');ok(!(s.items[cost.mark]>0)&&!(s.items[cost.ore]>0)&&!(s.items[cost.beast]>0),'server replay deducts exactly thirty eight four');ok(gold0-s.gold===cost.g,'boss craft gold unchanged');ok(s.gear.length===JSON.parse(craftBase).gear.length+1,'server replay creates one gear');
 ok(!AUTH.historical,'historical marker restored after replay');return passed})()`);console.log(JSON.stringify({passed:tests.length,tests:Array.from(tests)}));W.close()})().catch(e=>{console.error(e);process.exit(1)});
