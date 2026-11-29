"""產生 GAME_DURATION_REPORT.md（由 duration_model.py --report 呼叫）"""
import os, statistics as st
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def h(x):
    if x is None:
        return '—'
    return f'{x:.1f}' if x < 100 else f'{x:.0f}'
def write(RES, G, KE, KG, KS, SRC, el, ROUTES, SC, rname, nsus, nbal, nv, ngr):
    L = []; A = L.append
    ms = lambda r, sc, k: RES[(r, sc)]['ms'].get(k)
    A('# 蒼藍誓約 完整遊玩時長數值推算（GAME_DURATION_REPORT）\n')
    A(f'- 基準：正式遊戲資料 v{G["ver"]}（main 分支），數值表由 `tools/duration_extract.js` 直接從遊戲程式讀出')
    A(f'- 模型：`tools/duration_model.py`（輕量數值模型），運算 {el:.1f} 秒（上限 60 秒）；未啟動瀏覽器、未跑戰鬥模擬')
    A('- 未修改任何遊戲程式與數值；與線上化開發（online2 分支）互不影響')
    A('- 標記：**實測**＝沿用歷史模擬紀錄；**估算**＝模型假設，非實測\n')
    # ---------- 摘要 ----------
    A('## 1. 結論摘要（一般玩家，小時）\n')
    A('| 職業路線 | 轉職 | Lv50 | 滿等 Lv100 | 主線通關 | 全副本通關 | 實用畢業（史詩＋10） | 完全畢業（傳說＋12） |')
    A('|---|---|---|---|---|---|---|---|')
    for r in ROUTES:
        A(f'| {rname(r)} | {h(ms(r, "normal", "advance")) if r[1] else "—"} | {h(ms(r, "normal", "lv50"))} | {h(ms(r, "normal", "lv100"))} | {h(ms(r, "normal", "main"))} | {h(ms(r, "normal", "all_dg"))} | {h(ms(r, "normal", "grad_epic"))} | {h(ms(r, "normal", "grad_leg"))} |')
    vals = lambda sc, k: [ms(r, sc, k) for r in ROUTES if ms(r, sc, k) is not None]
    A('\n**三種情境範圍（13 條路線的最短～最長，小時）**\n')
    A('| 里程碑 | 高效率 | 一般 | 低效率 |')
    A('|---|---|---|---|')
    for k, n in [('lv50', 'Lv50'), ('lv100', '滿等 Lv100'), ('main', '主線通關'), ('all_dg', '全副本通關'), ('grad_epic', '實用畢業'), ('grad_leg', '完全畢業')]:
        A(f'| {n} | ' + ' | '.join(f'{h(min(vals(sc, k)))}～{h(max(vals(sc, k)))}' for sc in ('high', 'normal', 'low')) + ' |')
    nl = st.mean(vals('normal', 'lv100')); ng = st.mean(vals('normal', 'grad_epic'))
    A(f'\n重點：')
    A(f'- **升級很快**：一般玩家平均 **{nl:.1f} 小時**滿等，約 {round(st.mean([sum(b["runs"] for b in RES[(r, "normal")]["bands"]) for r in ROUTES]))} 趟探索／副本。每趟探索可升 1～3 級（實測連續 30 趟紀錄）。')
    A(f'- **時間主要花在裝備**：實用畢業平均 **{ng:.0f} 小時**，是滿等時間的 {ng / nl:.0f} 倍；傳說畢業再翻倍以上。')
    A('- **裝備跟不上等級**：Lv41 以後多數等級段，每格裝備很難在升級前拿到稀有以上，玩家多半穿普通／精良升到 100。')
    A('- **轉職卡點**：Lv30 可轉職，但試煉材料「永凍冰晶」產自 Lv31 起的霜雪山脈，實際轉職在 Lv31 之後。')
    A('- 職業差距：滿等時間差不大（4.1～5.1 小時）；**畢業時間差很大**，主因是 D04 勝率（實測：刺客 38%、咒術師 51%、主教 63%，狂戰士／聖殿騎士約 99%）。\n')
    # ---------- 方法 ----------
    A('## 2. 資料來源與模型\n')
    A('| 項目 | 來源 | 標記 |')
    A('|---|---|---|')
    A('| 升級經驗表 need(1～99)、基準經驗 expBase、怪物金幣 | 遊戲程式（V6.MLV、expBase6） | 實測（正式資料） |')
    A('| 怪物階級倍率（普通×1、精英×4、首領×12）、超等級經驗打折（超過 5 級每級 −15%） | RANK6、xpPen | 實測（正式資料） |')
    A('| 地圖解鎖（10 區，Lv1／11／21…91，需打倒前一區首領） | ZN6、CHLV | 實測（正式資料） |')
    A('| 主線 10 章、支線 16 個、可重接委託 50 個、懸賞（最多 3 份） | CH、SQ、V6.QUEST、NPC8CFG | 實測（正式資料） |')
    A('| 裝備掉落率（普通 12%、精英 65%、首領 100%＋稀有度分布）、強化費用與成功率 | V6.DROP、V6.ENH | 實測（正式資料） |')
    A('| 轉職條件（Lv30、3000 G、魔像礦石×5、永凍冰晶×3） | TRIAL | 實測（正式資料） |')
    A('| 探索流程（八格，第 5 格強敵、最後一格首領／強敵） | V6.FLOW、startRun | 實測（正式資料） |')
    A(f'| 探索戰鬥耗時、場數、勝率、金幣、補給（13 職業 × 區域 1～9，連續 30 趟） | sustain/full（v21.2 現行，{nsus} 組） | 實測 |')
    A(f'| 草原（區域 0）勝率與耗時 | balance/main（v21.0，{nbal} 組，較舊版本） | 實測（舊版） |')
    A(f'| 大型副本 D01／D02／D04 耗時與勝率 | v763 base（{nv} 組，v21.6 前最後一輪） | 實測 |')
    A('| 大型副本 D03 | sustain/full dg 區域 8 | 實測 |')
    A('| 每趟經驗、金幣倍率 | 由連續 30 趟的等級與金幣變化反推 | 實測（推導） |')
    A('| 畫面操作時間（節點選擇、結算畫面、回城補給） | 情境參數 | **估算** |')
    A('| 劇情閱讀（每章 150 秒）、擊殺慢動作＋8% | 情境參數 | **估算** |')
    A('| 可重接委託每趟交 1 次、本職可用掉落比例 55%、強化費用隨裝備等級 | 情境參數 | **估算** |')
    A('| 換裝後重新強化、轉職材料要多跑的趟數 | 情境參數 | **估算** |\n')
    A('**每趟經驗、金幣倍率（實測反推）**：每趟經驗＝k × 該等級基準經驗 × 超等級打折；每趟金幣＝g × 怪物金幣。\n')
    A('| 區域 | ' + ' | '.join(z['n'] for z in G['zones']) + ' |')
    A('|---|' + '---|' * 10)
    A('| 經驗 k | ' + ' | '.join(f'{KE[a]:.1f}' for a in range(10)) + ' |')
    A('| 金幣 g | ' + ' | '.join(f'{KG[a]:.1f}' for a in range(10)) + ' |')
    A('| 補給（G／等級／趟） | ' + ' | '.join(f'{KS[a]:.2f}' for a in range(10)) + ' |')
    A('| 經驗來源 | ' + ' | '.join(SRC['k_exp'][a][:2] for a in range(10)) + ' |\n')
    A('**三種情境（估算參數）**\n')
    A('| 參數 | 高效率 | 一般 | 低效率 |')
    A('|---|---|---|---|')
    rows = [('戰鬥速度', 'spd', lambda v: f'×{v}'), ('每場結算操作（秒）', 'ovB', str), ('每格選擇（秒）', 'ovN', str), ('每趟開始／結束（秒）', 'ovRun', str),
            ('回城補給（秒）', 'town', str), ('配裝', 'build', lambda v: '最佳化' if v == 'opt' else '自動'), ('可重接委託', 'quest', lambda v: f'{v:.0%}'),
            ('換區延遲（級）', 'lag', str), ('閒置／繞路', 'idle', lambda v: f'×{v}'), ('勝率修正（勝率^k）', 'failK', str), ('強化目標（Lv60 前／後）', 'enh', lambda v: f'+{v[0]}／+{v[1]}')]
    for n, k, f in rows:
        A(f'| {n} | ' + ' | '.join(f(SC[s][k]) for s in ('high', 'normal', 'low')) + ' |')
    A('\n失敗的探索算 60% 時間、40% 經驗與金幣，並扣戰敗金幣（5%，上限同級怪金幣×10）。\n')
    # ---------- 各職業 ----------
    A('## 3. 各職業路線：每 10 級階段\n')
    A('欄位：階段／累計小時（高效率｜一般｜低效率）；戰鬥、探索、金幣、裝備、卡關為一般玩家。裝備＝該段結束時每格過半機率能拿到的最高稀有度。\n')
    for r in ROUTES:
        A(f'### {rname(r)}\n')
        A('| 等級段 | 高效率 | 一般 | 低效率 | 戰鬥場數 | 探索／副本 | 金幣收入 | 金幣支出 | 裝備 | 主要卡關 |')
        A('|---|---|---|---|---|---|---|---|---|---|')
        for i in range(10):
            bh, bn, bl = (RES[(r, s)]['bands'][i] for s in ('high', 'normal', 'low'))
            A(f'| {bn["band"]} | {h(bh["hours"])}／{h(bh["cum"])} | {h(bn["hours"])}／{h(bn["cum"])} | {h(bl["hours"])}／{h(bl["cum"])} | {bn["battles"]} | {bn["runs"]} | {bn["gin"]:,} | {bn["gout"]:,} | {bn["gear"]} | {"、".join(bn["stuck"]) or "—"} |')
        g = RES[(r, 'normal')]['grad']
        A(f'\n里程碑（高｜一般｜低，小時）：轉職 {"｜".join(h(ms(r, s, "advance")) for s in ("high", "normal", "low")) if r[1] else "—（不轉職）"}；'
          f'滿等 {"｜".join(h(ms(r, s, "lv100")) for s in ("high", "normal", "low"))}；主線 {"｜".join(h(ms(r, s, "main")) for s in ("high", "normal", "low"))}；'
          f'全副本 {"｜".join(h(ms(r, s, "all_dg")) for s in ("high", "normal", "low"))}；實用畢業 {"｜".join(h(ms(r, s, "grad_epic")) for s in ("high", "normal", "low"))}；'
          f'完全畢業 {"｜".join(h(ms(r, s, "grad_leg")) for s in ("high", "normal", "low"))}。')
        A(f'D04 勝率 {g["d04_win"]:.0%}（{g["d04_src"]}）、一趟 {g["run4_min"]:.1f} 分鐘；實用畢業約 {g["epic_runs"]:.0f} 趟、強化約 {g["epic_gold"]:,.0f} G；完全畢業約 {g["leg_runs"]:.0f} 趟。\n')
    # ---------- 卡關 ----------
    A('## 4. 主要卡關原因（全部路線彙整）\n')
    from collections import Counter
    C = Counter()
    for (r, sc), v in RES.items():
        for b in v['bands']:
            for s in b['stuck']:
                C[(sc, s.split(' ')[0] if '勝率' in s else s)] += 1
    A('| 情境 | 原因 | 出現的等級段數 |')
    A('|---|---|---|')
    for (sc, s), n in sorted(C.items(), key=lambda x: (x[0][0], -x[1])):
        A(f'| {SC[sc]["n"]} | {s} | {n} |')
    A('\n## 5. 解讀與限制\n')
    A('- 每趟經驗由實測連續紀錄反推，已包含群體戰、精英、首領的實際擊殺數；但模擬用的是測試建角（裝備、技能配置由測試規則決定），與真人配裝有差距。')
    A('- 草原（區域 0）只有舊版（v21.0）勝率資料，低效率情境的草原勝率偏低，前 10 級時間可能高估。')
    A('- 畫面操作、回城、劇情閱讀、委託接交都是估算參數；這些佔一般玩家總時間約四到五成，是最大的不確定來源。')
    A('- 不轉職的四個初階職業沒有 D04 實測紀錄，D04 勝率與耗時用預設值（勝率 80%、戰鬥 900 秒），畢業時間為**估算**。')
    A('- 畢業以 D04 掉落計算（每格 1/7、本職可用 55%），未計入詞條品質、套裝、神話裝、寶石；實際追求完美詞條會更久。')
    A('- 強化費用用 V6.ENH 表（失敗只損失材料、不降級），以「期望值」計算；強化石來源未單獨建模。')
    A('- 世界首領、交易所、每日登入獎勵（線上第二階段）未計入；交易所上線後裝備畢業時間會縮短。')
    A('- 數值都來自目前正式版本；若之後調整經驗或掉落，重跑 `node tools/duration_extract.js && python3 tools/duration_model.py --report` 即可更新。\n')
    A('完整明細（13 職業 × 3 情境 × 10 等級段）：`tests/results/duration/duration_bands.csv`、`model.json`。')
    open(os.path.join(ROOT, 'GAME_DURATION_REPORT.md'), 'w', encoding='utf-8').write('\n'.join(L) + '\n')
    print('report written')
