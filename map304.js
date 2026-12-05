/* ====== 3.0.4 新地圖：各地區的「岔路區域」（野外地點 7），資料在遊戲系統讀取 V6 之前加入，
   所以素材、委託、具名裝備、圖鑑、掉落表都自動接上。打倒該地區第 3 區域首領後出現。
   怪物圖先用現有怪物圖（art 欄位），GPT 畫好 mob_<id>.webp 後會自動換上（見 map304b.js）。 ====== */
(function(){try{
const RG=[
 {r:0,L:'a',n:'蘆葦濕地',lo:6,hi:9,need:'zwacm',z:'Z01',f:'knight',feat:'岔路：盜賊的運貨小路，蘆葦裡藏著大傢伙',npc:'船夫老湯',
  m:[['a','N','濕地泥史萊姆','bogslime','slime','tank',['ice'],6,''],['b','N','蘆葦狼','wolf','beast','swift',['fire'],7,''],['c','N','沼澤水蛭','worm','insect','brute',['fire'],8,''],
     ['k','E','巨鉗沼澤蟹','mosscrab','beast','tank',['thunder'],8,'iron'],['j','S','金鱗蘆葦蟹','mosscrab','beast','tank',['thunder'],9,'plate'],['m','B','蘆葦鱷王','rockdrake','dragon','brute',['ice'],9,'enrage']],
  set:['SET21','蘆葦套裝',10,'敏捷+4','爆傷+8百分點','迴避後下次攻擊增傷8%'],mats:['泥膠','狼毛','吸盤','巨鉗','金鱗','鱷王鱗']},
 {r:1,L:'b',n:'螢光洞穴',lo:16,hi:19,need:'zwbcm',z:'Z02',f:'grove',feat:'岔路：精靈石環底下的發光洞穴',npc:'精靈學者菲恩',
  m:[['a','N','螢光菇','shroom','plant','tank',['fire'],16,''],['b','N','洞穴盲蝠','bat','flyer','swift',['thunder'],17,''],['c','N','苔石人','golem','construct','tank',['thunder'],18,''],
     ['k','E','劇毒孢子母','sporemother','plant','caster',['fire'],18,'swell'],['j','S','月光螢火精','windfairy','elemental','swift',['ice'],19,'veil'],['m','B','千眼螢后','mirrormoth','insect','caster',['fire'],19,'summon']],
  set:['SET22','螢光套裝',20,'魔攻+4%','省魔+3百分點','魔法爆擊後回MP2%，冷卻2次自身行動'],mats:['螢光孢子','盲蝠翼膜','苔石核','劇毒囊','螢火粉','千眼複眼']},
 {r:2,L:'c',n:'地下溫泉',lo:26,hi:29,need:'zwccm',z:'Z03',f:'forge',feat:'岔路：矮人療傷用的溫泉，現在被魔物占了',npc:'矮人療癒師朵拉',
  m:[['a','N','蒸汽元素','stormsprite','elemental','caster',['ice'],26,''],['b','N','溫泉蟹','mosscrab','beast','tank',['thunder'],27,''],['c','N','礦工幽靈','phantom','undead','caster',['fire'],28,''],
     ['k','E','沸騰熔岩蝠','lavabat','elemental','swift',['ice'],28,''],['j','S','金泉甲蟲','orebeetle','insect','tank',['thunder'],29,'plate'],['m','B','沸泉巨蟹','mosscrab','beast','tank',['ice'],29,'spike']],
  set:['SET23','溫泉套裝',30,'HP+5%','治療+5%','HP低於30%護盾10%，每場一次'],mats:['蒸汽結晶','溫泉蟹殼','幽靈燈芯','熔岩翼','金泉甲殼','巨蟹螯']},
 {r:3,L:'d',n:'極光冰原',lo:36,hi:39,need:'zwdcm',z:'Z04',f:'knight',feat:'岔路：遠征隊當年迷路的冰原，夜裡有極光',npc:'老嚮導伊凡',
  m:[['a','N','極光狐','moonwolf','beast','swift',['fire'],36,''],['b','N','冰晶蛾','mirrormoth','insect','caster',['fire'],37,''],['c','N','雪原巨人','frostgiant','humanoid','brute',['fire'],38,''],
     ['k','E','暴風雪狼王','blizzardwolf','beast','brute',['fire'],38,'enrage'],['j','S','極光冰精','icesprite','elemental','caster',['fire'],39,'veil'],['m','B','極光守護靈','stormsprite','elemental','caster',['fire'],39,'ward']],
  set:['SET24','極光套裝',40,'爆擊+3百分點','爆傷+8百分點','連擊後下次傷害+8%'],mats:['極光狐毛','冰晶鱗粉','巨人冰牙','雪狼王鬃','極光碎片','守護靈之心']},
 {r:4,L:'e',n:'失落兵工廠',lo:46,hi:49,need:'zwecm',z:'Z05',f:'knight',feat:'岔路：氣象院造機兵的地下工廠',npc:'氣象院技師琳',
  m:[['a','N','鐵傀儡','rustguard','construct','tank',['thunder'],46,''],['b','N','齒輪蜘蛛','orebeetle','insect','swift',['thunder'],47,''],['c','N','蒸汽騎士','cursearmor','construct','brute',['thunder'],48,''],
     ['k','E','失控機兵','weathergolem','construct','brute',['thunder'],48,'iron'],['j','S','黃金齒輪蟲','orebeetle','insect','tank',['thunder'],49,'plate'],['m','B','兵工廠核心','crystalgolem','construct','caster',['thunder'],49,'ward']],
  set:['SET25','兵工套裝',50,'物攻+4%','爆擊+3百分點','HP低於30%增傷8%'],mats:['傀儡齒輪','蜘蛛鋼腳','騎士蒸汽閥','機兵核心片','黃金齒輪','核心晶片']},
 {r:5,L:'f',n:'斷橋水道',lo:56,hi:59,need:'zwfcm',z:'Z06',f:'ash',feat:'岔路：黑騎士之橋底下的舊水道，逃兵和水鬼都躲在這裡',npc:'逃兵老兵雷諾',
  m:[['a','N','水道水鬼','waterwraith','undead','caster',['fire'],56,''],['b','N','重盾逃兵','shieldbandit','humanoid','tank',['thunder'],57,''],['c','N','斷橋黑騎','darkknight','humanoid','brute',['thunder'],58,''],
     ['k','E','收費隊長','tollcaptain','humanoid','brute',['ice'],58,'iron'],['j','S','金幣燈魂','lampghost','undead','caster',['fire'],59,'veil'],['m','B','黑水船長','deserter','undead','brute',['fire'],59,'undying']],
  set:['SET26','水道套裝',60,'幸運+4','爆傷+8百分點','迴避後下次攻擊增傷8%'],mats:['水鬼淚','逃兵盾片','黑騎鎖甲','隊長徽章','燈魂金幣','船長羅盤']},
 {r:6,L:'g',n:'禁閉藏書塔',lo:66,hi:69,need:'zwgcm',z:'Z07',f:'knight',feat:'岔路：書庫裡被封起來的高塔，禁書會自己飛',npc:'見習抄寫員米娜',
  m:[['a','N','禁書蟲','bookworm','insect','swift',['fire'],66,''],['b','N','濺墨史萊姆','inkslime','slime','tank',['thunder'],67,''],['c','N','咒文書頁','pagewraith','undead','caster',['fire'],68,''],
     ['k','E','封印守衛','sealguard','construct','tank',['thunder'],68,'ward'],['j','S','銀鏡蛾','mirrormoth','insect','caster',['fire'],69,'veil'],['m','B','禁書魔導師','ghostmage','undead','caster',['fire'],69,'veil']],
  set:['SET27','書塔套裝',70,'智力+4','省魔+3百分點','魔法爆擊後回MP2%，冷卻2次自身行動'],mats:['蛀蝕書角','墨汁核','咒文殘頁','封印蠟','銀鏡鱗粉','禁書封面']},
 {r:7,L:'h',n:'龍蛋孵化地',lo:76,hi:79,need:'zwhcm',z:'Z08',f:'grove',feat:'岔路：火山口旁的溫暖巢地，幼龍在這裡破殼',npc:'龍語者諾雅',
  m:[['a','N','破殼幼龍','dragonling','dragon','swift',['ice'],76,''],['b','N','巡巢飛龍','wyvern','dragon','swift',['ice'],77,''],['c','N','岩甲護巢龍','rockdrake','dragon','tank',['ice'],78,''],
     ['k','E','暴躁母飛龍','wyvern','dragon','brute',['ice'],78,'enrage'],['j','S','金鱗幼龍','dragonling','dragon','swift',['ice'],79,'plate'],['m','B','熔岩母龍','icedragon','dragon','caster',['ice'],79,'swell']],
  set:['SET28','龍巢套裝',80,'力量+4','爆擊+3百分點','HP低於30%增傷8%'],mats:['龍蛋殼','飛龍翼膜','護巢龍甲','母飛龍爪','金鱗片','母龍心火']},
 {r:8,L:'i',n:'虛空回廊',lo:86,hi:89,need:'zwicm',z:'Z09',f:'ash',feat:'岔路：裂谷裡通往虛空的長廊，空間會扭曲',npc:'灰冠叛徒薩爾',
  m:[['a','N','回廊影犬','voidhound','demon','swift',['fire'],86,''],['b','N','虛空小鬼','impling','demon','caster',['fire'],87,''],['c','N','扭曲怨靈','voidwraith','demon','caster',['fire'],88,''],
     ['k','E','回廊魔將','demon','demon','brute',['fire'],88,'iron'],['j','S','漆黑魔眼','abysseye','demon','caster',['fire'],89,'veil'],['m','B','虛空看門者','gatewarden','demon','tank',['fire'],89,'ward']],
  set:['SET29','虛空套裝',90,'魔攻+4%','爆傷+8百分點','對中毒敵人增傷8%'],mats:['影犬牙','小鬼角','怨靈殘響','魔將角盔','漆黑晶體','看門者之鑰']},
 {r:9,L:'j',n:'英雄墓園',lo:96,hi:99,need:'zwjcm',z:'Z10',f:'guild',feat:'岔路：七英雄長眠的墓園，守墓者至今沒有離開',npc:'守墓少女艾莉絲',
  m:[['a','N','墓園騎士','castleknight','undead','tank',['fire'],96,''],['b','N','守墓石像鬼','gargoyle','construct','swift',['thunder'],97,''],['c','N','英雄幽影','phantom','undead','caster',['fire'],98,''],
     ['k','E','血誓騎士','bloodknight','undead','brute',['fire'],98,'undying'],['j','S','長明燈魂','lampghost','undead','caster',['fire'],99,'veil'],['m','B','第七英雄的守墓人','darkknight','undead','brute',['fire'],99,'grudge']],
  set:['SET30','墓園套裝',100,'HP+5%','治療+5%','HP低於30%護盾10%，每場一次'],mats:['騎士殘甲','石像鬼翼','幽影殘光','血誓紋章','長明燈芯','守墓人鑰匙']}];
const hue=[0,60,120,200,280,320];
for(const R of RG){const pre='zw'+R.L+'h';
  V6.AREA3.push({id:'A'+String(R.r+1).padStart(2,'0')+'7',r:R.r,a:7,n:R.n,lo:R.lo,hi:R.hi,feat:R.feat,boss:pre+'m',hidden:'',need:R.need,branch:1});
  R.m.forEach(([s,k,n,art,race,ty,el,lv,mech],i)=>{const id=pre+s;V6.MOB3.push({id,r:R.r,a:7,k,n,art,race,ty,el,lv,mech,f:`hue-rotate(${hue[i]}deg) saturate(1.2) brightness(${k==='S'?'1.05) drop-shadow(0 0 4px gold':'0.95'})`,d:k==='B'?'岔路首領':k==='S'?'稀有：重生很久，掉落較好':''});
    V6.MAT3.push({id:'P'+id,mob:id,n:n+'的'+R.mats[i],r:R.r,a:7,k,cls:k==='B'?0:k==='N'?2:1,lv,val:k==='B'?8:k==='N'?1:3,sell:k==='B'?48+R.r*40:k==='N'?2+R.r*3:12+R.r*10})});
  const qp='Q4'+R.r+'7',N=R.m[0],B=R.m[5],E=R.m[3];
  V6.QUEST3.push({id:qp+'0',z:R.z,r:R.r,a:7,n:`${R.n}：清剿${N[2]}`,t:'km',tgt:pre+'a',c:10,cond:`${R.npc}：「岔路上的${N[2]}越來越多了。」——擊敗 ${N[2]}×10`,rw:'EXP基準×6、金幣×6、聲望'+R.f+'+10',rep:'可重接；無每日限制',f:R.f,npc:R.npc,story:`岔路上的${N[2]}越來越多了。`},
    {id:qp+'1',z:R.z,r:R.r,a:7,n:`${R.n}：收集${R.m[1][2]}的${R.mats[1]}`,t:'it',tgt:'P'+pre+'b',c:6,cond:`${R.npc}：「我需要${R.m[1][2]}的${R.mats[1]}，幫我帶回來。」——交出 ${R.m[1][2]}的${R.mats[1]}×6`,rw:'EXP基準×5、金幣×10、聲望'+R.f+'+12',rep:'可重接；無每日限制',f:R.f,npc:R.npc,story:`我需要${R.m[1][2]}的${R.mats[1]}，幫我帶回來。`},
    {id:qp+'2',z:R.z,r:R.r,a:7,n:`${R.n}：討伐${E[2]}`,t:'km',tgt:pre+'k',c:1,cond:`${R.npc}：「那隻${E[2]}擋住了路。」——擊敗 精英 ${E[2]}×1`,rw:'EXP基準×10、金幣×12、魔晶2、聲望'+R.f+'+20、稀有裝備1',rep:'可重接；無每日限制',f:R.f,npc:R.npc,story:`那隻${E[2]}擋住了路。`},
    {id:qp+'3',z:R.z,r:R.r,a:7,n:`${R.n}：${B[2]}`,t:'km',tgt:pre+'m',c:1,cond:`${R.npc}：「岔路的盡頭，${B[2]}在等著。」——擊敗 岔路首領 ${B[2]}`,rw:'EXP基準×30、金幣×30、首領印記2、聲望'+R.f+'+60',rep:'一次性',f:R.f,npc:R.npc,story:`岔路的盡頭，${B[2]}在等著。`});
  const [sid,sn,slv,s2,s3,s4]=R.set;V6.SET.push({id:sid,n:sn,lv:slv,s2,s3,s4,src:R.n+'（岔路）的精英、稀有、首領',sty:({SET21:'EVADE',SET22:'MANA',SET23:'GUARD',SET24:'COMBO',SET25:'BLOOD',SET26:'EVADE',SET27:'MANA',SET28:'BLOOD',SET29:'POISON',SET30:'GUARD'})[sid]||''});
  /* 岔路套裝：頭、身、腳、項鍊、戒指（套裝 4 件效果），等級＝地區上限，下一個地區就會被新的掉落取代 */
  const sk=[['H_HEAVY','頭盔'],['B_LIGHT','皮甲'],['F_CLOTH','鞋'],['NECK','項鍊'],['RING','戒指']],src=[pre+'k',pre+'j',pre+'m',pre+'m',pre+'j'],srcRace=[E[4],R.m[4][4],B[4],B[4],R.m[4][4]];
  sk.forEach(([k,nm],i)=>V6.NAMED3.push({fx:i===3?{t:'boss',v:8+R.r,txt:`對首領傷害 +${8+R.r}%`}:{t:i%2?'res':'vs',race:srcRace[i],v:10+R.r,txt:i%2?`受到${({beast:'野獸',insect:'昆蟲',dragon:'龍族',plant:'植物',flyer:'飛行',construct:'構造體',elemental:'元素',undead:'不死',humanoid:'人形',slime:'史萊姆'})[srcRace[i]]||'魔物'}的傷害 -${10+R.r}%`:`對${({beast:'野獸',insect:'昆蟲',dragon:'龍族',plant:'植物',flyer:'飛行',construct:'構造體',elemental:'元素',undead:'不死',humanoid:'人形',slime:'史萊姆'})[srcRace[i]]||'魔物'}傷害 +${10+R.r}%`},
    id:'N4'+R.r+'7'+i,n:sn.replace('套裝','')+nm,k,lv:slv,r:3,set:sid,my:0,src:src[i]}))}
}catch(e){console.error('map304',e)}})();
