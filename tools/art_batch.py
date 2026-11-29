"""美術批次工具（art2）：裁切置中、透明背景檢查、轉 WebP。不覆蓋既有檔案，除非加 --force。
用法：
  python3 tools/art_batch.py check  <資料夾或檔案...>            檢查尺寸、透明背景、四邊是否有不透明殘邊
  python3 tools/art_batch.py convert <輸入資料夾> <輸出資料夾> --size 640 [--force]
        PNG/JPG/WebP → 依不透明範圍裁切、等比縮放置中到 size×size 透明畫布、存 WebP（quality 90, alpha_quality 100）
  python3 tools/art_batch.py list <prompts.jsonl>                列出尚未產出的檔案（依 out 欄位）
"""
import json, os, sys
from PIL import Image
def files(args):
    for a in args:
        if os.path.isdir(a):
            for f in sorted(os.listdir(a)):
                if f.lower().endswith(('.png', '.webp', '.jpg', '.jpeg')): yield os.path.join(a, f)
        else: yield a
def check(p):
    im = Image.open(p); w, h = im.size; probs = []
    if im.mode not in ('RGBA', 'LA'): probs.append('無透明通道')
    else:
        a = im.getchannel('A'); lo = a.getextrema()[0]
        if lo == 255: probs.append('背景不透明')
        edge = max(a.crop((0, 0, w, 1)).getextrema()[1], a.crop((0, h - 1, w, h)).getextrema()[1], a.crop((0, 0, 1, h)).getextrema()[1], a.crop((w - 1, 0, w, h)).getextrema()[1])
        if edge > 16: probs.append('邊緣有不透明像素（可能被裁切或有底色）')
    return w, h, probs
def convert(src, dst, size, force):
    os.makedirs(dst, exist_ok=True)
    for p in files([src]):
        out = os.path.join(dst, os.path.splitext(os.path.basename(p))[0] + '.webp')
        if os.path.exists(out) and not force: print('skip（已存在）', out); continue
        im = Image.open(p).convert('RGBA'); bb = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox() or (0, 0, *im.size)
        im = im.crop(bb); pad = int(size * .04); s = (size - pad * 2) / max(im.size)
        im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
        cv = Image.new('RGBA', (size, size), (0, 0, 0, 0)); cv.paste(im, ((size - im.width) // 2, (size - im.height) // 2), im)
        cv.save(out, 'WEBP', quality=90, alpha_quality=100, method=6); w, h, pr = check(out); print('ok', out, w, h, pr or '')
if __name__ == '__main__':
    a = sys.argv[1:]
    if not a: print(__doc__); sys.exit(0)
    if a[0] == 'check':
        bad = 0
        for p in files(a[1:]):
            w, h, pr = check(p); bad += bool(pr); print(('NG ' if pr else 'OK ') + p, '%dx%d' % (w, h), '；'.join(pr))
        print('問題檔案', bad)
    elif a[0] == 'convert':
        size = int(a[a.index('--size') + 1]) if '--size' in a else 640
        convert(a[1], a[2], size, '--force' in a)
    elif a[0] == 'list':
        todo = [j for j in map(json.loads, open(a[1], encoding='utf-8')) if not os.path.exists(j['out'])]
        for j in todo: print(j['out'], j['size'])
        print('待產出', len(todo))
