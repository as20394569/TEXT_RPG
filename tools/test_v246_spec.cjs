'use strict';
/* v24.6 技能專精：熟練 Lv.3 解鎖、A／B 二選一、效果併入天賦效果清單；24.5 規則下完全無效；戰鬥中不能切換。 */
const {load}=require('./test_v245_server.cjs');
(async()=>{const W=await load();const out=W.eval(`(()=>{const checks=[];function ok(v,n){if(!v)throw Error(n);checks.push(n)}
 const now=Date.parse('2026-12-01T04:00:00Z');AUTH.newChar('spec','swordsman','m','spec246',now);STORY=null;RUN=null;B=null;S.lv=30;
 AUTH.ruleVersion='24.6';
 const acts=Object.values(SK).filter(x=>x.c===S.cls&&x.act&&x.lv<=S.lv&&skOk6(x.id));ok(acts.length>=3,'has active skills');
 const kinds={};for(const x of acts)kinds[x.id]=specKind6(x.id);ok(Object.values(kinds).every(Boolean),'every active skill has a spec kind '+JSON.stringify(kinds));
 for(const x of Object.values(SK).filter(x=>x.act)){const o=specOpts6(x.id);if(!o||!o.A||!o.B||!o.A.e.length||!o.B.e.length)throw Error('spec options missing '+x.id)}checks.push('all 130 active skills have two options');
 const k=acts.find(x=>x.dmg&&x.cd>=2&&specKind6(x.id)==='single')||acts.find(x=>x.dmg&&x.cd>=2);ok(!!k,'pick damage skill '+(k&&k.id));const id=k.id;
 S.skm={};ACT.skSpec(id+'|A');ok(!(S.spec&&S.spec[id]),'locked below mastery 3');
 S.skm={[id]:100};EFC=null;const cd0=cdOf6(id),dm0=effSum('skdmg',id),pe0=effSum('skpen',id);
 ACT.skSpec(id+'|A');ok(S.spec[id]==='A','choose A');const oA=specOpts6(id).A;
 const want=k2=>oA.e.filter(e=>e[0]===k2).reduce((a,e)=>a+e[1],0);
 ok(effSum('skdmg',id)-dm0===want('skdmg')&&effSum('skpen',id)-pe0===want('skpen'),'A effects applied '+JSON.stringify(oA));
 ACT.skSpec(id+'|B');ok(S.spec[id]==='B','switch to B');const oB=specOpts6(id).B;ok(oB.e.every(([kk,v])=>effSum(kk,id)>=v-0.001||v<0),'B effects applied '+JSON.stringify(oB));ok(effSum('skdmg',id)===dm0+oB.e.filter(e=>e[0]==='skdmg').reduce((a,e)=>a+e[1],0),'A removed after switching');
 ACT.skSpec(id+'|B');ok(!S.spec[id],'tap again clears');
 ACT.skSpec(id+'|A');AUTH.ruleVersion='24.5';EFC=null;ok(effSum('skdmg',id)===dm0&&cdOf6(id)===cd0,'24.5 rules: no effect');
 ACT.skSpec(id+'|B');ok(S.spec[id]==='A','24.5 rules: cannot change');AUTH.ruleVersion='24.6';
 B={p6:{}};ACT.skSpec(id+'|B');ok(S.spec[id]==='A','cannot change in battle');B=null;
 const h=Object.values(SK).find(x=>x.c===S.cls&&x.act&&!x.dmg);if(h){S.skm[h.id]=100;ACT.skSpec(h.id+'|A');ok(S.spec[h.id]==='A','non-damage skill spec selectable')}
 const html=skTab6();ok(/data-a="skSpec"/.test(html),'skill tab shows spec buttons');
 return {passed:checks.length,checks}})()`);W.close();console.log(JSON.stringify(out))})().catch(e=>{console.error(e);process.exit(1)});
