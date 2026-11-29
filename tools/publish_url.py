"""零預算部署輔助：把免費 Cloudflare 快速通道網址寫進 rank.json，並推送到 GitHub Pages。
用法：
  python tools/publish_url.py https://xxxx.trycloudflare.com        # 指定網址
  python tools/publish_url.py --log cloudflared.log                  # 從 cloudflared 輸出抓網址
加上 --no-push 只改檔不推送。快速通道每次重啟網址會變，重啟後執行一次即可。"""
import json, os, re, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def main(a):
    url = None
    if '--log' in a:
        txt = open(a[a.index('--log') + 1], encoding='utf-8', errors='ignore').read()
        m = re.findall(r'https://[a-z0-9-]+\.trycloudflare\.com', txt)
        url = m[-1] if m else None
    else:
        url = next((x for x in a if x.startswith('https://')), None)
    if not url or not re.fullmatch(r'https://[A-Za-z0-9.-]+', url.rstrip('/')):
        sys.exit('找不到有效網址')
    p = os.path.join(ROOT, 'rank.json')
    old = json.load(open(p, encoding='utf-8')).get('url') if os.path.exists(p) else None
    if old == url.rstrip('/'):
        print('網址未變更'); return
    json.dump({'url': url.rstrip('/')}, open(p, 'w', encoding='utf-8'))
    print('rank.json →', url)
    if '--no-push' not in a:
        subprocess.run(['git', '-C', ROOT, 'add', 'rank.json'], check=True)
        subprocess.run(['git', '-C', ROOT, 'commit', '-m', 'update server url'], check=True)
        subprocess.run(['git', '-C', ROOT, 'push'], check=True)
if __name__ == '__main__':
    main(sys.argv[1:])
