"""V7.6.3 自動補給功能測試（正式程式碼 v7_core.js）。用法：python3 tests/v763_supply_unit.py"""
import asyncio, json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import page, setup_char
from v761_checks import BATTLE
R = {}
def rec(k, ok, info):
    R[k] = {'ok': bool(ok), 'info': info}; print(('PASS ' if ok else 'FAIL ') + k, json.dumps(info, ensure_ascii=False)[:300], flush=True)
INIT = """(bt)=>{window.BT2=eval(bt);window.DEC=(o)=>{BT2({pas:o.pas||[],not:o.not||[]});S.sup7=o.sup;B.auto=AUTO=true;B.busy=false;B.rt.pg=100;B.rt.done=0;B.chg7=null;MODAL=null;
  S.items=S.items||{};addItem(potShop('hp'),5);addItem(potShop('mp'),5);const s=rtS6();S.hp=Math.round(s.HP*o.hp);S.mp=Math.round(s.MP*o.mp);B.icd=o.icd==null?-1:o.icd;B.acP=o.ac||0;B.pcd6={};
  let d=null;const _p=pAct;pAct=function(t,a){d={t,a,pot:t==='item'?(potHP7(a)?'hp':'mp'):null};return true};try{autoAct()}finally{pAct=_p}return d}}"""
async def main():
    async with page(seed=3) as pg:
        await setup_char(pg, 'swordsman', 'knight', 60, 3); await pg.evaluate(INIT, BATTLE)
        T = [('預設＝均衡（3.0.3）：HP50% 不喝', {'hp': .50, 'mp': .5}, None),
             ('預設＝均衡（3.0.3）：HP40% 喝生命藥', {'hp': .25, 'mp': .5}, 'hp'),
             ('節省：MP 0% 不喝魔力藥', {'sup': {'mode': '節省'}, 'hp': .9, 'mp': 0}, None),
             ('均衡：HP40% 喝生命藥', {'sup': {'mode': '均衡'}, 'hp': .40, 'mp': .5}, 'hp'),
             ('均衡：MP10% 喝魔力藥', {'sup': {'mode': '均衡'}, 'hp': .9, 'mp': .10}, 'mp'),
             ('均衡：MP20% 不喝', {'sup': {'mode': '均衡'}, 'hp': .9, 'mp': .20}, None),
             ('安全：MP20% 喝魔力藥', {'sup': {'mode': '安全'}, 'hp': .9, 'mp': .20}, 'mp'),
             ('安全：HP低＋MP低 先喝生命藥', {'sup': {'mode': '安全'}, 'hp': .3, 'mp': .1}, 'hp'),
             ('關閉：HP10% 不喝', {'sup': {'mode': '關閉'}, 'hp': .10, 'mp': 0}, None),
             ('自訂 HP60%／MP40%：HP55% 喝', {'sup': {'mode': '自訂', 'hp': .6, 'mp': .4, 'cd': 6}, 'hp': .55, 'mp': .9}, 'hp'),
             ('自訂：MP35% 喝魔力藥', {'sup': {'mode': '自訂', 'hp': .6, 'mp': .4, 'cd': 6}, 'hp': .9, 'mp': .35}, 'mp'),
             ('共用冷卻中：HP10% 不喝', {'sup': {'mode': '安全'}, 'hp': .10, 'mp': .5, 'icd': 5, 'ac': 2}, None)]
        for name, o, exp in T:
            d = await pg.evaluate("(o)=>DEC(o)", o)
            rec(name, (d or {}).get('pot') == exp, d)
        r = await pg.evaluate("""()=>{const o={};for(const m of ['節省','均衡','安全','關閉']){S.sup7={mode:m};o[m]=supCfg7()}S.sup7={mode:'自訂',hp:2,mp:-1,cd:3};o.clamp=supCfg7();S.sup7={mode:'亂寫'};o.bad=supCfg7();S.sup7=null;o.none=supCfg7();return o}""")
        ok = r['節省']['hp'] == .3 and r['節省']['mp'] == 0 and r['節省']['cd'] == 5 and r['均衡']['hp'] == .45 and r['均衡']['mp'] == .15 and r['均衡']['cd'] == 5 and r['安全']['mp'] == .25 and r['安全']['cd'] == 4 and r['關閉'].get('off') == 1
        rec('四種模式參數符合規格', ok, r)
        rec('自訂範圍限制（HP 10–90%、MP 0–90%、冷卻 3–6，3.0.3）與無效模式回到均衡', r['clamp']['hp'] == .9 and r['clamp']['mp'] == 0 and r['clamp']['cd'] == 3 and r['bad']['mode'] == '均衡' and r['none']['mode'] == '均衡', r)
        # 冷卻：生命藥依模式、魔力藥 10，共用 B.icd
        r = await pg.evaluate("""()=>{const out={};for(const m of ['節省','安全']){BT2({pas:[]});S.sup7={mode:m};addItem(potShop('hp'),3);addItem(potShop('mp'),3);S.hp=1;B.icd=-1;B.acP=0;useItem6(potShop('hp'),true);out[m+'_hp']=B.icd-B.acP;
          const blocked=useItem6(potShop('mp'),true)===false;out[m+'_shared']=blocked;B.icd=-1;S.mp=0;useItem6(potShop('mp'),true);out[m+'_mp']=B.icd-B.acP}return out}""")
        rec('冷卻：生命藥 節省5／安全4、魔力藥5（皆含本次行動+1，3.0.3 減半），共用冷卻擋下下一瓶', r['節省_hp'] == 6 and r['安全_hp'] == 5 and r['節省_mp'] == 6 and r['安全_mp'] == 6 and r['節省_shared'] and r['安全_shared'], r)
        # 必要防禦：rtAuto 原判定未改，觸發時不進入 autoAct
        r = await pg.evaluate("""()=>{BT2({pas:[]});S.sup7={mode:'安全'};B.auto=AUTO=true;B.busy=false;B.rt.pg=100;const s=rtS6();S.hp=Math.round(s.HP*.2);B.rtw={t:0,dur:1,k:'big',dg:1,mg:0};B.guard=0;
          const src=rtAuto.toString();const _r=Math.random,_d=rtDo,_a=autoAct;let did=null,aa=0;Math.random=()=>0;rtDo=c=>{did=c};autoAct=function(){aa++};B.rtw.t=.5;try{rtAuto()}finally{Math.random=_r;rtDo=_d;autoAct=_a}B.rtw=null;
          return {did,aa,keep30:src.includes('Math.random()<.3')}}""")
        rec('必要防禦優先：大招窗口先防禦、不喝藥；自動防禦機率仍為 30%（未改）', r['did'] in ('@parry', '@guard') and r['aa'] == 0 and r['keep30'], r)
    async with page(seed=3) as pg:
        await setup_char(pg, 'cleric', '', 30, 3); await pg.evaluate(INIT, BATTLE)
        d = await pg.evaluate("(o)=>DEC(o)", {'sup': {'mode': '均衡'}, 'hp': .40, 'mp': .9, 'pas': []})
        rec('有效治療優先：神官 HP40% 先放祈癒，不喝藥', d and d['t'] == 'skill' and d['a'] == 'J04S3', d)
        r = await pg.evaluate("""()=>{BT2({pas:[]});const s=rtS6();S.hp=Math.round(s.HP*.95);const a=healOk7('J04S3',s);S.hp=Math.round(s.HP*.5);const b=healOk7('J04S3',s);S.hp=Math.round(s.HP*.25);const c=healOk7('J04S3',s);return {a,b,c}}""")
        rec('有效治療判定：缺血不足不放、缺血足或危急才放', (not r['a']) and r['b'] and r['c'], r)
        d = await pg.evaluate("(o)=>DEC(o)", {'sup': {'mode': '關閉'}, 'hp': .20, 'mp': .9, 'pas': []})
        rec('關閉自動喝藥時，危急仍會用治療技能', d and d['a'] == 'J04S3', d)
        # 最低金幣保留＋設定介面
        r = await pg.evaluate("""()=>{S.sup7=null;const d0=supKeep7();S.sup7={mode:'均衡',keep:5000};const k=supKeep7();openM('settings');const h=document.querySelector('#modal').innerHTML;
          const has=['自動補給','supMode','supKeep','節省','均衡','安全','自訂','關閉'].every(t=>h.includes(t));ACT.supMode('自訂');const h2=document.querySelector('#modal').innerHTML;const cust=h2.includes('supHp')&&h2.includes('supCd');
          document.getElementById('supHp').value=70;document.getElementById('supMp').value=30;document.getElementById('supCd').value=4;document.getElementById('supKeep').value=1234;ACT.supSet();const sv=JSON.parse(JSON.stringify(S.sup7));
          const saved=JSON.parse(localStorage.getItem(KEY)).sup7;MODAL=null;drawModal();return {d0,lv:S.lv,k,has,cust,sv,saved}}""")
        rec('最低金幣保留：預設等級×12，可自訂', r['d0'] == r['lv'] * 12 and r['k'] == 5000, r)
        rec('設定介面：五個模式按鈕、自訂欄位、儲存後寫入存檔', r['has'] and r['cust'] and r['sv']['hp'] == .7 and r['sv']['mp'] == .3 and r['sv']['cd'] == 4 and r['sv']['keep'] == 1234 and r['saved'] and r['saved']['keep'] == 1234, r)
        r = await pg.evaluate("""()=>{S.sup7={mode:'均衡',keep:999999};S.gold=1000;for(const k of potList('hp'))S.items[k]=0;for(const k of potList('mp'))S.items[k]=0;FA={area:3,towned:0};let buy=0,lg=S.gold;const _ad=addItem;addItem=function(k,n){if(S.gold<lg&&n>0)buy+=n;lg=S.gold;return _ad.apply(this,arguments)};const pc=()=>{const b=buy;buy=0;return b};lg=S.gold;try{faTown()}catch(e){}const spent=pc();
          for(const k of potList('hp'))S.items[k]=0;for(const k of potList('mp'))S.items[k]=0;S.sup7={mode:'均衡',keep:0};S.gold=1000;lg=S.gold;try{faTown()}catch(e){}const spent2=pc();addItem=_ad;FA=null;return {spent,spent2}}""")
        rec('全自動回城補藥遵守最低金幣保留', r['spent'] == 0 and r['spent2'] > 0, r)
    ok = sum(v['ok'] for v in R.values()); print(f'{ok}/{len(R)}')
    json.dump(R, open('/tmp/v763_supply_unit.json', 'w'), ensure_ascii=False)
asyncio.run(main())
