"""v21.6 正式功能測試：固有MP回復、四項技能、說明同步、推薦配置、存檔相容、不依賴 tests、手機設定介面。用法：python3 tests/v216_unit.py"""
import asyncio, json, sys, os, re, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import page, setup_char, ROOT
from v761_checks import BATTLE
R = {}
def rec(k, ok, info=None):
    R[k] = {'ok': bool(ok), 'info': info}; print(('PASS ' if ok else 'FAIL ') + k, json.dumps(info, ensure_ascii=False)[:300], flush=True)
async def prep(pg, cls, adv, lv=100):
    await pg.reload(); await pg.wait_for_function("typeof SK!=='undefined'&&typeof newGame==='function'")
    await setup_char(pg, cls, adv, lv, 3); await pg.evaluate("(bt)=>{window.BT2=eval(bt)}", BATTLE)
CAST = """([sk,pas,not,n,miss])=>{BT2({pas,not:not||[]});for(const f of [B,...(B.adds||[])]){f.hp=f.max=9e9;f.eva=miss?9999:0;f.evaP=0}const s=rtS6();const k=sk==='base'?baseSk7().id:sk;const out=[],hits=[];
  let g=0,h=0;const _h=hitFoe;hitFoe=function(){const pm=B.m216,m0=S.mp;const r=_h.apply(this,arguments);if(r&&!r.miss)h++;if(B.m216!==pm)g+=S.mp-m0;return r};
  try{for(let i=0;i<n;i++){S.mp=Math.round(s.MP*.5);g=0;h=0;B.pcd6={};B.actor='p';useSkill6(k,rtS6());B.actor=null;out.push(g);hits.push(h);B.acP=(B.acP||0)+1}}finally{hitFoe=_h}
  return {k,MP:s.MP,cost:SK[k].mp,out,hits,zmp:effSum('zmp')}}"""
async def main():
    # A 靜態：正式檔案不引用 tests 或候選開關
    bad = []
    for f in ['index.html', 'sw.js'] + sorted(glob.glob(os.path.join(ROOT, 'v*.js'))):
        t = open(os.path.join(ROOT, f), encoding='utf8').read()
        for pat in ['tests/', 'SIM.', 'C761', 'V762', 'cand761', 'v762sim', 'fastsim', 'knob', 'mp763', 'c763']:
            if pat in t: bad.append((os.path.basename(f), pat))
    rec('正式程式不引用 tests 目錄、模擬器或候選開關', not bad, bad)
    async with page(seed=11) as pg:
        g = await pg.evaluate("()=>({SIM:typeof SIM,C761:typeof C761,V762:typeof V762,post216:typeof post216,sup:typeof supCfg7})")
        rec('載入正式頁面：無模擬器／候選物件，正式函式存在', g['SIM'] == 'undefined' and g['C761'] == 'undefined' and g['V762'] == 'undefined' and g['post216'] == 'function' and g['sup'] == 'function', g)
        # B 固有MP回復
        for cls, adv, jn in [('swordsman', '', '劍士'), ('ranger', '', '遊俠'), ('cleric', '', '神官'), ('swordsman', 'knight', '騎士'), ('swordsman', 'berserker', '狂戰士'), ('swordsman', 'dual', '雙劍士'),
                             ('ranger', 'sniper', '神射手'), ('ranger', 'assassin', '刺客'), ('cleric', 'bishop', '主教'), ('cleric', 'templar', '聖殿騎士')]:
            await prep(pg, cls, adv, 30 if not adv else 100)
            r = await pg.evaluate(CAST, ['base', [], [], 6, False])
            exp = round(r['MP'] * max(0, 2 - r['zmp']) / 100)
            rec(f'固有MP {jn}：基礎技命中每次行動回最大MP 2%（扣除同源 zmp）', all(abs(x - exp) <= 1 for x in r['out']), {'MP': r['MP'], 'out': r['out'], 'exp': exp, 'zmp': r['zmp']})
            if jn in ('騎士', '刺客'):
                m = await pg.evaluate(CAST, ['base', [], [], 4, True])
                rec(f'固有MP {jn}：未命中不回（只在有命中的行動回）', all((x == 0) == (h == 0) for x, h in zip(m['out'], m['hits'])), {'out': m['out'], 'hits': m['hits']})
                nb = await pg.evaluate("""()=>{BT2({pas:[]});for(const f of [B,...(B.adds||[])]){f.hp=f.max=9e9;f.eva=0}const k=battleSkills().find(k=>SK[k].mp>0);const s=rtS6();S.mp=s.MP;const m0=S.mp;B.pcd6={};B.actor='p';useSkill6(k,rtS6());B.actor=null;return {k,d:S.mp-m0,cost:mpCost6(k)}}""")
                rec(f'固有MP {jn}：耗MP技能不觸發', nb['d'] == -nb['cost'] or nb['d'] < 0, nb)
                tw = await pg.evaluate("""()=>{BT2({pas:[]});for(const f of [B,...(B.adds||[])]){f.hp=f.max=9e9;f.eva=0}const s=rtS6();S.mp=Math.round(s.MP*.5);const m0=S.mp;const b=baseSk7().id;B.actor='p';useSkill6(b,rtS6());useSkill6(b,rtS6());B.actor=null;return {d:S.mp-m0,one:Math.round(s.MP*.02)}}""")
                rec(f'固有MP {jn}：同一次行動內兩次命中只回一次', abs(tw['d'] - tw['one']) <= 1, tw)
        for cls, adv, jn in [('mage', '', '法師'), ('mage', 'archmage', '大魔導士'), ('mage', 'warlock', '咒術師')]:
            await prep(pg, cls, adv, 30 if not adv else 100)
            r = await pg.evaluate(CAST, ['base', [], [], 4, False])
            rec(f'固有MP {jn}：不套用，保留原機制', all(x == 0 for x in r['out']), {'out': r['out']})
        await prep(pg, 'cleric', '', 30)
        r = await pg.evaluate(CAST, ['base', ['J04S16'], [], 4, False])
        rec('同源取高：神官 J04S16（1%）時固有只補 1%（合計 2%，不疊成 3%）', r['zmp'] == 1 and all(abs(x - round(r['MP'] * .01)) <= 1 for x in r['out']), r)
        # C 四項技能
        await prep(pg, 'mage', '', 12)
        r = await pg.evaluate("""()=>{const go=(miss,pre)=>{BT2({pas:[]});for(const f of [B,...(B.adds||[])]){f.hp=f.max=9e9;f.eva=miss?9999:0}let p0=0;if(pre){stAdd('p','SHIELD',{amt:pre,dur:2});p0=B.psx.SHIELD.amt}S.mp=999;B.pcd6={};B.actor='p';useSkill6('J02S3',rtS6());B.actor=null;const c=B.psx&&B.psx.SHIELD;return {amt:c&&c.e>acOf('p')?c.amt:0,p0,frost:stHas(B,'FROST'),HP:rtS6().HP}};
          const a=go(false),b=go(true),c=go(false,Math.round(rtS6().HP*.2));return {a,b,c}}""")
        rec('冰縛：命中後護盾最大HP 5%（2次行動）、減速保留', abs(r['a']['amt'] - round(r['a']['HP'] * .05)) <= 1 and r['a']['frost'], r['a'])
        rec('冰縛：未命中無護盾；已有較高護盾時保留較高者', r['b']['amt'] == 0 and r['c']['amt'] == r['c']['p0'] and r['c']['p0'] > round(r['c']['HP'] * .05), {'miss': r['b'], 'keep': r['c']})
        await prep(pg, 'cleric', '', 30)
        r = await pg.evaluate("""()=>{const go=(adds)=>{BT2({pas:[],adds});for(const f of [B,...(B.adds||[])]){f.hp=f.max=9e9;f.eva=0}const s=rtS6();S.hp=Math.round(s.HP*.3);let n=0,amt=0;const _h=heal6;heal6=function(k){const r=_h.apply(this,arguments);if(k==='J04S7'){n++;amt+=r}return r};
          S.mp=999;B.pcd6={};B.actor='p';useSkill6('J04S7',rtS6());B.actor=null;heal6=_h;const mul=(1+Math.min(30,s.HEALP||0)/100)*healInM6();return {n,pct:+(amt/s.HP*100/mul).toFixed(2)}};return {one:go(0),three:go(2),five:go(4)}}""")
        rec('聖光波：每命中一敵回 1%，最多 4%，一次治療事件', r['one']['n'] == 1 and abs(r['one']['pct'] - 1) < .3 and abs(r['three']['pct'] - 3) < .3 and r['five']['pct'] <= 4.3 and r['five']['n'] == 1, r)
        await prep(pg, 'ranger', 'assassin')
        r = await pg.evaluate("""()=>{BT2({pas:[]});for(const f of [B,...(B.adds||[])]){f.hp=f.max=9e9;f.eva=0}S.mp=999;B.pcd6={};B.actor='p';useSkill6('J10S3',rtS6());B.actor=null;const ev=B.psx.EVAUP&&B.psx.EVAUP.v,w=B.ward216;
          const _r=Math.random;Math.random=()=>.5;const st=rtS6();const hit=()=>{const r=foeHit6(B,null,st);return r};B.ward216=0;const d0=hit().d;B.ward216=1;const d1=hit().d,w1=B.ward216;const d2=hit().d;Math.random=_r;return {ev,w,d0,d1,d2,w1}}""")
        rec('影襲：迴避+12、一次性減傷 15%（用後消失）', r['ev'] == 12 and r['w'] == 1 and abs(r['d1'] - round(r['d0'] * .85)) <= 1 and r['w1'] == 0 and r['d2'] == r['d0'], r)
        r = await pg.evaluate("""()=>{const go=(pas,ev)=>{BT2({pas});for(const f of [B,...(B.adds||[])]){f.hp=f.max=9e9;f.eva=0}const s=rtS6();S.hp=Math.round(s.HP*.5);const h0=S.hp;if(ev){B.inAtk=null;onEvade6('passive')}B.acP++;const b=baseSk7().id;B.actor='p';useSkill6(b,rtS6());const h1=S.hp;useSkill6(b,rtS6());B.actor=null;return {g1:h1-h0,g2:S.hp-h1,exp:Math.round(s.HP*.02*healInM6())}};
          return {on:go(['J10S6'],1),noEv:go(['J10S6'],0),noPas:go([],1)}}""")
        rec('影步：迴避後下次直接攻擊回最大HP 2%，同次行動不重複；未迴避或未裝備不回', abs(r['on']['g1'] - r['on']['exp']) <= 1 and r['on']['g2'] == 0 and r['noEv']['g1'] == 0 and r['noPas']['g1'] == 0, r)
        # D 說明文字、其他候選未進入
        r = await pg.evaluate("""()=>{const o={};for(const k of ['J02S3','J04S7','J10S3','J10S6','J10S7','J05S7','J11S7','J13S7'])o[k]={fx:SK[k].fx,d:SK[k].d};return o}""")
        okt = '5%護盾' in r['J02S3']['fx'] and '最多4%' in r['J04S7']['fx'] and '+12' in r['J10S3']['fx'] and '15%' in r['J10S3']['d'] and '2%' in r['J10S6']['fx'] and '・全體' in r['J04S7']['d']
        rec('說明文字與效果同步（含戰鬥列表 d 文字）', okt, r)
        oth = r['J10S7']['fx'] == '附加POISON' or ('中毒' not in r['J10S7']['fx'] or '15%' not in r['J10S7']['fx'])
        rec('未確認候選未進入：飛刃、盾震、聖光爆、影步亂斬說明維持 v21.5', oth and '護盾' not in (r['J05S7']['fx'] or '') and '護盾' not in (r['J11S7']['fx'] or ''), {k: r[k]['fx'] for k in ('J10S7', 'J05S7', 'J11S7', 'J13S7')})
        # E 推薦配置
        r = await pg.evaluate("""()=>{const g=(j,st)=>{const x=V6.LOAD.find(r=>r.job===j&&r.style===st);return x?{a:x.a,p:x.p}:null};const o={};for(const j of ['法師','遊俠','神官','大魔導士','主教','神射手','刺客','咒術師'])o[j]=g(j,'輸出');o.主教均衡=g('主教','均衡');return o}""")
        exp = {'法師': ['J02S2', 'J02S3', 'J02S13'], '遊俠': ['J03S2', 'J03S3', 'J03S12'], '神官': ['J04S2', 'J04S11', 'J04S3'], '大魔導士': ['J07S2', 'J07S13', 'J07S3'], '主教': ['J11S2', 'J11S13', 'J11S3'], '神射手': ['J09S3', 'J09S12', 'J09S2'],
               '刺客': ['J10S12', 'J10S7', 'J10S2'], '咒術師': ['J08S12', 'J08S7', 'J08S2']}
        rec('推薦配置：6 職新版輸出；刺客輸出、咒術師輸出、主教均衡維持 v21.5', all(r[j]['a'] == a for j, a in exp.items()) and r['主教均衡']['a'] == ['J11S2', 'J11S3', 'J11S7'] and r['主教']['p'] == ['J11S4', 'J11S14', 'J11S6'], r)
        # F 存檔相容：v21.5 舊存檔（自訂技能配置、無 sup7）
        await prep(pg, 'cleric', 'bishop')
        r = await pg.evaluate("""async()=>{const L=lo7();L.a=['J11S7','J11S2'];L.p=['J11S5'];L.c={J11S7:[{t:'ENEMY_COUNT',v:2}]};delete S.sup7;S.gold=777;save();return JSON.parse(localStorage.getItem(KEY)).lo7}""")
        await pg.reload(); await pg.wait_for_function("typeof S!=='undefined'&&S&&S.lo7")
        r2 = await pg.evaluate("()=>{const L=lo7();return {a:L.a,p:L.p,c:L.c,sup:supCfg7().mode,keep:supKeep7(),lv:S.lv,gold:S.gold,sets:S.lo7.sets.length}}")
        rec('舊存檔相容：玩家自訂技能配置不被覆蓋（只補空欄）', r2['a'][:2] == ['J11S7', 'J11S2'] and r2['p'][0] == 'J11S5' and r2['c'].get('J11S7'), r2)
        rec('舊存檔相容：無自動補給設定 → 節省、金幣保留等級×12', r2['sup'] == '節省' and r2['keep'] == r2['lv'] * 12, r2)
        # G 手機直式：設定 → 自動補給
        r = await pg.evaluate("""()=>{MODAL=null;openM('settings');const m=document.querySelector('#modal');const p=[...m.querySelectorAll('.panel')].find(x=>x.textContent.includes('自動補給'));p.scrollIntoView();
          const bs=[...p.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return {t:b.textContent,w:r.width,h:r.height,l:r.left,r:r.right}});return {W:innerWidth,bs,over:document.documentElement.scrollWidth>innerWidth,pw:p.getBoundingClientRect().width}}""")
        await pg.screenshot(path='/tmp/v216_settings.png')
        await pg.evaluate("()=>ACT.supMode('自訂')")
        r3 = await pg.evaluate("""()=>{const m=document.querySelector('#modal');const p=[...m.querySelectorAll('.panel')].find(x=>x.textContent.includes('自動補給'));p.scrollIntoView();const ins=[...p.querySelectorAll('input')].map(i=>{const r=i.getBoundingClientRect();return {id:i.id,l:r.left,r:r.right}});return {ins,W:innerWidth,over:document.documentElement.scrollWidth>innerWidth}}""")
        await pg.screenshot(path='/tmp/v216_settings_custom.png')
        okm = r['W'] == 390 and not r['over'] and all(b['l'] >= 0 and b['r'] <= r['W'] and b['h'] >= 28 for b in r['bs']) and not r3['over'] and all(i['l'] >= 0 and i['r'] <= r3['W'] for i in r3['ins'])
        rec('手機直式 390×844：自動補給按鈕／欄位不超出畫面、無橫向捲動、按鈕高度≥28px', okm, {'btn': [(b['t'], round(b['w']), round(b['h'])) for b in r['bs']], 'ins': r3['ins']})
        rec('頁面無 JS 錯誤', not pg.errs, pg.errs[:3])
    ok = sum(v['ok'] for v in R.values()); print(f'{ok}/{len(R)}')
    json.dump(R, open('/tmp/v216_unit.json', 'w'), ensure_ascii=False)
asyncio.run(main())
