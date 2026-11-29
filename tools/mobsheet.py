# 網頁 GPT 的 2×2 怪物動作圖 → mob_<id>_a1 / _a2 / _lose / (_a3)，640×640 透明、同比例、腳底對齊
# 用法：python3 tools/mobsheet.py <id> <來源 png> [boss]
import sys,os,json
from PIL import Image
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from artproc import unbg,ART
def run(mid,src,boss):
    im=Image.open(src).convert('RGB');W,H=im.size;hw,hh=W//2,H//2
    names=['a1','a2','lose']+(['a3'] if boss else [])
    boxes=[(0,0),(hw,0),(0,hh),(hw,hh)]
    q=[]
    for n,(x,y) in zip(names,boxes):
        c=unbg(im.crop((x,y,x+hw,y+hh)));bb=c.getbbox()
        if not bb:continue
        q.append((n,c.crop(bb)))
    mw=max(c.width for _,c in q);mh=max(c.height for _,c in q);s=min(580/mw,595/mh)
    out=[]
    for n,c in q:
        c=c.resize((max(1,round(c.width*s)),max(1,round(c.height*s))),Image.LANCZOS)
        cv=Image.new('RGBA',(640,640),(0,0,0,0));cv.paste(c,(320-c.width//2,618-c.height),c)
        k=f'mob_{mid}_{n}';cv.save(os.path.join(ART,k+'.webp'),'WEBP',quality=88,method=6);out.append(k)
    lp=os.path.join(ART,'list.json');L=json.load(open(lp))
    for k in out:
        if k not in L:L.append(k)
    json.dump(sorted(L),open(lp,'w'),ensure_ascii=False,separators=(',',':'))
    print(mid,out)
if __name__=='__main__':run(sys.argv[1],sys.argv[2],len(sys.argv)>3)
