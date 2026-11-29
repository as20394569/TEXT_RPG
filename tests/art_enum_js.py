import asyncio,sys,json
sys.path.insert(0,'/home/claude/text_rpg/tests')
from harness import page,setup_char
JS=r"""async()=>{for(let i=0;i<50&&!ARTSET;i++)await new Promise(r=>setTimeout(r,100));
const out=[];const add=(cat,key,res,how)=>out.push({cat,key,res,how});
const resolve=(cat,k)=>{if(!k)return;if(k in ATL){add(cat,k,'atlas_ui','atlas');return}const r=artSrc(k);add(cat,k,r||null,r===k?'file':r?'fallback':'missing')};
const jobs=[...Object.keys(CLS),...Object.keys(ADV)];
const SUF=['','_hurt','_low','_win','_lose','_atk','_skill','_cast','_stand','_dm'];
for(const j of jobs)for(const x of ['m','f']){for(const s of SUF)resolve('class','class_'+j+'_'+x+s);for(const e of ['','_smile','_serious'])resolve('portrait','portrait_'+j+'_'+x+e);resolve('anim','an_'+j+'_'+x);
  for(const k of Object.keys(SK).filter(k=>{const c=SK[k].c;return c===j}))resolve('skillpose','class_'+j+'_'+x+'_sk_'+k)}
for(const k of Object.keys(MOBS)){if(k==='dummy8')continue;for(const s of ['','_a1','_a2','_a3','_lose','_atk','_hurt','_charge'])resolve('mob','mob_'+k+s)}
for(const n in NPC)resolve('npc','portrait_'+NPC[n]);for(const n in NPC)resolve('npcart',NPC[n]);
for(const a of AREAS){resolve('area','area_'+a.id);for(const b of bgList(a))resolve('battle',b)}
for(const k of Object.keys(SK))add('skillicon',k,skIcK6(k),skIcK6(k) in ATL?'atlas':(ARTSET.has(skIcK6(k))?'file':'missing'));
for(const k of Object.keys(ITEMS)){const q='item_'+k;add('item',q,q in ATL?'atlas_ui':(ARTSET.has(q)?q:null),q in ATL?'atlas':ARTSET.has(q)?'file':'missing')}
try{for(const k of EQK)for(const lv of [1,21,41,61,81]){const id=tplId(k,lv);const h=gIco(id);const m=h.match(/art\/([\w]+)\.webp/),at=/class="ii at"/.test(h);add('gear',id,m?m[1]:at?'atlas_ui':null,m?'file':at?'atlas':'none')}}catch(e){add('gear','err',String(e),'err')}
for(let c=1;c<=CH.length;c++)for(const p of ['intro','mid','outro'])for(const x of ['m','f'])resolve('story','story_ch'+c+'_'+p+'_'+x);
for(const e of EVENTS)resolve('event','event_'+e.id);
resolve('ui','title_bg');resolve('ui','town_bg');
return {out,files:[...ARTSET]}}"""
async def m():
  async with page(seed=1) as pg:
    await setup_char(pg,'swordsman','',30,3)
    r=await pg.evaluate(JS)
    json.dump(r,open('/tmp/artenum.json','w'),ensure_ascii=False)
    print(len(r['out']),pg.errs[:3])
asyncio.run(m())
