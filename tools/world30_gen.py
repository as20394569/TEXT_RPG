# 3.0 世界資料產生器：50 個區域（10 大地區 × 5）＋ 610 種魔物 → v6data.js 的 AREA3、MOB3，再匯出 Excel
#   python3 tools/world30_gen.py      （產生後以 Excel 為準；之後改 Excel 再 gamedata.py build）
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import gamedata as G

# 大地區（對應遊戲 AREAS 0～9）：區域名稱、特色、首領（區域 0～3 新首領；區域 4 是主線首領，沿用 AREAS[r].boss）
REG = [
 ('微風草原', 'beast', [
   ('晨風村外', '新手教學、稻草人遍布', ('巨型稻草人', 'golem', 'construct', 'tank', 'ward', '教學：會提示自己的弱點')),
   ('狼嚎丘陵', '狼群成群、會呼叫同伴', ('灰牙頭狼', 'wolf', 'beast', 'brute', 'summon', '每隔幾回合召喚狼')),
   ('盜賊營地', '人形敵人、會偷金幣', ('盜賊頭目', 'bandit', 'humanoid', 'swift', 'veil', '偷道具、閃避提高')),
   ('風車廢墟', '藏有地下室（隱藏區域）', ('鏽蝕守衛', 'rustguard', 'construct', 'tank', 'swell', '低血時膨脹自爆')),
   ('野獸王之丘', '主線首領', None)],
  [('史萊姆', 'slime', 'slime', 'tank', ['fire']), ('角兔', 'hornrabbit', 'beast', 'swift', ['ice']), ('草狼', 'wolf', 'beast', 'brute', ['fire']),
   ('野豬', 'thornboar', 'beast', 'brute', ['ice']), ('哥布林', 'goblin', 'humanoid', 'swift', ['thunder']), ('泥史萊姆', 'bogslime', 'slime', 'tank', ['thunder']),
   ('電光兔', 'sparkrabbit', 'beast', 'swift', ['ice']), ('盜賊', 'bandit', 'humanoid', 'swift', ['phys']), ('草原鴉', 'mistcrow', 'flyer', 'swift', ['thunder']),
   ('苔蟹', 'mosscrab', 'beast', 'tank', ['thunder']), ('田蟲', 'worm', 'insect', 'brute', ['fire']), ('狼騎兵', 'wolfrider', 'humanoid', 'brute', ['phys'])]),
 ('迷霧森林', 'plant', [
   ('霧之入口', '霧氣降低命中，點燈驅霧', ('霧影狐', 'shadewolf', 'beast', 'swift', 'veil', '隱身，命中降低')),
   ('蘑菇窪地', '孢子中毒、解毒草', ('毒菇母體', 'sporemother', 'plant', 'caster', 'summon', '分裂出小菇')),
   ('精靈石環', '石陣解謎開隱藏區域', ('石環守靈', 'windfairy', 'elemental', 'caster', 'ward', '屬性輪替護盾')),
   ('腐根沼', '根系纏繞定身', ('腐根蛇', 'rootguard', 'plant', 'brute', 'grudge', '纏繞並吸血')),
   ('巨樹之心', '主線首領', None)],
  [('毒菇', 'shroom', 'plant', 'caster', ['fire']), ('森狼', 'wolf', 'beast', 'brute', ['fire']), ('樹精', 'treant', 'plant', 'tank', ['fire']),
   ('魂菇', 'soulshroom', 'plant', 'caster', ['fire']), ('影狼', 'shadewolf', 'beast', 'swift', ['holy']), ('風精', 'windfairy', 'elemental', 'caster', ['thunder']),
   ('根衛', 'rootguard', 'plant', 'tank', ['fire']), ('苔蟹', 'mosscrab', 'beast', 'tank', ['thunder']), ('霧鴉', 'mistcrow', 'flyer', 'swift', ['thunder']),
   ('棘豬', 'thornboar', 'beast', 'brute', ['fire']), ('古德魯伊', 'elderdruid', 'humanoid', 'caster', ['phys']), ('孢母', 'sporemother', 'plant', 'caster', ['fire'])]),
 ('廢棄礦坑', 'construct', [
   ('礦坑入口', '礦脈最多（採礦主場）', ('礦工殭屍頭', 'skeleton', 'undead', 'brute', 'undying', '倒下後復活一次')),
   ('坍塌坑道', '落石事件', ('岩甲蜈蚣', 'worm', 'insect', 'tank', 'plate', '甲殼要先破防')),
   ('矮人工坊', '鐵爐工會據點、製作教學', ('失控鍛造魔像', 'golem', 'construct', 'tank', 'iron', '過熱階段攻擊大增')),
   ('熔岩裂縫', '灼熱地形持續扣血', ('火蜥蜴王', 'lavabat', 'elemental', 'brute', 'spike', '火池反傷')),
   ('熔爐深處', '主線首領', None)],
  [('蝙蝠', 'bat', 'flyer', 'swift', ['thunder']), ('骷髏', 'skeleton', 'undead', 'brute', ['holy']), ('魔像', 'golem', 'construct', 'tank', ['thunder']),
   ('熔岩蝠', 'lavabat', 'flyer', 'swift', ['ice']), ('晶岩魔像', 'crystalgolem', 'construct', 'tank', ['thunder']), ('礦石甲蟲', 'orebeetle', 'insect', 'tank', ['fire']),
   ('鑽地鼴', 'drillmole', 'beast', 'brute', ['ice']), ('毒氣蝠', 'gasbat', 'flyer', 'swift', ['fire']), ('工頭', 'foreman', 'humanoid', 'brute', ['phys']),
   ('燈魂', 'lampghost', 'undead', 'caster', ['holy']), ('鏽衛', 'rustguard', 'construct', 'tank', ['thunder']), ('岩蟲', 'worm', 'insect', 'brute', ['ice'])]),
 ('霜雪山脈', 'beast', [
   ('白峰山道', '寒冷：要篝火或防寒裝', ('雪怪', 'yetichief', 'beast', 'brute', 'enrage', '投雪球減速，低血狂暴')),
   ('冰晶洞窟', '冰面滑行', ('冰晶元素', 'icesprite', 'elemental', 'caster', 'rebound', '反射魔法')),
   ('雪狼原', '狼群夜間更強', ('霜牙雙狼', 'blizzardwolf', 'beast', 'swift', 'summon', '兩隻輪流出手')),
   ('冰封神殿', '冰封機關、隱藏寶庫', ('冰棘守護者', 'icethorn', 'plant', 'tank', 'spike', '冰棘反傷')),
   ('冰龍之巔', '主線首領', None)],
  [('雪狼', 'snowwolf', 'beast', 'brute', ['fire']), ('冰精', 'icesprite', 'elemental', 'caster', ['fire']), ('霜巨人', 'frostgiant', 'humanoid', 'tank', ['fire']),
   ('暴雪狼', 'blizzardwolf', 'beast', 'swift', ['fire']), ('風暴精', 'stormsprite', 'elemental', 'caster', ['ice']), ('冰熊', 'icebear', 'beast', 'tank', ['fire']),
   ('冰棘', 'icethorn', 'plant', 'tank', ['fire']), ('雪巫', 'snowshaman', 'humanoid', 'caster', ['phys']), ('風暴鷹', 'stormhawk', 'flyer', 'swift', ['thunder']),
   ('月狼', 'moonwolf', 'beast', 'swift', ['dark']), ('天候魔像', 'weathergolem', 'construct', 'tank', ['thunder']), ('雪人', 'yetichief', 'beast', 'brute', ['fire'])]),
 ('黑霧要塞', 'demon', [
   ('霧牆外圍', '黑霧遮蔽視線', ('霧將軍', 'mistgeneral', 'humanoid', 'brute', 'enrage', '號令士兵、狂暴')),
   ('黑霧沼澤', '毒性沼澤、需抗毒', ('沼澤女王', 'sporemother', 'plant', 'caster', 'summon', '產卵、毒池擴張')),
   ('廢棄兵營', '騎士團任務', ('血騎士隊長', 'bloodknight', 'undead', 'brute', 'grudge', '吸血與怨念增傷')),
   ('氣候引擎塔', '機關樓層', ('天候核心', 'weathergolem', 'construct', 'tank', 'ward', '護盾核心要先破')),
   ('要塞頂端', '主線首領', None)],
  [('黑騎士', 'darkknight', 'undead', 'tank', ['holy']), ('幽影', 'phantom', 'undead', 'caster', ['holy']), ('惡魔', 'demon', 'demon', 'brute', ['holy']),
   ('血騎士', 'bloodknight', 'undead', 'brute', ['holy']), ('虛空怨靈', 'voidwraith', 'undead', 'caster', ['holy']), ('沼泥', 'bogslime', 'slime', 'tank', ['thunder']),
   ('霧鴉', 'mistcrow', 'flyer', 'swift', ['thunder']), ('咒鎧', 'cursearmor', 'construct', 'tank', ['holy']), ('影祭司', 'shadowpriest', 'humanoid', 'caster', ['holy']),
   ('守門魔將', 'gatewarden', 'demon', 'brute', ['holy']), ('水怨靈', 'waterwraith', 'undead', 'caster', ['thunder']), ('逃兵', 'deserter', 'humanoid', 'swift', ['phys'])]),
 ('灰石街道', 'undead', [
   ('灰石驛', '難民、支線多', ('掠奪者首領', 'tollcaptain', 'humanoid', 'brute', 'enrage', '搶走補給')),
   ('荒廢市集', '怨靈商人（隱藏商店）', ('怨靈商人', 'lampghost', 'undead', 'caster', 'veil', '交易或戰鬥')),
   ('墓園', '夜間不死復活', ('掘墓人', 'skeleton', 'undead', 'caster', 'undying', '復活小怪')),
   ('灰冠據點', '灰冠教團首次登場', ('灰冠司祭', 'shadowpriest', 'humanoid', 'caster', 'cleanse', '詛咒、反治療')),
   ('黑騎士之橋', '主線首領', None)],
  [('盜賊', 'bandit', 'humanoid', 'swift', ['phys']), ('逃兵', 'deserter', 'humanoid', 'brute', ['phys']), ('風暴鷹', 'stormhawk', 'flyer', 'swift', ['thunder']),
   ('重盾逃兵', 'shieldbandit', 'humanoid', 'tank', ['thunder']), ('驛站頭目', 'tollcaptain', 'humanoid', 'brute', ['phys']), ('霧鴉', 'mistcrow', 'flyer', 'swift', ['thunder']),
   ('骷髏兵', 'skeleton', 'undead', 'brute', ['holy']), ('燈魂', 'lampghost', 'undead', 'caster', ['holy']), ('咒鎧', 'cursearmor', 'construct', 'tank', ['holy']),
   ('狼騎兵', 'wolfrider', 'humanoid', 'brute', ['phys']), ('影祭司', 'shadowpriest', 'humanoid', 'caster', ['holy']), ('血騎士', 'bloodknight', 'undead', 'brute', ['holy'])]),
 ('王都地下書庫', 'construct', [
   ('王都下城', '城鎮任務、聲望樞紐', ('下水道鼠王', 'rabbitking', 'beast', 'brute', 'summon', '召喚鼠群')),
   ('禁書閣', '書頁收集', ('活化魔典', 'pagewraith', 'construct', 'caster', 'rebound', '隨機法術、反射')),
   ('魔像迴廊', '機關門、順序解謎', ('雙子魔像', 'sealguard', 'construct', 'tank', 'iron', '輪流無敵')),
   ('時之密室', '時間停滯', ('時之看守', 'archivist', 'humanoid', 'caster', 'ward', '倒數全滅技，要打斷')),
   ('遺跡核心', '主線首領', None)],
  [('書蟲', 'bookworm', 'insect', 'brute', ['fire']), ('水怨靈', 'waterwraith', 'undead', 'caster', ['thunder']), ('墨史萊姆', 'inkslime', 'slime', 'caster', ['fire']),
   ('書頁怨靈', 'pagewraith', 'undead', 'caster', ['fire']), ('封印衛士', 'sealguard', 'construct', 'tank', ['thunder']), ('檔案管理者', 'archivist', 'humanoid', 'caster', ['phys']),
   ('鏡蛾', 'mirrormoth', 'insect', 'swift', ['fire']), ('鏽衛', 'rustguard', 'construct', 'tank', ['thunder']), ('燈魂', 'lampghost', 'undead', 'caster', ['holy']),
   ('魔像', 'golem', 'construct', 'tank', ['thunder']), ('晶岩魔像', 'crystalgolem', 'construct', 'tank', ['thunder']), ('影祭司', 'shadowpriest', 'humanoid', 'caster', ['holy'])]),
 ('龍之山谷', 'dragon', [
   ('龍眠村外', '龍族友好村落、龍語', ('護巢幼龍', 'dragonling', 'dragon', 'swift', 'ward', '只能壓制，不能殺')),
   ('火山斜坡', '火山爆發事件', ('熔岩飛龍', 'wyvern', 'dragon', 'swift', 'veil', '飛空時段閃避大增')),
   ('龍骨墓場', '龍骨素材、死靈龍', ('骨龍', 'rockdrake', 'undead', 'tank', 'undying', '吸收死亡怪物、復活')),
   ('雷鳴峰', '雷擊地形', ('雷鳥', 'stormhawk', 'flyer', 'swift', 'spike', '連鎖閃電')),
   ('巨龍巢', '主線首領', None)],
  [('炎鱗幼龍', 'dragonling', 'dragon', 'brute', ['ice']), ('迅翼飛龍', 'wyvern', 'flyer', 'swift', ['thunder']), ('岩甲地龍', 'rockdrake', 'dragon', 'tank', ['ice']),
   ('熔岩蝠', 'lavabat', 'flyer', 'swift', ['ice']), ('風暴鷹', 'stormhawk', 'flyer', 'swift', ['thunder']), ('冰龍', 'icedragon', 'dragon', 'brute', ['fire']),
   ('龍人', 'wolfrider', 'humanoid', 'brute', ['ice']), ('火精', 'stormsprite', 'elemental', 'caster', ['ice']), ('龍蜥', 'worm', 'dragon', 'brute', ['ice']),
   ('火山甲蟲', 'orebeetle', 'insect', 'tank', ['ice']), ('龍巫', 'snowshaman', 'humanoid', 'caster', ['phys']), ('石像鬼', 'gargoyle', 'construct', 'swift', ['thunder'])]),
 ('地下裂谷', 'demon', [
   ('裂谷營地', '深淵侵蝕值', ('侵蝕者', 'voidwraith', 'demon', 'caster', 'grudge', '侵蝕越久越強')),
   ('墜落迴廊', '重力反轉', ('虛空蝠群', 'bat', 'demon', 'swift', 'summon', '群體首領')),
   ('魔族市場', '魔族中立城鎮', ('魔族決鬥者', 'demon', 'demon', 'brute', 'iron', '一對一決鬥')),
   ('深淵之眼', '精神污染', ('凝視之眼', 'abysseye', 'demon', 'caster', 'cleanse', '封印技能、淨化增益')),
   ('裂谷之底', '主線首領', None)],
  [('深淵小鬼', 'impling', 'demon', 'swift', ['holy']), ('影犬', 'voidhound', 'demon', 'brute', ['holy']), ('魔眼', 'abysseye', 'demon', 'caster', ['holy']),
   ('惡魔', 'demon', 'demon', 'brute', ['holy']), ('虛空怨靈', 'voidwraith', 'undead', 'caster', ['holy']), ('影狼', 'shadewolf', 'beast', 'swift', ['holy']),
   ('守門魔將', 'gatewarden', 'demon', 'brute', ['holy']), ('咒鎧', 'cursearmor', 'construct', 'tank', ['holy']), ('魂菇', 'soulshroom', 'plant', 'caster', ['fire']),
   ('深淵蟲', 'worm', 'insect', 'brute', ['fire']), ('影祭司', 'shadowpriest', 'humanoid', 'caster', ['holy']), ('血騎士', 'bloodknight', 'undead', 'brute', ['holy'])]),
 ('古城', 'demon', [
   ('古城前哨', '全勢力集結', ('叛變騎士長', 'darkknight', 'humanoid', 'tank', 'plate', '格擋反擊')),
   ('誓約迴廊', '七英雄試煉', ('英雄殘影', 'phantom', 'undead', 'caster', 'rebound', '複製並反射')),
   ('碎晶神殿', '碎晶共鳴（終局養成）', ('碎晶守護者', 'crystalgolem', 'construct', 'tank', 'ward', '七屬性護盾輪替')),
   ('灰冠王座', '灰冠教主', ('灰冠教主', 'shadowpriest', 'humanoid', 'caster', 'cleanse', '詛咒、淨化、召喚')),
   ('蒼藍封印', '主線首領／結局', None)],
  [('古城騎士', 'castleknight', 'undead', 'tank', ['holy']), ('幽魂術士', 'ghostmage', 'undead', 'caster', ['holy']), ('石像鬼', 'gargoyle', 'construct', 'swift', ['thunder']),
   ('黑騎士', 'darkknight', 'undead', 'tank', ['holy']), ('惡魔', 'demon', 'demon', 'brute', ['holy']), ('深淵小鬼', 'impling', 'demon', 'swift', ['holy']),
   ('封印衛士', 'sealguard', 'construct', 'tank', ['thunder']), ('血騎士', 'bloodknight', 'undead', 'brute', ['holy']), ('虛空怨靈', 'voidwraith', 'undead', 'caster', ['holy']),
   ('冰龍', 'icedragon', 'dragon', 'brute', ['fire']), ('魔眼', 'abysseye', 'demon', 'caster', ['holy']), ('晶岩魔像', 'crystalgolem', 'construct', 'tank', ['thunder'])]),
]
HIDDEN = [('風車地下室', '狼嚎丘陵首領', ('地下室之主', 'rustguard', 'construct', 'tank', 'iron', '機關護甲：要先破壞機關')),
          ('精靈石環深處', '腐根蛇', ('古精靈王', 'elderdruid', 'humanoid', 'caster', 'ward', '四屬性結界輪替')),
          ('矮人密庫', '火蜥蜴王', ('寶庫守護者', 'crystalgolem', 'construct', 'tank', 'rebound', '反射一半傷害')),
          ('冰封寶庫', '冰棘守護者', ('冰后', 'icesprite', 'elemental', 'caster', 'veil', '冰霧隱身＋冰凍')),
          ('霧中廢墟', '天候核心', ('霧之化身', 'phantom', 'undead', 'caster', 'undying', '霧散後重生一次')),
          ('怨靈黑市', '灰冠司祭', ('黑市之王', 'tollcaptain', 'humanoid', 'brute', 'summon', '叫來打手')),
          ('時之夾縫', '時之看守', ('失落的時間', 'archivist', 'humanoid', 'caster', 'cleanse', '回溯：清除你的增益')),
          ('龍語聖地', '雷鳥', ('古龍之魂', 'icedragon', 'dragon', 'brute', 'enrage', '龍魂狂暴')),
          ('魔族密道', '凝視之眼', ('密道魔君', 'gatewarden', 'demon', 'brute', 'grudge', '怨念越深越強')),
          ('七英雄墓所', '灰冠教主', ('第七位英雄', 'darkknight', 'humanoid', 'tank', 'plate', '英雄之盾：格擋反擊'))]
ELT = ['巨型', '老練', '暴走', '鐵甲', '狂怒', '古老']                  # 精英稱號
RARE = ['金冠', '月影', '血紋', '星輝', '翠玉', '銀鬃', '炎心', '霜魂', '雷角', '黑曜']   # 稀有怪稱號（每大地區一種）
HUE = [0, 35, 70, 110, 150, 190, 230, 270, 310, 340]
L = 'abcdefghijklmnop'


def flt(r, a, k):
    h = (HUE[(r * 3 + a * 2 + k) % 10] + r * 17) % 360
    return f'hue-rotate({h}deg) saturate({1.1 + 0.1 * ((a + k) % 4):.1f}) brightness({0.9 + 0.05 * (k % 3):.2f})'


def gen():
    areas, mobs = [], []
    for r, (rn, race0, alist, pool) in enumerate(REG):
        lo = r * 10 + 1
        for a, (an, feat, boss) in enumerate(alist):
            alo, ahi = lo + a * 2, lo + a * 2 + 1
            ids = []
            # 9 種普通：從地區魔物池依區域輪替取，加區域名前綴
            for k in range(9):
                n, art, race, ty, weak = pool[(a * 2 + k) % len(pool)]
                mid = 'zw' + L[r] + L[a] + L[k]
                mobs.append(dict(id=mid, r=r, a=a, k='N', n=an[:2] + n if not n.startswith(an[:2]) else n, art=art, race=race, ty=ty, el=weak, lv=alo + (k % 2), mech='', f=flt(r, a, k), d=''))
                ids.append(mid)
            # 稀有（強敵格位 S）
            n, art, race, ty, weak = pool[(a * 2 + 9) % len(pool)]
            mobs.append(dict(id='zw' + L[r] + L[a] + 'j', r=r, a=a, k='S', n=RARE[r] + n, art=art, race=race, ty=ty, el=weak, lv=min(100, ahi + 2), mech=['enrage', 'veil', 'plate', 'spike', 'grudge'][a], f=flt(r, a, 9) + ' drop-shadow(0 0 4px gold)', d='稀有：重生很久，掉落較好'))
            # 精英（區域 4 有兩隻 → 每大地區 6 隻）
            for e in range(2 if a == 4 else 1):
                n, art, race, ty, weak = pool[(a * 3 + 5 + e * 4) % len(pool)]
                mobs.append(dict(id='zw' + L[r] + L[a] + L[10 + e], r=r, a=a, k='E', n=ELT[(a + e) % 6] + n, art=art, race=race, ty=ty, el=weak, lv=ahi, mech='', f=flt(r, a, 10 + e), d=''))
            # 區域首領（區域 4 是主線首領，沿用遊戲原本的）
            bid = ''
            if boss:
                bn, art, race, ty, mech, desc = boss
                bid = 'zw' + L[r] + L[a] + 'm'
                mobs.append(dict(id=bid, r=r, a=a, k='B', n=bn, art=art, race=race, ty=ty, el=pool[a][4], lv=ahi + 1, mech=mech, f=flt(r, a, 12), d=desc))
            areas.append(dict(id=f'A{r + 1:02d}{a + 1}', r=r, a=a, n=an, lo=alo, hi=ahi, feat=feat, boss=bid or 'MAIN'))
    for r, (rn, race0, alist, pool) in enumerate(REG):                # 隱藏區域：打倒指定的區域首領後出現（每大地區 1 個）
        hn, cond, boss = HIDDEN[r]; a = 5; lo = r * 10 + 1; alo, ahi = lo + 8, lo + 9
        for k in range(9):
            n, art, race, ty, weak = pool[(k * 5 + 3) % len(pool)]
            mobs.append(dict(id='zw' + L[r] + 'f' + L[k], r=r, a=a, k='N', n=hn[:2] + n, art=art, race=race, ty=ty, el=weak, lv=alo + (k % 2) + 1, mech=['', 'spike', '', 'veil', ''][k % 5], f=flt(r, a, k) + ' contrast(1.15)', d='隱藏區域'))
        n, art, race, ty, weak = pool[(r + 7) % len(pool)]
        mobs.append(dict(id='zw' + L[r] + 'fj', r=r, a=a, k='S', n='幻之' + n, art=art, race=race, ty=ty, el=weak, lv=min(100, ahi + 3), mech='veil', f=flt(r, a, 9) + ' drop-shadow(0 0 4px violet)', d='隱藏區域的稀有魔物'))
        for e in range(2):
            n, art, race, ty, weak = pool[(r + 2 + e * 5) % len(pool)]
            mobs.append(dict(id='zw' + L[r] + 'f' + L[10 + e], r=r, a=a, k='E', n='秘境' + n + ('' if e == 0 else '統領'), art=art, race=race, ty=ty, el=weak, lv=ahi + 1, mech='enrage', f=flt(r, a, 10 + e), d=''))
        bn, art, race, ty, mech, desc = boss
        mobs.append(dict(id='zw' + L[r] + 'fm', r=r, a=a, k='B', n=bn, art=art, race=race, ty=ty, el=pool[r % len(pool)][4], lv=ahi + 2, mech=mech, f=flt(r, a, 12), d=desc))
        areas.append(dict(id=f'A{r + 1:02d}H', r=r, a=a, n=hn, lo=alo + 1, hi=ahi + 1, feat='隱藏區域：打倒「' + cond + '」後出現', boss='zw' + L[r] + 'fm', hidden=1, need='zw' + L[r] + 'dm' if r != 9 else 'zwjdm'))
    for A in areas:                                                   # 隱藏區域的出現條件文字用實際首領名稱
        if A.get('hidden'):
            A['feat'] = '隱藏區域：打倒「' + next(m['n'] for m in mobs if m['id'] == A['need']) + '」後出現'
    seen = set()
    for m in mobs:                                                   # 名稱不重複：撞名時加大地區名
        if m['n'] in seen:
            m['n'] = REG[m['r']][0][:2] + m['n']
        while m['n'] in seen:
            m['n'] += 'Ⅱ'
        seen.add(m['n'])
    return areas, mobs


PART = {'beast': ('牙', 3), 'flyer': ('羽', 3), 'slime': ('凝膠', 2), 'plant': ('孢子', 1), 'undead': ('骨片', 2), 'construct': ('齒輪', 0),
        'humanoid': ('徽章', 3), 'dragon': ('鱗', 3), 'elemental': ('精華', 2), 'insect': ('甲殼', 3), 'demon': ('角', 2)}
RKN = {'N': '', 'S': '稀有', 'E': '精英', 'B': '首領'}


def gen_mats(mobs):
    """每種魔物一種專屬素材（600 種）：打倒掉落；可精煉成大地區的通用素材（cls：0 礦石 1 草藥 2 魔晶 3 獸材），稀有／首領素材更值錢"""
    out = []
    for m in mobs:
        suf, cls = PART.get(m['race'], ('碎片', 2))
        val = {'N': 1, 'E': 3, 'S': 6, 'B': 8}[m['k']]
        out.append(dict(id='P' + m['id'], mob=m['id'], n=m['n'] + suf, r=m['r'], a=m['a'], k=m['k'], cls=cls, lv=m['lv'], val=val, sell=max(2, int(m['lv'] * 2 * val))))
    return out


FACTION = [dict(id='knight', n='王都騎士團', d='守護王都與秩序的騎士。'), dict(id='guild', n='自由商會', d='重利的中立商人聯盟。'),
           dict(id='grove', n='森語者', d='守護森林與古老魔法的隱者。'), dict(id='forge', n='鐵爐工會', d='礦工與鐵匠的工會。'),
           dict(id='ash', n='灰冠教團', d='行事神祕的教團，據說知道霧的真相。')]
REGF = ['knight', 'grove', 'forge', 'knight', 'guild', 'ash', 'knight', 'grove', 'ash', None]   # 古城：五個勢力輪流


STORY0 = {
 (0, 0): ('村長歐文', '稻草人旁邊的果凍東西越來越多，孩子都不敢去田裡了。'), (0, 1): ('藥師瑪莎', '史萊姆的黏液可以做藥膏底，幫我帶一些回來。'),
 (0, 2): ('衛兵隊長葛倫', '有一隻特別大的傢伙在村外遊蕩，新兵打不過。'), (0, 3): ('村長歐文', '稻草人自己動起來了……這不是正常的事。拜託你去看看。'),
 (1, 0): ('牧羊人老喬', '狼群每晚都來，羊已經少了七隻。'), (1, 1): ('皮匠哈克', '狼皮能做冬衣，冬天快到了。'),
 (1, 2): ('牧羊人老喬', '那隻帶頭的狼特別兇，牠一叫，整群都撲上來。'), (1, 3): ('衛兵隊長葛倫', '灰牙頭狼會叫同伴。先處理小狼，再打牠。'),
 (2, 0): ('商人卡爾', '我的貨車在營地附近被搶了兩次。'), (2, 1): ('商人卡爾', '盜賊身上的徽章能證明是哪一夥人，帶回來給我。'),
 (2, 2): ('衛兵隊長葛倫', '營地裡有個老練的打手，見人就砍。'), (2, 3): ('商人卡爾', '頭目偷了整箱貨。小心，他會偷你的東西然後跑掉。'),
 (3, 0): ('磨坊主人貝絲', '風車停了以後，裡面住進了奇怪的東西。'), (3, 1): ('鐵匠巴爾德', '廢墟裡的零件還能用，撿一些回來。'),
 (3, 2): ('磨坊主人貝絲', '晚上有很大的影子在風車附近走來走去。'), (3, 3): ('鐵匠巴爾德', '鏽蝕守衛快不行的時候會自爆，別站太近。'),
 (4, 0): ('衛兵隊長葛倫', '王丘周圍的野獸被什麼東西驅趕出來了。'), (4, 1): ('藥師瑪莎', '丘頂的野獸身上有霧的味道，我需要樣本。'),
 (4, 2): ('衛兵隊長葛倫', '王丘有兩隻精英擋路，要上去就得先打倒牠們。'), (4, 3): ('村長歐文', '傳說丘上住著一隻會發光的野獸。看到的人都說運氣變好了。'),
 (5, 0): ('鐵匠巴爾德', '風車地下室？我爺爺說那裡藏著老機關。'), (5, 1): ('鐵匠巴爾德', '地下室的齒輪是古代的東西，很值錢。'),
 (5, 2): ('磨坊主人貝絲', '地下室深處有東西在動，比外面的大很多。'), (5, 3): ('鐵匠巴爾德', '地下室之主有機關護甲，先把甲打掉。'),
}


def gen_quests(areas, mobs, mats):
    """每區域 4 條（共 200）：討伐指定魔物、收集指定素材、精英／稀有、區域首領（一次性）；回報給該大地區勢力的聲望"""
    out = []
    by = lambda r, a, k: [m for m in mobs if m['r'] == r and m['a'] == a and m['k'] == k]
    mat = {x['mob']: x for x in mats}
    for A in areas:
        r, a = A['r'], A['a']
        fid = REGF[r] or FACTION[a % 5]['id']
        N, E, Sx, Bx = by(r, a, 'N'), by(r, a, 'E'), by(r, a, 'S'), by(r, a, 'B')
        z = 'Z%02d' % (r + 1)
        qid = lambda i: 'Q3%d%d%d' % (r, a, i)
        t1 = N[a % len(N)]; n1 = 8 + a
        out.append(dict(id=qid(0), z=z, r=r, a=a, n=f"{A['n']}：清剿{t1['n']}", t='km', tgt=t1['id'], c=n1, cond=f"擊敗 {t1['n']}×{n1}", rw=f"EXP基準×6、金幣×6、聲望{fid}+10", rep='可重接；無每日限制', f=fid))
        t2 = N[(a + 4) % len(N)]; n2 = 5 + a // 2
        out.append(dict(id=qid(1), z=z, r=r, a=a, n=f"{A['n']}：收集{mat[t2['id']]['n']}", t='it', tgt=mat[t2['id']]['id'], c=n2, cond=f"交出 {mat[t2['id']]['n']}×{n2}", rw=f"EXP基準×5、金幣×10、聲望{fid}+12", rep='可重接；無每日限制', f=fid))
        e = E[0]
        out.append(dict(id=qid(2), z=z, r=r, a=a, n=f"{A['n']}：討伐{e['n']}", t='km', tgt=e['id'], c=1, cond=f"擊敗 精英 {e['n']}×1", rw=f"EXP基準×10、金幣×12、魔晶2、聲望{fid}+20、稀有裝備1", rep='可重接；無每日限制', f=fid))
        if Bx:
            b = Bx[0]
            out.append(dict(id=qid(3), z=z, r=r, a=a, n=f"{A['n']}：{b['n']}", t='km', tgt=b['id'], c=1, cond=f"擊敗 區域首領 {b['n']}", rw=f"EXP基準×30、金幣×30、首領印記2、聲望{fid}+60", rep='一次性', f=fid))
        else:
            x = Sx[0]
            out.append(dict(id=qid(3), z=z, r=r, a=a, n=f"{A['n']}：傳說中的{x['n']}", t='km', tgt=x['id'], c=1, cond=f"擊敗 稀有 {x['n']}", rw=f"EXP基準×25、金幣×40、魔晶4、聲望{fid}+50", rep='一次性', f=fid))
    for q in out:                                                     # 微風草原（第一個深做的大地區）：委託人與故事
        st = STORY0.get((q['a'], int(q['id'][-1]))) if q['r'] == 0 else None
        if st:
            q['npc'], q['story'] = st
            if q['t'] == 'it':                                        # 收集委託：故事要對上實際要交的素材
                q['story'] = f"我需要一些{q['cond'].split('交出 ')[1].split('×')[0]}，幫我帶回來。"
            q['cond'] = f"{st[0]}：「{st[1]}」——{q['cond']}"
    return out


NOUN = {'H_HEAVY': '戰盔', 'B_HEAVY': '戰鎧', 'F_HEAVY': '鐵靴', 'H_LIGHT': '獵帽', 'B_LIGHT': '皮甲', 'F_LIGHT': '疾靴', 'H_CLOTH': '法冠', 'B_CLOTH': '法袍',
        'F_CLOTH': '布靴', 'SWORD': '長劍', 'GREATSWORD': '巨劍', 'AXE': '戰斧', 'DAGGER': '短刃', 'BOW': '長弓', 'STAFF': '法杖', 'WAND': '短杖', 'BOOK': '魔典',
        'HOLY': '聖杖', 'MACE': '戰錘', 'SHIELD': '盾', 'NECK': '項鍊', 'RING': '指環'}
ADV = {'AXE', 'DAGGER', 'WAND', 'BOOK', 'MACE'}                      # Lv.30 以上、轉職後才會生成的類型
SETSLOT = {'H_HEAVY', 'B_HEAVY', 'F_HEAVY', 'H_LIGHT', 'B_LIGHT', 'F_LIGHT', 'H_CLOTH', 'B_CLOTH', 'F_CLOTH', 'NECK', 'RING'}


def gen_named(mobs):
    """具名裝備 1000 件：每大地區 100 件，來源＝該地區的精英、稀有、區域首領（主線首領另外 10 件／區）。
    防具與飾品帶該地區的套裝（每區 2 套），傳說武器帶神話效果；詞條在遊戲裡用固定種子產生（每件固定、品質 T2 以上）"""
    out, keys = [], list(NOUN)
    for r in range(10):
        src = [m for m in mobs if m['r'] == r and m['k'] in ('E', 'S', 'B')] + [dict(id='MAIN%d' % r, n='', lv=r * 10 + 10, k='M')]
        types = [k for k in keys if r >= 3 or k not in ADV]
        n, i = 0, 0
        while n < 100:
            m = src[i % len(src)]; k = types[(i * 7 + r * 3 + i // len(src)) % len(types)]; i += 1
            nm = (m['n'] or '霸主') + '的' + NOUN[k]
            if any(x['n'] == nm for x in out):
                continue
            rr = 4 if m['k'] in ('B', 'M') and n % 3 == 0 else 3 if m['k'] in ('S', 'B', 'M') else 2 + (n % 2)
            race = next((x['race'] for x in mobs if x['id'] == m['id']), None) or REG[r][1]
            rn = {'beast': '野獸', 'flyer': '飛禽', 'slime': '軟泥', 'plant': '植物', 'undead': '亡靈', 'construct': '構造體', 'humanoid': '人形', 'dragon': '龍', 'elemental': '元素', 'insect': '蟲', 'demon': '惡魔'}.get(race, '野獸')
            if k in ('NECK', 'RING'):
                fx = dict(t='boss', v=6 + rr * 2, txt=f'對首領傷害 +{6 + rr * 2}%')
            elif k in SETSLOT or k == 'SHIELD':
                fx = dict(t='res', race=race, v=6 + rr * 2, txt=f'受到{rn}的傷害 -{6 + rr * 2}%')
            else:
                fx = dict(t='vs', race=race, v=8 + rr * 3, txt=f'對{rn}傷害 +{8 + rr * 3}%')
            out.append(dict(fx=fx, id='N3%d%02d' % (r, n), n=nm, k=k, lv=min(100, m['lv'] + (1 if m['k'] in ('B', 'M') else 0)), r=rr,
                            set='SET%02d' % (r * 2 + 1 + n % 2) if k in SETSLOT else '', my=1 if rr == 4 and k not in SETSLOT and k != 'SHIELD' else 0, src=m['id']))
            n += 1
    return out


DISH = ['草原燉肉', '森林蘑菇湯', '礦工烤餅', '雪山熱奶茶', '要塞黑麥麵包', '驛站燉豆', '王都蜂蜜蛋糕', '龍谷辣烤肉', '裂谷暗麥酒', '古城祝福餐']


RACEAFF = [('BEAST', '野獸'), ('FLYER', '飛禽'), ('SLIME', '軟泥'), ('PLANT', '植物'), ('UNDEAD', '亡靈'), ('CONST', '構造體'), ('HUMAN', '人形'), ('DRAGON', '龍'), ('ELEM', '元素'), ('INSECT', '蟲'), ('DEMON', '惡魔')]


def gen_race_aff():
    """種族詞條 22 種（對某種族增傷、受到某種族傷害減少）：任何裝備都可能擲到；具名裝備保底一條來源種族的詞條"""
    out = []
    for c, n in RACEAFF:
        out.append(dict(id='VS' + c, n=f'對{n}增傷', lo=3, hi=10, at='武器/戒指', g='VSRACE', w=20))
        out.append(dict(id='RS' + c, n=f'{n}減傷', lo=2, hi=8, at='身/頭/腳/盾/項鍊', g='RSRACE', w=20))
    return out


RAREHERB = ['晨露草', '月光苔', '熔岩花', '雪蓮', '黑霧百合', '灰燼草', '書頁蘚', '龍血草', '深淵菇', '誓約花']
TONIC = ['晨露秘藥', '月光秘藥', '熔心秘藥', '雪蓮秘藥', '霧百合秘藥', '灰燼秘藥', '書蘚秘藥', '龍血秘藥', '深淵秘藥', '誓約秘藥']


def gen_rareherb():
    """珍稀草藥 10 種（藥草叢稀有產物，做秘藥用）"""
    return [dict(id='MAT%02d7' % (r + 1), n=RAREHERB[r], lv=r * 10 + 1, src='採集（藥草叢稀有）', sell=(r + 1) * 40) for r in range(10)]


def gen_tonic():
    """地區秘藥 10 種：大量回復 HP（珍稀草藥＋草藥＋魔晶製作）"""
    return [dict(id='IT%02d6' % (r + 1), n=TONIC[r], lv=r * 10 + 1, fx='恢復最大HP', v=45, cd=20, price=(r * 10 + 1) * 60) for r in range(10)]


def gen_dish(V):
    """地區料理 10 種（道具 40 → 50）：同時回復 HP 與 MP；稀有魔物必掉、精英 10%"""
    return [dict(id='IT%02d5' % (r + 1), n=DISH[r], lv=r * 10 + 1, fx='恢復HP與MP', v=30 + r, cd=20, price=(r * 10 + 1) * 30) for r in range(10)]


if __name__ == '__main__':
    areas, mobs = gen()
    names = [m['n'] for m in mobs]
    dup = {n for n in names if names.count(n) > 1}
    print('areas', len(areas), 'mobs', len(mobs), 'N', sum(m['k'] == 'N' for m in mobs), 'S', sum(m['k'] == 'S' for m in mobs),
          'E', sum(m['k'] == 'E' for m in mobs), 'B', sum(m['k'] == 'B' for m in mobs), 'dup', len(dup), sorted(dup)[:20])
    if '--write' in sys.argv:
        V = G.read_js(); V['AREA3'] = areas; V['MOB3'] = mobs; V['MAT3'] = gen_mats(mobs); V['QUEST3'] = gen_quests(areas, mobs, V['MAT3']); V['FACTION'] = FACTION; V['NAMED3'] = gen_named(mobs)
        V['CONS'] = [c for c in V['CONS'] if c['fx'] != '恢復HP與MP' and not c['id'].endswith('6')] + gen_dish(V) + gen_tonic()
        V['MAT'] = [m for m in V['MAT'] if not m['id'].endswith('7')] + gen_rareherb()
        V['AFF'] = [a for a in V['AFF'] if a['g'] not in ('VSRACE', 'RSRACE')] + gen_race_aff()
        G.DESC['NAMED3'] = '3.0 具名裝備（src 來源魔物；MAIN<n> 為該大地區主線首領；r 2 稀有 3 史詩 4 傳說；set 套裝；my 神話效果）'
        G.DESC['QUEST3'] = '3.0 任務（每區域 4 條；t：km 擊敗指定魔物、it 交出素材）'; G.DESC['FACTION'] = '3.0 勢力（聲望）'
        G.DESC['MAT3'] = '3.0 魔物素材（每種魔物 1 種；cls 精煉成的通用素材：0 礦石 1 草藥 2 魔晶 3 獸材；val 精煉價值）'
        G.DESC['AREA3'] = '3.0 區域（10 大地區 × 5）'; G.DESC['MOB3'] = '3.0 魔物（k：N 普通、S 稀有、E 精英、B 區域首領）'
        open(G.JS, 'w', encoding='utf8').write(G.js_text(V)); G.export(V); print('written')
