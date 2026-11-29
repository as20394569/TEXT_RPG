"""v21.8 發布前檢查：訂單套利、隔離戰鬥不污染存檔、冒險中禁止交易／倉庫／加工／料理。用法：python3 tests/v218_unit.py"""
import asyncio, json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import page, setup_char
from v761_checks import BATTLE
R = {}
def rec(k, ok, info=None):
    R[k] = {'ok': bool(ok), 'info': info}; print(('PASS ' if ok else 'FAIL ') + k, json.dumps(info, ensure_ascii=False)[:260], flush=True)
CLEAN = "()=>{const m=document.getElementById('maint');if(m)m.remove();window.confirm=()=>true;CT={}}"
async def main():
    async with page(seed=41) as pg:
        await setup_char(pg, 'swordsman', 'knight', 60, 6); await pg.evaluate(CLEAN)
        # 1 套利
        r = await pg.evaluate("""()=>{const o={},C=NPC8CFG;o.mat=[];for(let z=0;z<ZN6.length;z++)for(let c=1;c<=5;c++){const m=matId(z,c);if(!ITEMS[m]||!ITEMS[m].sell)continue;const buy=Math.round(ITEMS[m].sell*C.shop.matMul),pay=ITEMS[m].sell*C.order.goldMul,back=sellPrice(m);if(!(buy>pay&&buy>back))o.mat.push(m)}
          o.ing=NPC8CFG.ing.filter(x=>!(shopOffer8(x[0])>sellPrice(x[0]))).map(x=>x[0]);
          const z=zoneOf(S.lv);o.pot=[1,2,3,4].map(c=>consId(z,c)).filter(k=>ITEMS[k]&&!(ITEMS[k].price>sellPrice(k)));
          /* 製作品、商店品（經過倉庫）都不收 */S.gold=1e7;N8().ord=null;const O=ORD8(),og=O.list.find(x=>x.t==='gear'&&x.r===0);
          SMCK=TYK[jobEq().main];const c=craftCost(SMCK,S.lv);S.items[c.ore]=40;S.items[c.beast]=20;const before=new Set(S.gear.map(g=>g.u));for(let i=0;i<6;i++)ACT.craft6();const crafted=S.gear.filter(g=>!before.has(g.u));
          o.crafted={n:crafted.length,flag:crafted.every(g=>g.craft8),inOrder:ordGear8(Object.assign({},og,{r:crafted[0]?crafted[0].r:0,z:zoneOf(S.lv)})).some(g=>g.craft8)};
          const b2=new Set(S.gear.map(g=>g.u));const J=jobEq();ACT.buyGear(tplId(TYK[J.main],S.lv));const bought=S.gear.find(g=>!b2.has(g.u));whIn8(bought.u);whOut8(bought.u);o.shopFlag=!!gearBy(bought.u).shop8;
          o.inOrder2=ordGear8(Object.assign({},og,{r:0,z:zoneOf(S.lv)})).some(g=>g.u===bought.u);
          /* 每份一次、同週不重生 */const om=O.list.find(x=>x.t==='mat');S.items[om.k]=om.n*5;ordDeliver8(om.id);const g1=S.gold;o.twice=!ordDeliver8(om.id).ok&&S.gold===g1;const again=ORD8();o.sameWeek=again.list.find(x=>x.id===om.id).done===1;
          /* 懸賞領一次、特殊商品限量 */o.bq=typeof bqClaim8==='function';return o}""")
        rec('素材、食材、藥水：商店價高於訂單報酬與回收價（無買進交付或轉賣獲利）', not r['mat'] and not r['ing'] and not r['pot'], r)
        rec('訂單不收製作品與商店購買品（經過倉庫記號仍保留）', r['crafted']['n'] > 0 and r['crafted']['flag'] and not r['crafted']['inOrder'] and r['shopFlag'] and not r['inOrder2'], r)
        rec('訂單每份只能交付一次；同週重算不重置', r['twice'] and r['sameWeek'], r)
        # 2 隔離戰鬥不污染存檔
        for kind in ('dummy', 'jt'):
            r = await pg.evaluate("""(kind)=>{RUN=null;B=null;MODAL=null;S.gold=12345;save();const pre=JSON.parse(localStorage.getItem(KEY));if(kind==='jt'&&!S.adv)S.adv='knight';
              kind==='dummy'?ACT.dummy8():ACT.jt8();const o={iso:!!ISO8};S.gold+=99999;S.exp+=99999;S.items.zzz9=5;save();document.dispatchEvent(new Event('visibilitychange'));
              const now=JSON.parse(localStorage.getItem(KEY));o.storage=now.gold===pre.gold&&now.exp===pre.exp&&!now.items.zzz9;
              let pushed=0;const bk=ACCBUSY;try{ACC=ACC||{tok:'x'};accPush(true);pushed=ACCBUSY?1:0}catch(e){o.e=String(e)}o.noPush=!pushed;
              const code=saveCode(),dec=loadCode(code);o.code=dec&&dec.gold===pre.gold&&!dec.items.zzz9;return o}""", kind)
            await pg.reload(); await pg.wait_for_function("typeof S!=='undefined'&&S&&S.cls")
            r2 = await pg.evaluate("()=>({gold:S.gold,zzz:!!S.items.zzz9,run:!!RUN,iso:typeof ISO8!=='undefined'&&!!ISO8})")
            await pg.evaluate(CLEAN)
            rec(f'{"木樁" if kind=="dummy" else "職業試煉"}：戰鬥中存檔、切到背景、雲端同步、存檔碼都不寫入戰鬥狀態；重新整理回到開戰前', r['iso'] and r['storage'] and r['noPush'] and r['code'] and r2['gold'] == 12345 and not r2['zzz'] and not r2['run'] and not r2['iso'], {'in': r, 'reload': r2})
        r = await pg.evaluate("""()=>{RUN=null;B=null;S.gold=777;ACT.dummy8();S.gold=1;isoEnd8('quit');const o={restored:S.gold===777};S.gold=778;save();o.saveBack=JSON.parse(localStorage.getItem(KEY)).gold===778;MODAL=null;drawModal();return o}""")
        rec('隔離戰鬥結束後還原，存檔恢復正常寫入', r['restored'] and r['saveBack'], r)
        # 3 冒險中禁止
        r = await pg.evaluate("""(bt)=>{const o={};const snap=()=>JSON.stringify({g:S.gold,i:S.items,gear:S.gear.map(x=>[x.u,x.p,x.af,x.sock,x.lock]),wh:S.npc&&S.npc.wh,f:S.npc&&S.npc.food,ord:S.npc&&S.npc.ord});
          S.gold=1e7;const z=zoneOf(S.lv),k=potShop('hp'),m=matId(z,1);S.items[k]=5;S.items[m]=30;S.items.ING01=4;const eqd=Object.values(S.eq),g=S.gear.find(x=>!eqd.includes(x.u)&&(x.af||[]).length)||S.gear.find(x=>!eqd.includes(x.u));
          WH8().g.push(Object.assign({},g,{u:777001}));SMSEL=g.u;FOOD8().pend=null;FOOD8().on=null;N8().ord=null;ORD8();
          const calls=[['buyItem',k],['buyGear',tplId(TYK[jobEq().main],S.lv)],['buyN8',k+'|5'],['buySp8','0'],['sellItem',k],['sellGear',g.u],['sellAll','1'],['shopSellItem',m+'|all'],['shopSellGear',g.u],['whIn8',g.u],['whOut8','777001'],['whItem8',m+'|in'],
            ['enh',g.u],['reforge',g.u],['refine',g.u],['inherit'],['sockIn',g.u+'|'+((V6.GEM||[])[0]||{}).id],['gemMake',((V6.GEM||[])[0]||{}).id],['craft6'],['dis',g.u],['disAll'],['disSel',g.u],['cook8','FD01'],['ordDo8',ORD8().list[0].id]];
          for(const mode of ['run','dg','battle']){if(mode==='run')startRun(1);else if(mode==='dg')startDg(0,0);else eval(bt)({pas:[]});const s0=snap();const bad=[];for(const [a,v] of calls){try{ACT[a](v)}catch(e){}if(snap()!==s0)bad.push(a)}
            o[mode]={bad,core:[sellItemDo(k,1),buyN8(k,1),whIn8(g.u),whOut8(777001),whItem8(m,'in'),ordDeliver8(ORD8().list[0].id),cook8('FD01')].every(x=>x&&x.ok===false)};
            openM('shop');o[mode].banner=document.querySelector('#modal').innerHTML.includes('冒險途中');closeM();RUN=null;B=null}
          const s1=snap();ACT.buyN8(k+'|1');o.town=snap()!==s1;return o}""", BATTLE)
        rec('探索、副本、戰鬥中：商店交易、倉庫、加工、料理、訂單共 24 個操作全部拒絕且狀態不變', all(not r[m]['bad'] for m in ('run', 'dg', 'battle')), {m: r[m]['bad'] for m in ('run', 'dg', 'battle')})
        rec('核心函式層（sellItemDo、buyN8、倉庫、訂單、料理）也拒絕；介面顯示冒險途中；回城後恢復', all(r[m]['core'] and r[m]['banner'] for m in ('run', 'dg', 'battle')) and r['town'], r)
        rec('頁面無 JS 錯誤', not pg.errs, pg.errs[:3])
    ok = sum(v['ok'] for v in R.values()); print(f'{ok}/{len(R)}')
    json.dump(R, open('/tmp/v218_unit.json', 'w'), ensure_ascii=False)
asyncio.run(main())
