"""本機私人封測（可經免費 Cloudflare 通道給其他電腦連線）：同一個網址同時提供遊戲網頁與 API（/api/* 轉送到本機封測伺服器 127.0.0.1:8788）。
網頁與 API 同源，瀏覽器不需要跨來源連線（避免 CORS／本機網路限制）。只聽 127.0.0.1。
用法：python tools/beta_proxy.py <遊戲資料夾> [埠號=8765] [API埠號=8788]"""
import http.client, http.server, os, sys, functools
ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8765
API = int(sys.argv[3]) if len(sys.argv) > 3 else 8788
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self):
        if not self.path.startswith('/api/'):
            self.send_header('Cache-Control', 'no-cache')
        super().end_headers()
    def _proxy(self):
        n = int(self.headers.get('Content-Length') or 0); body = self.rfile.read(n) if n else None
        hd = {k: v for k, v in self.headers.items() if k.lower() in ('content-type', 'origin', 'accept', 'cf-connecting-ip')}   # 經免費 Cloudflare 通道時保留玩家來源 IP（限流用）
        try:
            c = http.client.HTTPConnection('127.0.0.1', API, timeout=120)
            c.request(self.command, self.path, body, hd); r = c.getresponse(); data = r.read()
        except Exception as e:
            data = ('{"error":"beta api offline: %s"}' % str(e)[:80]).encode(); self.send_response(502)
            self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(data))); super().end_headers(); self.wfile.write(data); return
        self.send_response(r.status)
        for k, v in r.getheaders():
            if k.lower() in ('content-type', 'access-control-allow-origin', 'access-control-allow-methods', 'access-control-allow-headers', 'vary'):
                self.send_header(k, v)
        self.send_header('Content-Length', str(len(data))); super().end_headers(); self.wfile.write(data)
    def do_GET(self):
        if self.path.startswith('/api/'): return self._proxy()
        return super().do_GET()
    def do_POST(self):
        if self.path.startswith('/api/'): return self._proxy()
        self.send_error(405)
    def do_OPTIONS(self):
        if self.path.startswith('/api/'): return self._proxy()
        self.send_error(405)
if __name__ == '__main__':
    s = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), functools.partial(H, directory=ROOT))
    print('beta proxy http://127.0.0.1:%d -> api 127.0.0.1:%d, root %s' % (PORT, API, ROOT), flush=True)
    s.serve_forever()
