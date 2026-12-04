/* 3.0.3 生活內容（釣魚）：湖畔入口、水域解鎖、魚餌、拋竿／收線／放線、收集獎勵、釣魚等級。用法：node tools/test_v303_life.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('f','swordsman','m','fi1',Date.parse('2026-12-04T04:00:00Z'));STORY=null;RUN=null;B=null;MODAL=null;TAB='town';render();
ok(document.getElementById('app').innerHTML.includes('data-v="fish37"'),'town shows the 湖畔 facility');
ACT.fac('fish37');ok(MODAL&&MODAL.k==='fish37'&&MV.fish37().b.includes('拋竿'),'湖畔 modal opens');
ok(fwOpen37(0)&&!fwOpen37(1),'only the first water is open at start');S.cleared[0]=1;ok(fwOpen37(1),'second water opens after zone 1 boss');
S.gold=100000;ACT.bait37('10');ok(S.items.BAIT37===10&&S.gold===100000-10*BAIT37.price,'buy 10 bait');
const sim=(smart,n)=>{let got=0,tiers=[0,0,0,0,0];S.items.BAIT37=n;for(let k=0;k<n;k++){ACT.fishCast37();let g=0;while(S.fx37&&g++<30){const f=S.fx37;tiers[f.i]+=0;if(smart&&(f.warn||f.t>=62))ACT.fishLet37();else ACT.fishReel37()}}return got};
const c0=Object.values(fishSt37().c).reduce((t,x)=>t+x.n,0);sim(false,40);const c1=Object.values(fishSt37().c).reduce((t,x)=>t+x.n,0);sim(true,40);const c2=Object.values(fishSt37().c).reduce((t,x)=>t+x.n,0);
const dumb=(c1-c0)/40,smart=(c2-c1)/40;ok(smart>dumb+.2&&dumb<.5&&smart>=.5&&smart<=.92,'reading the tension matters (always reel '+Math.round(dumb*100)+'%, smart '+Math.round(smart*100)+'%)');
ok(lifeLv6('f')>1,'fishing level rises ('+lifeLv6('f')+')');
const st=fishSt37();for(let i=0;i<5;i++)st.c[fishId37(0,i)]=st.c[fishId37(0,i)]||{n:1,max:10};S.fw37=0;const g0=S.gold;ACT.fishRw37('0');ok(st.rw[0]&&S.gold===g0+300,'water 1 collection reward');ACT.fishRw37('0');ok(S.gold===g0+300,'reward only once');
ok(ITEMS.FS05&&ITEMS.FS05.sell>ITEMS.FS01.sell*10,'legendary fish sell far above common');
S.items.BAIT37=1;ACT.fishCast37();ok(S.fx37&&MV.fish37().b.includes('收線'),'minigame shows reel/let buttons');ACT.fishQuit37();ok(!S.fx37,'quit fishing');
return {passed:checks.length,checks}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
