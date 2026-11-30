/* v24.4 首領裝備製作：jsdom 單元測試。用法：node tests/bosscraft244_unit.js（需根目錄 _jsdom.js） */
require('../_jsdom.js')().then(({W,errs})=>{
const R=W.eval(`(function(){const out=[];const T=(n,ok,x)=>out.push([ok?'PASS':'FAIL',n,ok?'':JSON.stringify(x)]);
ACT.pickSex('m');ACT.pickCls('swordsman');document.querySelector('#nm').value='T';ACT.start();try{STORY=null}catch(e){}
const open=n=>{S.cleared={};for(let i=0;i<n;i++)S.cleared[i]=1};
const give=()=>{S.items={};for(let z=0;z<10;z++)for(const k of [1,4,6])S.items[matId(z,k)]=500;S.gold=1e9};
const snap=()=>JSON.stringify([S.items,S.gold,S.gear.length,(S.gbox||[]).length,S.uid]);
const ks=craftKs6(),k0=ks[0];
T('動作存在',typeof ACT.bcraft6==='function'&&typeof ACT.smBl==='function');
T('權重：普通、精良為 0，合計 100',BCW6[0]===0&&BCW6[1]===0&&Math.abs(BCW6.reduce((a,b)=>a+b,0)-100)<1e-9,BCW6);
T('權重：傳說、神話不高於首領掉落表',BCW6[4]<=V6.DROP[2].r[4]&&BCW6[5]<=V6.DROP[2].r[5],BCW6);
T('首領掉落表＝V6.DROP[2]',V6.DROP[2].k==='首領'&&JSON.stringify(V6.DROP[2].r)==='[5,25,40,23,6.5,0.5]',V6.DROP[2]);
// 合法製作：各區、各類型
for(const lv of [10,14,35,50,100]){S.lv=lv;open(10);give();S.gear=[];SMBL=null;
  for(const k of ks){for(const L of [...new Set([lv,Math.max(1,zoneOf(lv)*10+1),Math.max(1,lv-10),1])]){if(!(L>=1&&L<=lv))continue;const c=bcCost6(k,L),z=zoneOf(L),s0={m:S.items[c.mark],o:S.items[c.ore],b:S.items[c.beast],g:S.gold,n:S.gear.length};
    ACT.bcraft6(k+'|'+L);const g=S.gear[S.gear.length-1];
    /* 金幣：圖鑑首次登錄等既有系統可能同時發一次性獎勵，這裡容許多出；精確扣款由下方「資源剛好足夠」驗證 */T('Lv'+lv+' 製作 '+k+' Lv'+L,S.gear.length===s0.n+1&&g.k===k&&g.lv===L&&g.r>=2&&g.p===0&&!g.bind&&!g.st&&!g.lock&&g.craft8===1&&S.items[c.mark]===s0.m-10&&S.items[c.ore]===s0.o-8&&S.items[c.beast]===s0.b-4&&S.gold>=s0.g-c.g&&S.gold<=s0.g-c.g+2000&&c.mark===matId(z,6)&&c.ore===matId(z,1)&&c.beast===matId(z,4)&&c.g===Math.round(basePrice(L)*slotPm(k)*1.5)&&g.id===tplId(k,L),[g&&[g.k,g.lv,g.r,g.p],c])}}}
// 成品結構：詞條數、孔數、神話效果、套裝只出現在防具飾品且屬於該區
S.lv=100;open(10);{let bad=[],cnt=[0,0,0,0,0,0],setN=0,setElig=0;const M=30000;for(let i=0;i<M;i++){S.gear=[];S.items[matId(4,6)]=10;S.items[matId(4,1)]=8;S.items[matId(4,4)]=4;S.gold=1e9;const k=ks[i%ks.length];ACT.bcraft6(k+'|45');const g=S.gear[0];if(!g){bad.push('none');break}cnt[g.r]++;
    const na=(RAR[g.r].a||0)+(V6.EQ[k].occ===2?1:0),ns=g.r>=4?2:1,el=slotsOfType(k).some(s=>SETSL.has(s));if(el)setElig++;if(g.set)setN++;
    if((g.af||[]).length!==na||(g.sock||[]).length!==ns||(g.r>=5)!==!!g.my||(g.set&&(!el||!zoneSets(4).includes(g.set)))||g.sock.some(Boolean)||g.p!==0)bad.push([k,g.r,(g.af||[]).length,na,g.sock,g.my,g.set])}
  T('成品結構合法（詞條、孔、神話、套裝）',!bad.length,bad.slice(0,3));
  const tw=BCW6.reduce((a,b)=>a+b,0),p=cnt.map(c=>c/M),e=BCW6.map(w=>w/tw);
  T('品質全部稀有以上',cnt[0]===0&&cnt[1]===0,cnt);
  T('品質比例接近權重（3 萬次）',Math.abs(p[2]-e[2])<.012&&Math.abs(p[3]-e[3])<.012&&Math.abs(p[4]-e[4])<.005&&Math.abs(p[5]-e[5])<.0025,[p,e]);
  T('套裝比例約 20%（防具飾品）',Math.abs(setN/setElig-.2)<.02,[setN,setElig]);
  out.push(['INFO','抽樣分布',JSON.stringify(cnt)])}
// 偽造
S.lv=14;open(1);give();S.gear=[];
const rej=(n,v)=>{const s=snap();let th=null;try{ACT.bcraft6(v)}catch(e){th=String(e)}T('拒絕：'+n+' '+JSON.stringify(v),snap()===s&&!th,[th])};
rej('超過角色等級',k0+'|15');rej('超過角色等級（同區）',k0+'|20');rej('等級 0',k0+'|0');rej('負數',k0+'|-3');rej('小數',k0+'|10.5');rej('非數字',k0+'|abc');rej('科學記號',k0+'|1e1');rej('前導零',k0+'|010');rej('空等級',k0+'|');rej('只有類型',k0);rej('多一段',k0+'|10|1');rej('空值','');rej('null',null);rej('undefined',undefined);rej('數字型別',10);rej('物件',{});rej('超大',k0+'|1000');rej('空白',k0+'| 10');
rej('不存在類型','ZZZ|10');rej('原型鍵','__proto__|10');rej('constructor','constructor|10');rej('toString','toString|10');
{const other=Object.keys(V6.EQ).filter(x=>!ks.includes(x)&&!EQMIN6[x]);for(const o of other.slice(0,6))rej('他職類型',o+'|10')}
for(const k of ['AXE','DAGGER','WAND','BOOK','MACE']){S.lv=50;open(10);give();rej('未轉職專屬武器',k+'|50');rej('未轉職專屬武器',k+'|30')}
// 區域未解鎖：Lv.14 沒通關草原 → 森林（Lv.11～14）不可
S.lv=14;open(0);give();S.gear=[];rej('未解鎖區域（森林）',k0+'|14');rej('未解鎖區域（森林）',k0+'|11');
{const n=S.gear.length;ACT.bcraft6(k0+'|10');T('未解鎖森林時仍可用草原素材',S.gear.length===n+1&&S.gear[n].lv===10)}
open(1);{const n=S.gear.length;ACT.bcraft6(k0+'|14');T('通關草原後可製作森林 Lv.14',S.gear.length===n+1&&S.gear[n].lv===14&&zoneOf(14)===1)}
// 等級必須在素材區域內：扣的是該等級所屬區域的素材
S.lv=35;open(10);S.items={};S.gold=1e9;S.gear=[];S.items[matId(2,6)]=10;S.items[matId(2,1)]=8;S.items[matId(2,4)]=4;
rej('持有礦坑素材但要求霜雪等級',k0+'|31');rej('持有礦坑素材但要求森林等級',k0+'|20');
{ACT.bcraft6(k0+'|30');T('礦坑素材只能做 Lv.21～30',S.gear.length===1&&S.gear[0].lv===30&&!S.items[matId(2,6)])}
// 資源不足：各缺一項
S.lv=10;open(1);for(const miss of ['mark','ore','beast','gold']){give();S.gear=[];const c=bcCost6(k0,10);if(miss==='gold')S.gold=c.g-1;else S.items[c[miss]]=BCN6[miss]-1;rej('資源不足 '+miss,k0+'|10')}
{give();const c=bcCost6(k0,10);S.items[c.mark]=10;S.items[c.ore]=8;S.items[c.beast]=4;S.gold=c.g;S.gear=[];ACT.bcraft6(k0+'|10');T('資源剛好足夠：成功且歸零',S.gear.length===1&&S.gold===0&&!S.items[c.mark]&&!S.items[c.ore]&&!S.items[c.beast],[S.gold,S.items])}
// 背包已滿
give();S.gear=[];for(let i=0;i<100;i++)S.gear.push(genGear(k0,1,0));rej('背包已滿',k0+'|10');T('背包已滿不進暫存箱',!(S.gbox||[]).length);S.gear=[];
// 冒險中
give();S.gear=[];RUN={area:0,step:0,nodes:['battle'],loot:{gold:0,exp:0,items:[]},view:{type:'res'}};rej('冒險中',k0+'|10');RUN=null;
// 轉職後專屬武器：Lv.29 不可、Lv.30 可
{const ak=Object.keys(ADV).find(a=>{S.adv=a;return craftKs6().some(x=>EQMIN6[x])});if(ak){S.adv=ak;const xk=craftKs6().find(x=>EQMIN6[x]);S.lv=29;open(10);give();S.gear=[];rej('Lv.29 專屬武器（角色 Lv.29）',xk+'|29');S.lv=50;rej('Lv.29 專屬武器（角色 Lv.50）',xk+'|29');rej('Lv.21 專屬武器',xk+'|21');rej('Lv.1 專屬武器',xk+'|1');
  ACT.bcraft6(xk+'|30');T('轉職後 Lv.30 專屬武器可製作 '+xk,S.gear.length===1&&S.gear[0].k===xk&&S.gear[0].lv===30);
  SMTAB='bcraft';SMCK=xk;SMBL=25;MODAL={k:'smith'};drawModal();const h=document.querySelector('#modal').innerHTML;const m=/data-a="bcraft6" data-v="([A-Z_]+)\\|(\\d+)"/.exec(h);T('介面不提供 Lv.30 以下的專屬武器按鈕',m&&m[1]===xk&&+m[2]>=30&&!/data-a="smBl" data-v="(1?\\d|2\\d)"/.test(h),m&&m[0]);
  for(const k of Object.keys(EQMIN6))for(let L=1;L<30;L++){const n=S.gear.length;ACT.bcraft6(k+'|'+L);if(S.gear.length!==n){T('低於 Lv.30 專屬武器生成 '+k+L,false);break}}
  T('有效模板 2055 不變',Object.keys(V6.EQ).reduce((a,k)=>{let c=0;for(let L=1;L<=100;L++)if(eqGenOk6(k,L))c++;return a+c},0)===2055)}else T('找不到進階職業',false);S.adv=null;MODAL=null}
// 訂單標記、強化、首領印記不變
S.lv=10;open(1);give();S.gear=[];ACT.bcraft6(k0+'|10');T('成品標記 craft8（不可交每週訂單）',S.gear[0]&&S.gear[0].craft8===1);
T('首領印記仍是原道具',ITEMS[matId(0,6)]&&ITEMS[matId(0,6)].sell===30);
// 介面
S.lv=14;open(1);S.items={};S.items[matId(1,6)]=3;S.gold=100;S.gear=[];SMTAB='bcraft';SMCK=k0;SMBL=null;MODAL={k:'smith'};let h='';try{drawModal();h=document.querySelector('#modal').innerHTML}catch(e){h='ERR '+e}
T('介面：分頁按鈕',/data-a="smTab" data-v="bcraft"/.test(h));
T('介面：需要／持有／缺少／來源',/需要 10・持有 3・<b[^>]*>缺少 7/.test(h)&&/需要 8・持有 0/.test(h)&&/需要 4・持有 0/.test(h)&&/來源：/.test(h)&&/金幣：需要 \\d+ G・持有 100 G/.test(h),h.slice(0,200));
T('介面：品質機率為真實權重',h.includes('稀有 61.5%')&&h.includes('史詩 35%')&&h.includes('傳說 3.25%')&&h.includes('神話 0.25%')&&!/普通 \\d|精良 \\d/.test(h.slice(h.indexOf('品質機率'),h.indexOf('品質機率')+80)),h.slice(h.indexOf('品質機率'),h.indexOf('品質機率')+90));
{const m=/data-a="bcraft6" data-v="([A-Z_]+\\|\\d+)"( disabled)?/.exec(h);T('介面：素材不足時按鈕 disabled 且帶完整參數',m&&m[2]&&m[1]===k0+'|14',m&&m[0]);T('介面：預設選有印記的最高區',m&&m[1].endsWith('|14'))}
give();drawModal();h=document.querySelector('#modal').innerHTML;{const m=/data-a="bcraft6" data-v="([A-Z_]+\\|\\d+)"( disabled)?/.exec(h);T('介面：素材足夠時按鈕可按',m&&!m[2],m&&m[0]);
 ACT.smBl(10);h=document.querySelector('#modal').innerHTML;T('介面：切到草原 Lv.10',/data-a="bcraft6" data-v="[A-Z_]+\\|10"/.test(h)&&/微風草原可選 Lv.1～10/.test(h),h.slice(0,100));
 ACT.smBl(99);h=document.querySelector('#modal').innerHTML;T('介面：偽造等級選擇 99 回到合法值',/data-a="bcraft6" data-v="[A-Z_]+\\|(14|10)"/.test(h));
 ACT.smBl('abc');h=document.querySelector('#modal').innerHTML;T('介面：非數字等級選擇不壞',/data-a="bcraft6" data-v="[A-Z_]+\\|\\d+"/.test(h));
 open(0);SMBL=14;drawModal();h=document.querySelector('#modal').innerHTML;T('介面：未解鎖區域不提供按鈕',!/data-a="bcraft6" data-v="[A-Z_]+\\|1[1-4]"(?! disabled)/.test(h)&&/data-a="bcraft6" data-v="[A-Z_]+\\|10"/.test(h),(/data-a="bcraft6"[^>]*/.exec(h)||[])[0])}
// 一般製作未受影響
S.lv=10;open(1);S.items={};S.items[matId(0,1)]=4;S.items[matId(0,4)]=2;S.gold=1e6;S.gear=[];ACT.craft6(k0+'|10');T('一般製作仍正常',S.gear.length===1&&S.gear[0].lv===10);
return out})()`);
let f=0,n=0;for(const r of R){if(r[0]==='INFO'){console.log(r.join(' '));continue}n++;if(r[0]!=='PASS'){f++;console.log(r.join(' '))}}console.log('bosscraft244_unit',(n-f)+'/'+n,'errs',errs.length,errs.slice(0,2));process.exit(f||errs.length?1:0);
});
