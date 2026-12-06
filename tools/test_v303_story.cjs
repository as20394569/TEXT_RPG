/* 3.0.3 主線擴充：第二～十章 8 步、目標都在該大地區地圖上、每步劇情與中段劇情會播放、章節能完成。用法：node tools/test_v303_story.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('s','swordsman','m','st1',Date.parse('2026-12-04T04:00:00Z'));STORY=null;S.lv=99;
for(let ch=1;ch<10;ch++){const c=CH[ch];ok(c.steps.length===12,'ch'+(ch+1)+' has 12 steps (3.1.9)');
  const ids=new Set();for(let j=0;j<5;j++)for(const x of mapSlots6(ch,j))ids.add(x.id);
  ok(c.steps.every(s=>ids.has(s.mob)),'ch'+(ch+1)+' every target is on its zone map');
  ok(c.steps[11].type==='boss'&&c.steps[11].mob===AREAS[ch].boss,'ch'+(ch+1)+' ends with the zone main boss');
  ok(CH303[ch].L.length===11&&CH303[ch].L.every(L=>L.filter(x=>x&&x.length).length>=2),'ch'+(ch+1)+' has 11 step stories');
  S.main={ch,step:0,prog:0,acc:true,mid:false,pre:false,ss36:0};let plays=[];const _p=play;play=function(L,key,t,cb){plays.push(L.length);STORY=null;cb&&cb()};
  for(let k=0;k<12;k++){const st=c.steps[k];if(st.type==='boss')track('boss',st.mob);else for(let i=0;i<st.n;i++)track('kill',st.mob);B=null;STORY=null;chStory303()}
  play=_p;ok(S.main.step===12&&mainReady(),'ch'+(ch+1)+' all steps complete');ok(plays.length===11&&S.main.mid===true,'ch'+(ch+1)+' plays 11 step stories and the mid story ('+plays.join(',')+')')}
return {passed:checks.length,checks}})()`);console.log(JSON.stringify(r));process.exit(0)})().catch(e=>{console.error(String(e));process.exit(1)});
