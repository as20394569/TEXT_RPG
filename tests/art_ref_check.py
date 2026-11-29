"""美術引用檢查：所有圖片鍵解析到存在的新版檔案、畫面巡覽無 404。用法：python3 tests/art_ref_check.py"""
import asyncio, json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import page, setup_char, ROOT
R = {}
def rec(k, ok, info=None):
    R[k] = {'ok': bool(ok), 'info': info}; print(('PASS ' if ok else 'FAIL ') + k, json.dumps(info, ensure_ascii=False)[:300], flush=True)
ENUM = open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'art_enum_js.py')).read().split('JS=r"""')[1].split('"""')[0]
async def main():
    files = set(f[:-5] for f in os.listdir(os.path.join(ROOT, 'art')) if f.endswith('.webp'))
    lst = set(json.load(open(os.path.join(ROOT, 'art', 'list.json'))))
    rec('art/list.json 與實際檔案一致', files == lst, {'onlyList': sorted(lst - files)[:5], 'onlyFile': sorted(files - lst)[:5]})
    REMOVED = ['battle_plain', 'battle_forest', 'battle_mine', 'battle_snow', 'battle_castle', 'battle_road', 'battle_archive', 'class_usual_m', 'class_usual_f']
    async with page(seed=2) as pg:
        bad = []
        pg.on('response', lambda r: bad.append((r.status, r.url.split('/')[-1])) if '/art/' in r.url and r.status >= 400 else None)
        for cls, adv in [('swordsman', ''), ('mage', 'archmage'), ('ranger', 'assassin'), ('cleric', 'bishop'), ('swordsman', 'dual')]:
            await pg.reload(); await pg.wait_for_function("typeof SK!=='undefined'&&typeof newGame==='function'")
            await setup_char(pg, cls, adv, 100 if adv else 30, 9)
            r = await pg.evaluate(ENUM)
            miss = [o for o in r['out'] if o['res'] and o['res'] not in r['files'] and o['how'] != 'atlas']
            dead = [o for o in r['out'] if o['res'] in REMOVED]
            rec(f'{adv or cls}：圖片鍵解析結果都存在、不會落到已刪除的舊圖', not miss and not dead, {'miss': miss[:5], 'dead': dead[:5], 'n': len(r['out'])})
            await pg.evaluate("""async()=>{const m=document.getElementById('maint');if(m)m.remove();window.confirm=()=>true;const w=()=>new Promise(r=>setTimeout(r,120));
              for(const t of ['town','char','bag','quest','adv']){ACT.tab(t);await w()}for(const c of ['main','attr','gear','skill'])try{ACT.ctab(c);await w()}catch(e){}
              for(const f of ['guild','smith','shop','inn','temple','altar']){openM(f);await w()}for(const v of ['dex','ach','rank','news','settings']){openM(v);await w()}closeM();
              for(let a=0;a<AREAS.length;a++){try{startRun(a);startBattle(AREAS[a].mobs[0],'',0);TAB='adv';render();await w();B=null;RUN=null}catch(e){B=null;RUN=null}}
              try{startDg(0,0);startBattle(AREAS[DG[0].segs[0]].boss,'boss',0);render();await w()}catch(e){}B=null;RUN=null;TAB='town';render();await w()}""")
            await pg.wait_for_timeout(800)
        rec('畫面巡覽（5 職業 × 城鎮、角色、背包、任務、冒險、6 NPC、圖鑑、各地戰鬥、副本）：art/ 無 404', not bad, bad[:10])
        r = await pg.evaluate("async()=>{const ok=async u=>(await fetch(u,{cache:'no-store'})).ok;return {i192:await ok('icon-192.png'),i512:await ok('icon-512.png'),man:await ok('manifest.json'),atlas:await ok('art/atlas_ui.webp')}}")
        rec('App 圖示、manifest、圖集可載入', all(r.values()), r)
        rec('頁面無 JS 錯誤', not pg.errs, pg.errs[:3])
    sw = open(os.path.join(ROOT, 'sw.js')).read()
    rec('Service Worker 已升版並清除舊快取（ao-art 與 ao-page）', "ao-art-v139" in sw and "k.startsWith('ao-')&&k!==C" in sw, {})
    ok = sum(v['ok'] for v in R.values()); print(f'{ok}/{len(R)}')
    json.dump(R, open('/tmp/art_ref_check.json', 'w'), ensure_ascii=False)
asyncio.run(main())
