"""NPC 第一階段功能測試：物品出售、旅店休息、強化繼承、屬性／天賦重置、存檔相容、NPC 保留。用法：python3 tests/npc1_unit.py"""
import asyncio, json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import page, setup_char
from v761_checks import BATTLE
R = {}
def rec(k, ok, info=None):
    R[k] = {'ok': bool(ok), 'info': info}; print(('PASS ' if ok else 'FAIL ') + k, json.dumps(info, ensure_ascii=False)[:280], flush=True)
async def prep(pg, cls, adv, lv):
    await pg.reload(); await pg.wait_for_function("typeof SK!=='undefined'&&typeof newGame==='function'")
    await setup_char(pg, cls, adv, lv, 3); await pg.evaluate("()=>{const m=document.getElementById('maint');if(m)m.remove();window.confirm=()=>true}")
async def main():
    async with page(seed=21) as pg:
        await prep(pg, 'swordsman', 'knight', 60)
        # ---- 1 物品出售 ----
        r = await pg.evaluate("""()=>{const o={};const k=potShop('hp');S.items[k]=3;S.gold=0;const p=sellPrice(k);
          ACT.sellItem(k);o.one={cnt:S.items[k],gold:S.gold,p};
          const t=(kk,n)=>{const g=S.gold,c=JSON.stringify(S.items);const r=sellItemDo(kk,n);return {ok:r.ok,why:r.why,same:S.gold===g&&JSON.stringify(S.items)===c}};
          o.over=t(k,5);o.zero=t(k,0);o.neg=t(k,-1);o.frac=t(k,1.5);o.str=t(k,'1');o.nan=t(k,NaN);o.unk=t('nope',1);o.proto=t('__proto__',1);o.old=(S.items.pot=2,t('pot',1));delete S.items.pot;
          S.items.zz=0;ITEMS.zz={n:'z',price:10};o.have0=t('zz',1);ITEMS.zbad={n:'b'};S.items.zbad=2;o.badPrice=t('zbad',1);
          S.items[k]=2;const g1=S.gold;o.two=sellItemDo(k,2);o.twoState={cnt:S.items[k],gain:S.gold-g1};o.again=t(k,1);
          /* 連點：同一筆在第一次完成後再按一次 */S.items[k]=1;const g2=S.gold;ACT.sellItem(k);ACT.sellItem(k);o.dbl={cnt:S.items[k]||0,gain:S.gold-g2,p};return o}""")
        rec('出售：合法出售 1 個，扣物品、加金幣', r['one']['cnt'] == 2 and r['one']['gold'] == r['one']['p'], r['one'])
        rec('出售：數量不足、0、負數、小數、字串、NaN 一律拒絕且狀態不變', all(not r[x]['ok'] and r[x]['same'] for x in ('over', 'zero', 'neg', 'frac', 'str', 'nan')), {x: r[x] for x in ('over', 'zero', 'neg', 'frac', 'str', 'nan')})
        rec('出售：未知 ID、__proto__、舊版藥水 ID、持有 0、無合法價格 拒絕', all(not r[x]['ok'] and r[x]['same'] for x in ('unk', 'proto', 'old', 'have0', 'badPrice')), {x: r[x] for x in ('unk', 'proto', 'old', 'have0', 'badPrice')})
        rec('出售：一次賣 2 個，物品歸零時移除欄位；再賣拒絕', r['two']['ok'] and r['twoState']['cnt'] is None and r['twoState']['gain'] == r['one']['p'] * 2 and not r['again']['ok'], r['twoState'])
        rec('出售：連點兩次只成交一次', r['dbl']['cnt'] == 0 and r['dbl']['gain'] == r['dbl']['p'], r['dbl'])
        # ---- 2 旅店休息 ----
        r = await pg.evaluate("""(bt)=>{const o={};const s=stats();const t=(setup)=>{S.gold=9999;S.hp=1;S.mp=0;setup();const g=S.gold;ACT.rest();const ok=S.hp===stats().HP&&S.mp===stats().MP&&g-S.gold===S.lv*4;RUN=null;B=null;return ok};
          o.town=t(()=>{RUN=null;B=null});o.run=t(()=>{startRun(1)});o.dg=t(()=>{startDg(0,0)});o.battle=t(()=>{eval(bt)({pas:[]})});
          startRun(1);openM('inn');o.ui=document.querySelector('#modal').innerHTML.includes('冒險途中不能休息')&&!document.querySelector('#modal [data-a="rest"]');RUN=null;MODAL=null;openM('inn');o.uiTown=!!document.querySelector('#modal [data-a="rest"]');MODAL=null;drawModal();
          S.gold=5;S.hp=1;const h=S.hp;ACT.rest();o.noGold=S.hp===h&&S.gold===5;return o}""", BATTLE)
        rec('休息：城鎮可休息（Lv×4G、HP／MP 全滿）', r['town'], r)
        rec('休息：探索中、副本中、戰鬥中於函式層拒絕（不扣錢、不回復）', not r['run'] and not r['dg'] and not r['battle'], r)
        rec('休息：介面在冒險途中停用按鈕；城鎮正常；金幣不足不執行', r['ui'] and r['uiTown'] and r['noGold'], r)
        # ---- 3 強化繼承 ----
        r = await pg.evaluate("""()=>{const o={};const eqd=()=>Object.values(S.eq);const mk=(lv,r)=>{const t=S.gear.find(x=>!eqd().includes(x.u));const g=genGear(t.k,lv,r||2);bagAdd(g);return g};
          const base=S.gear.find(x=>!eqd().includes(x.u));const K=base.k;const mkK=(lv,r)=>{const g=genGear(K,lv,r||2);bagAdd(g);return g};
          const src=mkK(40,3),tgt=mkK(50,1);src.p=7;src.sock=['gem_r',null];tgt.p=0;const snap=x=>JSON.stringify({af:x.af,sock:x.sock,r:x.r,lv:x.lv,k:x.k,id:x.id});const sS=snap(src),sT=snap(tgt);
          const run=(t,s)=>{SMSEL=t&&t.u;SMSRC=s&&s.u;const g=S.gold,tp=t&&t.p,sp=s&&s.p;ACT.inherit();return {gold:g-S.gold,tp:t&&t.p,sp:s&&s.p,changed:!(S.gold===g&&(!t||t.p===tp)&&(!s||s.p===sp))}};
          S.gold=999999;const lv=S.lv;S.lv=29;o.lv29=inhCheck6(tgt,src);o.lv29run=run(tgt,src);S.lv=lv;
          o.chk=inhCheck6(tgt,src);openM('smith');ACT.smTab('inherit');SMSEL=tgt.u;SMSRC=src.u;drawModal();const h=document.querySelector('#modal').innerHTML;o.ui=h.includes('結果')&&h.includes(o.chk.cost+' G');MODAL=null;drawModal();
          window.confirm=()=>false;o.cancel=run(tgt,src);window.confirm=()=>true;
          S.gold=o.chk.cost-1;o.poor=run(tgt,src);S.gold=999999;
          o.ok=run(tgt,src);o.after={tp:tgt.p,sp:src.p,srcKept:!!gearBy(src.u),sameS:snap(src)===sS,sameT:snap(tgt)===sT,cost:o.chk.cost,exp:7*50*10};
          const s2=mkK(40,2);s2.p=5;o.tgtNot0=inhCheck6(tgt,s2);const t2=mkK(30,1);o.lowLv=inhCheck6(t2,s2);const t3=mkK(60,1);t3.lock=true;o.locked=inhCheck6(t3,s2);t3.lock=false;s2.lock=true;o.srcLocked=inhCheck6(t3,s2);s2.lock=false;
          const ew=gearBy(S.eq.main)||gearBy(eqd().find(Boolean));o.equipped=ew?inhCheck6(t3,ew).ok===false:true;
          const other=S.gear.find(x=>x.k!==K&&!eqd().includes(x.u));if(other){other.p=4;o.diffType=inhCheck6(t3,other)}
          o.self=inhCheck6(s2,s2);o.noSrcP=(s2.p=0,inhCheck6(t3,s2));return o}""")
        rec('繼承：Lv29 不可用（函式層拒絕、不扣款）', not r['lv29']['ok'] and not r['lv29run']['changed'], r['lv29'])
        rec('繼承：完整轉移不減 1、來源保留歸零、費用＝來源強化×目標Lv×10', r['ok']['changed'] and r['after']['tp'] == 7 and r['after']['sp'] == 0 and r['after']['srcKept'] and r['after']['cost'] == r['after']['exp'] and r['ok']['gold'] == r['after']['exp'], r['after'])
        rec('繼承：詞條、寶石、品質、等級不轉移（兩件除強化外不變）', r['after']['sameS'] and r['after']['sameT'], r['after'])
        rec('繼承：介面顯示結果與費用；取消確認、金幣不足時不扣款不改裝備', r['ui'] and not r['cancel']['changed'] and not r['poor']['changed'], {'cancel': r['cancel'], 'poor': r['poor']})
        rec('繼承：目標非 +0、目標等級較低、鎖定（目標／來源）、穿戴中、不同類型、同一件、來源無強化 皆拒絕', not r['tgtNot0']['ok'] and not r['lowLv']['ok'] and not r['locked']['ok'] and not r['srcLocked']['ok'] and r['equipped'] and (('diffType' not in r) or not r['diffType']['ok']) and not r['self']['ok'] and not r['noSrcP']['ok'],
            {k: (r[k] or {}).get('why') if isinstance(r.get(k), dict) else r.get(k) for k in ('tgtNot0', 'lowLv', 'locked', 'srcLocked', 'equipped', 'diffType', 'self', 'noSrcP')})
        # ---- 4 重置 ----
        r = await pg.evaluate("""()=>{const o={};const b=baseAttr();const spend=()=>{S.pts=Math.max(S.pts,5);S.attr.STR+=3;S.pts-=3};
          S.respec=0;S.talR=0;S.gold=99999;const lv=S.lv;
          S.lv=9;spend();const p9=S.pts;CT={};ACT.respec();ACT.respec();o.lv9=S.pts===p9;S.lv=lv;
          o.cost0=respecCost();const g0=S.gold,fp=freePts();CT={};ACT.respec();ACT.respec();o.free={gold:g0-S.gold,back:S.pts>=fp,base:JSON.stringify(S.attr)===JSON.stringify(baseAttr()),flag:S.respec};
          o.cost1=respecCost();spend();if(typeof TPTAB!=='undefined')TPTAB='reset';openM('temple');const h=document.querySelector('#modal').innerHTML;o.templeUi=h.includes('屬性重置')&&h.includes('天賦重置')&&h.includes(o.cost1+' G');
          const g1=S.gold;CT={};ACT.templeReset('attr');ACT.templeReset('attr');o.paid={gold:g1-S.gold,base:JSON.stringify(S.attr)===JSON.stringify(baseAttr())};MODAL=null;drawModal();
          spend();startRun(1);const g2=S.gold,p2=S.pts;CT={};ACT.respec();ACT.respec();o.inRun=S.gold===g2&&S.pts===p2;RUN=null;
          /* 天賦 */const T=TALS().find(t=>talCan6?talCan6(t):true)||TALS()[0];S.tal={};S.tal[T.id]=1;const skl=JSON.stringify(S.skl);o.tcost0=talResetCost6();const g3=S.gold;CT={};ACT.talReset();ACT.talReset();o.tfree={gold:g3-S.gold,empty:!talUsed6(),skl:JSON.stringify(S.skl)===skl,flag:S.talR};
          S.tal[T.id]=1;o.tcost1=talResetCost6();const g4=S.gold;CT={};ACT.templeReset('tal');ACT.templeReset('tal');o.tpaid={gold:g4-S.gold,empty:!talUsed6()};
          S.tal[T.id]=1;startRun(1);CT={};ACT.talReset();ACT.talReset();o.tInRun=talUsed6()>0;RUN=null;S.lv=9;CT={};ACT.talReset();ACT.talReset();o.tLv9=talUsed6()>0;S.lv=lv;o.lv=lv;return o}""")
        lv = r['lv']
        rec('屬性重置：Lv9 拒絕；首次免費、退回點數、保留初始屬性', r['lv9'] and r['cost0'] == 0 and r['free']['gold'] == 0 and r['free']['back'] and r['free']['base'] and r['free']['flag'] == 1, r)
        rec('屬性重置：之後 Lv×20G；艾德溫入口共用同一函式與免費次數', r['cost1'] == lv * 20 and r['paid']['gold'] == lv * 20 and r['paid']['base'] and r['templeUi'], r)
        rec('屬性重置：探索中拒絕', r['inRun'], r)
        rec('天賦重置：首次免費、熟練度不變；之後 Lv×20G（艾德溫入口）', r['tcost0'] == 0 and r['tfree']['gold'] == 0 and r['tfree']['empty'] and r['tfree']['skl'] and r['tcost1'] == lv * 20 and r['tpaid']['gold'] == lv * 20 and r['tpaid']['empty'], r)
        rec('天賦重置：探索中、Lv9 拒絕', r['tInRun'] and r['tLv9'], r)
        # ---- 5 NPC 保留、存檔相容 ----
        r = await pg.evaluate("""()=>{RUN=null;B=null;MODAL=null;TAB='town';render();const h=document.querySelector('#main').innerHTML;const fac=[...document.querySelectorAll('[data-a="fac"]')].map(b=>b.dataset.v);
          return {fac,nst:NST.map(q=>q.id),art:['npc_ria','npc_bald','npc_miko','npc_martha','npc_edwin','npc_oracle'].every(a=>Object.values(NPC).includes(a)),grid:!!document.querySelector('.grid2 .fac')}}""")
        rec('六位 NPC、設施 ID、2×3 城鎮、16 段劇情不變', r['fac'] == ['guild', 'smith', 'shop', 'inn', 'altar', 'temple'] and len(r['nst']) == 16 and r['art'] and r['grid'], r)
        k0 = await pg.evaluate("()=>{S.gold=4321;delete S.sup7;save();return Object.keys(JSON.parse(localStorage.getItem(KEY))).sort()}")
        await pg.reload(); await pg.wait_for_function("typeof S!=='undefined'&&S&&S.cls")
        r = await pg.evaluate("()=>({keys:Object.keys(S).sort(),lv:S.lv,respec:S.respec,talR:S.talR,gear:S.gear.length})")
        rec('存檔相容：重新載入後欄位不變、無新增必要欄位', all(k in r['keys'] for k in k0), {'new': [k for k in r['keys'] if k not in k0], 'missing': [k for k in k0 if k not in r['keys']]})
        rec('頁面無 JS 錯誤', not pg.errs, pg.errs[:3])
    ok = sum(v['ok'] for v in R.values()); print(f'{ok}/{len(R)}')
    json.dump(R, open('/tmp/npc1_unit.json', 'w'), ensure_ascii=False)
asyncio.run(main())
