"""NPC 本地功能整合測試（npc8.js＋v21.8 介面）。用法：python3 tests/npc_all_unit.py"""
import asyncio, json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import page, setup_char
R = {}
def rec(k, ok, info=None):
    R[k] = {'ok': bool(ok), 'info': info}; print(('PASS ' if ok else 'FAIL ') + k, json.dumps(info, ensure_ascii=False)[:260], flush=True)
async def prep(pg, cls, adv, lv, area=4):
    await pg.reload(); await pg.wait_for_function("typeof SK!=='undefined'&&typeof newGame==='function'")
    await setup_char(pg, cls, adv, lv, area); await pg.evaluate("()=>{const m=document.getElementById('maint');if(m)m.remove();window.confirm=()=>true;CT={}}")
async def main():
    async with page(seed=31) as pg:
        await prep(pg, 'cleric', 'bishop', 60)
        # 1 入口與返回
        r = await pg.evaluate("""()=>{const o={};for(const f of ['guild','smith','shop','inn','temple','altar']){ACT.fac(f);const h=document.querySelector('#modal').innerHTML;o[f]={k:MODAL&&MODAL.k,back:h.includes('data-a="npcHome"'),story:h.includes('人物故事'),art:h.includes('npc_')};ACT.npcHome();o[f].home=TAB==='town'&&!MODAL}
          ACT.fac('guild');ACT.npcGo('q:main');o.qmain=TAB==='quest'&&QTAB==='main'&&!MODAL;ACT.fac('guild');ACT.npcGo('q:board');o.qboard=QTAB==='board';ACT.fac('guild');ACT.npcGo('adv');o.adv=TAB==='adv';
          ACT.fac('guild');ACT.npcGo('rank');o.rank=MODAL.k==='rank'&&document.querySelector('#modal').innerHTML.includes('返回莉雅');ACT.npcRet();o.rankBack=MODAL.k==='guild';
          ACT.fac('altar');ACT.alTab('dex:g');o.dex=MODAL.k==='dex'&&DEXTAB==='g'&&document.querySelector('#modal').innerHTML.includes('返回占星師');ACT.npcRet();o.dexBack=MODAL.k==='altar';
          ACT.openM('dex');o.quickNoBack=!document.querySelector('#modal').innerHTML.includes('npcRet');closeM();
          ACT.fac('temple');ACT.npcGo('char:skill');o.skill=TAB==='char'&&CTAB==='skill';TAB='town';render();
          ACT.fac('guild');ACT.npcGo('bounty');o.guildBounty=document.querySelector('#modal').innerHTML.includes('懸賞板');closeM();
          o.quick=['dex','ach','rank'].every(v=>document.querySelector(`#main [data-a="openM"][data-v="${v}"]`));return o}""")
        rec('六位 NPC：原立繪、對話、人物故事、返回城鎮；返回後回到城鎮', all(r[f]['k'] == f and r[f]['back'] and r[f]['story'] and r[f]['art'] and r[f]['home'] for f in ['guild', 'smith', 'shop', 'inn', 'temple', 'altar']), {f: r[f] for f in ['guild', 'shop']})
        rec('莉雅導向主線、討伐委託、大型副本、懸賞；排行榜可返回莉雅', r['qmain'] and r['qboard'] and r['adv'] and r['rank'] and r['rankBack'] and r['guildBounty'], r)
        rec('占星師圖鑑可返回；城鎮快捷入口保留且不顯示返回；艾德溫導向技能配置', r['dex'] and r['dexBack'] and r['quickNoBack'] and r['skill'] and r['quick'], r)
        # 2 商店批量、素材、特殊商品、出售
        r = await pg.evaluate("""()=>{const o={};for(const a of ACH)S.ach[a.id]=1;/* 成就先全部標記：3.0 起購買會觸發成就金幣，這裡只驗購買扣款 */const k=potShop('hp'),p=ITEMS[k].price;S.gold=p*5;const n0=S.items[k]||0;ACT.buyN8(k+'|5');o.b5={got:(S.items[k]||0)-n0,gold:S.gold};
          const t=(v)=>{const g=S.gold,c=JSON.stringify(S.items);const r=buyN8(...v);return r.ok===false&&S.gold===g&&JSON.stringify(S.items)===c};S.gold=p*2;o.poor=t([k,5]);S.gold=99999;o.bad=[t([k,0]),t([k,100]),t([k,1.5]),t(['nope',1]),t([matId(zoneOf(S.lv),6),1])].every(Boolean);
          const m=matId(shopZones8()[shopZones8().length-1],1);o.matP=shopOffer8(m)===Math.round(ITEMS[m].sell*3);const ig='ING01';o.ingP=shopOffer8(ig)===ITEMS[ig].sell*3;
          S.gold=999999;N8().sp=null;SHTAB='mat';openM('shop');ACT.buySp8('1');ACT.buySp8('1');ACT.buySp8('1');const b=N8().sp.b[1];ACT.buySp8('1');o.sp={b,after:N8().sp.b[1]};
          S.items[m]=4;SHTAB='sell';drawModal();const h=document.querySelector('#modal').innerHTML;o.sellList=h.includes(ITEMS[m].n);const g=S.gold;ACT.shopSellItem(m+'|all');o.sellAll={left:S.items[m]||0,gain:S.gold-g,exp:sellPrice(m)*4};closeM();return o}""")
        rec('批量購買 ×5：扣 5 份金幣、得 5 個', r['b5']['got'] == 5 and r['b5']['gold'] == 0, r['b5'])
        rec('批量購買：金幣不足、0／100／小數、非商品、首領印記 拒絕且不變', r['poor'] and r['bad'], r)
        rec('素材商店：價格＝回收價×3（候選）；食材可買；特殊商品庫存每日有限', r['matP'] and r['ingP'] and r['sp']['b'] == 3 and r['sp']['after'] == 3, r['sp'])
        rec('出售分頁：列出素材、全部出售金額正確（沿用 sellItemDo）', r['sellList'] and r['sellAll']['left'] == 0 and r['sellAll']['gain'] == r['sellAll']['exp'], r['sellAll'])
        # 3 倉庫
        r = await pg.evaluate("""()=>{const o={};const eqd=Object.values(S.eq),g=S.gear.find(x=>!eqd.includes(x.u)),e=gearBy(eqd.find(Boolean));const L=S.gear.length;
          ACT.whIn8(g.u);o.in={bag:S.gear.length===L-1,wh:WH8().g.some(x=>x.u===g.u),dup:S.gear.some(x=>x.u===g.u)};o.eq=whIn8(e.u).ok===false;
          const keep=S.gear.splice(0);for(let i=0;i<100;i++)S.gear.push(Object.assign({},keep[0],{u:900000+i}));o.full=whOut8(g.u).ok===false&&WH8().g.some(x=>x.u===g.u);S.gear=keep;
          ACT.whOut8(g.u);o.out=gearBy(g.u)&&!WH8().g.some(x=>x.u===g.u);
          const cap=NPC8CFG.warehouse.gearCap;const W=WH8();const sv=W.g;W.g=Array.from({length:cap},(_,i)=>({u:800000+i}));o.cap=whIn8(g.u).ok===false;W.g=sv;
          const m=matId(zoneOf(S.lv),2);S.items[m]=7;ACT.whItem8(m+'|in');o.itIn=!S.items[m]&&WH8().i[m]===7;ACT.whItem8(m+'|out');o.itOut=S.items[m]===7&&!WH8().i[m];o.potNo=whItem8(potShop('hp'),'in').ok===false;
          ACT.whIn8(g.u);save();return o}""")
        await pg.reload(); await pg.wait_for_function("typeof S!=='undefined'&&S&&S.cls")
        r2 = await pg.evaluate("()=>({wh:(S.npc&&S.npc.wh&&S.npc.wh.g.length)||0})")
        rec('倉庫：存入／取出互斥、穿戴中拒絕、背包滿與倉庫滿拒絕、素材整批存取、藥水不可存、重讀保留', r['in']['bag'] and r['in']['wh'] and not r['in']['dup'] and r['eq'] and r['full'] and r['out'] and r['cap'] and r['itIn'] and r['itOut'] and r['potNo'] and r2['wh'] == 1, dict(r, reload=r2))
        await pg.evaluate("()=>{const m=document.getElementById('maint');if(m)m.remove();window.confirm=()=>true;CT={}}")
        # 4 自動補給擴充
        r = await pg.evaluate("""()=>{const o={};for(const k of potList('hp'))delete S.items[k];for(const k of potList('mp'))delete S.items[k];const ph=ITEMS[potShop('hp')].price,pm=ITEMS[potShop('mp')].price;
          S.sup7={mode:'均衡',tHp:2,tMp:1};S.gold=99999;const n=supRestock8(0);o.t={n,hp:potCount('hp'),mp:potCount('mp')};for(const k of potList('hp'))delete S.items[k];for(const k of potList('mp'))delete S.items[k];
          S.sup7={mode:'均衡',tHp:10,tMp:10,spend:ph*3};S.gold=99999;const g=S.gold;supRestock8(0);o.cap={spent:g-S.gold,max:ph*3};for(const k of potList('hp'))delete S.items[k];
          S.sup7={mode:'均衡',tHp:10,tMp:0};S.gold=ph*3+100;supRestock8(100+ph);o.keep={left:S.gold,keep:100+ph};
          SHTAB='supply';openM('shop');document.getElementById('supTH').value=4;document.getElementById('supTM').value=2;document.getElementById('supSP').value=500;ACT.supSet();o.ui=JSON.stringify([S.sup7.tHp,S.sup7.tMp,S.sup7.spend]);closeM();return o}""")
        rec('自動補給擴充：目標數量、單次預算、保留金幣都遵守；設定可儲存', r['t']['hp'] == 2 and r['t']['mp'] == 1 and r['cap']['spent'] <= r['cap']['max'] and r['keep']['left'] >= r['keep']['keep'] and r['ui'] == '[4,2,500]', r)
        # 5 懸賞
        r = await pg.evaluate("""()=>{const o={};N8().bq=null;BZ8=openAreas8()[0];const off=bqOffers8(BZ8);o.off=off.map(x=>x.t+':'+x.tg);
          ACT.bqAcc8('N');ACT.bqAcc8('N');o.dup=BQ8().act.length===1;ACT.bqAcc8('E');ACT.bqAcc8('B');ACT.bqAcc8('R');o.max=BQ8().act.length===3;
          const q=BQ8().act[0];startRun(BZ8);RUN.area=BZ8;for(let i=0;i<q.n;i++){startBattle(q.tg,'',0);B.hp=0;B.tot=null;spoil()}o.prog=q.p;   /* 3.0：spoil 每場只結算一次，每次擊殺開新戰鬥 */B=null;RUN=null;
          const g=S.gold;ACT.bqDone8(q.id);o.claim={gold:S.gold-g,exp:q.gold,left:BQ8().act.length};const g2=S.gold;const r2=bqClaim8(q.id);o.again=!r2.ok&&S.gold===g2;
          const q2=BQ8().act[0];const r3=bqClaim8(q2.id);o.notDone=!r3.ok;return o}""")
        rec('懸賞：4 種目標、同目標不可重複、最多 3 份', len(r['off']) == 4 and r['dup'] and r['max'], r)
        rec('懸賞：擊殺計數、領取一次、重複領取與未完成拒絕', r['prog'] >= 10 and r['claim']['gold'] == r['claim']['exp'] and r['claim']['left'] == 2 and r['again'] and r['notDone'], r)
        # 6 訂單
        r = await pg.evaluate("""()=>{const o={};N8().ord=null;const O=ORD8(),a=JSON.stringify(O.list);o.stable=JSON.stringify(ORD8().list)===a;o.n=O.list.length;
          const om=O.list.find(x=>x.t==='mat');S.items[om.k]=om.n;const g=S.gold;ACT.ordDo8(om.id);o.mat={gain:S.gold-g,left:S.items[om.k]||0,done:om.done};const g2=S.gold;o.again=!ordDeliver8(om.id).ok&&S.gold===g2;
          const og=O.list.find(x=>x.t==='gear'&&x.r===0);const mk=(sh,lk)=>{const g=genGear(S.gear[0].k,og.z*10+5,0);bagAdd(g);if(sh)g.shop8=1;if(lk)g.lock=true;return g};const s1=mk(1),s2=mk(0,1);o.excl=!ordGear8(og).some(x=>x.u===s1.u||x.u===s2.u);
          for(const g of ordGear8(og))g.lock=true;o.short=!ordDeliver8(og.id).ok;mk();mk();CT={};ACT.ordDo8(og.id);ACT.ordDo8(og.id);o.gear=og.done===1;
          N8().ord.wk='2000-01-03';const nw=ORD8();o.newWeek=nw.wk===week8()&&nw.list.every(x=>!x.done);return o}""")
        rec('訂單：每週固定 3 份、重算一致；素材交付得 回收價×1.5、只能交付一次', r['stable'] and r['n'] == 3 and r['mat']['left'] == 0 and r['mat']['done'] == 1 and r['mat']['gain'] > 0 and r['again'], r)
        rec('訂單：不收商店購買品與鎖定裝備；不足拒絕；換週重新產生', r['excl'] and r['short'] and r['gear'] and r['newWeek'], r)
        # 7 料理
        r = await pg.evaluate("""()=>{const o={};const F=FOOD8();F.pend=null;F.on=null;S.items.ING01=1;S.gold=99999;o.noIng=!cook8('FD01').ok;S.items.ING01=4;startRun(0);o.busy=!cook8('FD01').ok;RUN=null;
          const g=S.gold;ACT.cook8('FD01');o.cooked={pend:F.pend,ing:S.items.ING01,cost:g-S.gold,exp:S.lv*4};o.one=!cook8('FD01').ok;
          const hp0=stats().HP;startRun(0);o.active={on:F.on,pend:F.pend,hp:stats().HP,hp0,again:stats().HP};S.hp=stats().HP;finish(false);closeM();o.end={on:F.on,hp:S.hp,max:stats().HP};
          S.items.ING05=2;ACT.cook8('FD05');startRun(0);o.exp=stats().EXP||0;finish(false);closeM();o.tower=foodActive8();return o}""")
        rec('料理：缺食材、冒險中、已有料理時拒絕；扣 2 食材＋Lv×4G', r['noIng'] and r['busy'] and r['one'] and r['cooked']['pend'] == 'FD01' and r['cooked']['ing'] == 2 and r['cooked']['cost'] == r['cooked']['exp'], r)
        rec('料理：出發才生效、+5% 不重複疊加；回城清除且 HP 不超過上限；經驗料理加到 EXP', r['active']['on'] == 'FD01' and r['active']['hp'] == round(r['active']['hp0'] * 1.05) and r['active']['again'] == r['active']['hp'] and r['end']['on'] is None and r['end']['hp'] <= r['end']['max'] and r['exp'] >= 5, r)
        # 8 食材掉落、情報
        r = await pg.evaluate("""()=>{const o={};const _r=Math.random;startRun(0);startBattle(AREAS[0].mobs[0],'',0);const n0=NPC8CFG.ing.reduce((a,x)=>a+(S.items[x[0]]||0),0);Math.random=()=>0.01;B.tot=null;spoil();Math.random=_r;o.drop=NPC8CFG.ing.reduce((a,x)=>a+(S.items[x[0]]||0),0)-n0;B=null;RUN=null;
          INTAB='intel';openM('inn');const h=document.querySelector('#modal').innerHTML;const op=openAreas8(),lock=AREAS.map((_,i)=>i).filter(i=>!op.includes(i));o.intel=op.every(i=>h.includes(AREAS[i].n))&&lock.every(i=>!h.includes(AREAS[i].n+'　'));closeM();
          ALTAB='src';openM('altar');const h2=document.querySelector('#modal').innerHTML;o.src=h2.includes('基礎晶石')&&h2.includes('晶石（3.0.3）')&&h2.includes('合成高 1 級');   /* 舊的首領專屬寶石 BGEM 已在 v23.1 移除；3.0.3 改列晶石來源 */
          ALTAB='rare';const a1=NPCBODY.altar.rare(),a2=NPCBODY.altar.rare();o.rare=a1===a2&&a1.includes('今日稀有怪預報');openM('altar');ALTAB='event';drawModal();o.event=document.querySelector('#modal').innerHTML.includes('◆');closeM();return o}""")
        rec('食材：戰鬥掉落（候選機率）；旅人情報只列已開放地區；掉落來源用真實資料；稀有怪預報同日一致；事件情報', r['drop'] == 1 and r['intel'] and r['src'] and r['rare'] and r['event'], r)
        # 9 木樁、職業試煉
        r = await pg.evaluate("""async()=>{const o={};const snap=()=>JSON.stringify({g:S.gold,e:S.exp,lv:S.lv,i:S.items,hp:S.hp,mp:S.mp,q:S.q6,st:S.st});RUN=null;B=null;const s0=snap();
          ACT.dummy8();o.started=!!(B&&RUN&&RUN.iso==='dummy');for(let i=0;i<NPC8CFG.dummy.acts;i++){try{pAct('skill',baseSk7().id)}catch(e){}if(B)B.busy=false}await new Promise(r=>setTimeout(r,400));
          o.ended=!B&&!RUN&&!ISO8;o.rep=DUMMYREP8;o.same=snap()===s0;
          N8().jt=null;ACT.jt8();o.jt=!!(B&&RUN&&RUN.iso==='jt');const e0=S.exp;B.hp=0;(B.adds||[]).forEach(f=>f.hp=0);win();o.jtDone=!!(S.npc.jt&&S.npc.jt[S.adv])&&!B&&!RUN;o.jtSame=snap()===s0;checkAch();o.ach=!!S.ach['jt_'+S.adv];return o}""")
        rec('戰鬥木樁：打完設定次數自動結束、產出報告，角色資源與進度完全不變', r['started'] and r['ended'] and r['rep'] and r['rep']['acts'] >= 1 and r['same'], r)
        rec('職業試煉：勝利記錄首次通過與稱號，不給經驗或掉落', r['jt'] and r['jtDone'] and r['jtSame'] and r['ach'], r)
        # 10 圖鑑、預覽、存檔
        r = await pg.evaluate("""()=>{const o={};DEXTAB='m';DEXAR8='0';openM('dex');const h=document.querySelector('#modal').innerHTML;o.dexArea=h.includes('擊敗紀錄')&&h.includes('data-a="dexAr8"');DEXTAB='g';DEXSL8='head';drawModal();o.dexSlot=document.querySelector('#modal').innerHTML.includes('data-a="dexSl8"');DEXAR8='all';DEXSL8='all';closeM();
          const g=S.gear.find(x=>(x.af||[]).length);if(g){SMSEL=g.u;SMTAB='reforge';openM('smith');const af=JSON.stringify(g.af),r0=Math.random;let calls=0;Math.random=function(){calls++;return r0()};const pv=smPrev6(g,'reforge',0);Math.random=r0;drawModal();drawModal();o.noReroll=JSON.stringify(g.af)===af&&calls===0&&pv.includes('可能出現')&&document.querySelector('#modal').innerHTML.includes('可能出現');closeM()}
          SMTAB='dis';openM('smith');o.disPrev=document.querySelector('#modal').innerHTML.includes('分解得到');SMTAB='craft';drawModal();o.craftOdds=document.querySelector('#modal').innerHTML.includes('品質機率');closeM();return o}""")
        rec('圖鑑：地區與部位篩選、擊敗紀錄；重鑄預覽不呼叫亂數（無免費重抽）；分解與製作預覽', r['dexArea'] and r['dexSlot'] and r.get('noReroll', True) and r['disPrev'] and r['craftOdds'], r)
        r = await pg.evaluate("()=>{delete S.npc;save();return 1}")
        await pg.reload(); await pg.wait_for_function("typeof S!=='undefined'&&S&&S.cls")
        r = await pg.evaluate("()=>{const m=document.getElementById('maint');if(m)m.remove();const o={hadNpc:!!S.npc};for(const f of ['guild','smith','shop','inn','temple','altar'])openM(f);closeM();o.ok=true;o.npc=typeof N8()==='object';return o}")
        rec('舊存檔（無 S.npc）相容：載入與開啟六位 NPC 無錯誤，S.npc 按需建立', r['ok'] and r['npc'], r)
        rec('頁面無 JS 錯誤', not pg.errs, pg.errs[:3])
    ok = sum(v['ok'] for v in R.values()); print(f'{ok}/{len(R)}')
    json.dump(R, open('/tmp/npc_all_unit.json', 'w'), ensure_ascii=False)
asyncio.run(main())
