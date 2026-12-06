/* 3.2.9 寵物互動：摸摸、陪玩、親密度與經驗加成。用法：node tools/test_v329_pet.cjs . */
const path=require('path');const {load}=require(path.join(__dirname,'test_v245_server.cjs'));
(async()=>{const W=await load();const r=W.eval(`(()=>{const checks=[],ok=(c,m)=>{if(!c)throw new Error(m);checks.push(m)};
AUTH.newChar('p','swordsman','m','pt1',Date.parse('2026-12-04T04:00:00Z'));AUTH.on=false;STORY=null;RUN=null;B=null;const id=PETS36[0].id;S.pets36={[id]:{x:100}};openM('pet37');PTAB37='pets';PSEL37=id;
ok(pvPets37().includes('petPat37')&&pvPets37().includes('petPlay37'),'interaction panel');ACT.petPat37(id);ok(pAf37(id)===5,'pat +5');ACT.petPat37(id);ok(pAf37(id)===5,'once a day');
const w=PTOY37[pWant37(id)].k;ACT.petPlay37(id+'|'+w);ok(pAf37(id)===20,'right toy +15');ACT.petPlay37(id+'|'+w);ok(pAf37(id)===20,'play once a day');
ok(pvPets37().includes('❤️'),'hearts shown');ok(AUTH_TOWNECO.test('petPat37')&&AUTH_TOWNECO.test('petPlay37'),'gate');
return checks})()`);console.log(JSON.stringify({passed:r.length,checks:r}));process.exit(0)})().catch(e=>{console.error(e.message);process.exit(1)});
