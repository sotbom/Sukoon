"""The tool's screen: a small web page that only this computer can open (127.0.0.1), with a key that changes every time."""
import base64, json, re, secrets, threading, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import numpy as np, cv2
import card_train as T

APP = T.HERE / 'app' if (T.HERE / 'app').exists() else T.HERE.parent.parent / 'www' / 'js'      # the reader is the app's own code
READER = T.HERE / 'reader'
TYPES = {'.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.html': 'text/html; charset=utf-8', '.onnx': 'application/octet-stream'}

def serve(root, port, browser=True):
    key = secrets.token_urlsafe(18); now = {'train': None, 'text': '', 'card': {}}; lock = threading.Lock()
    def picture(name):
        p = (root / 'pictures' / name).resolve()
        if name.startswith('try/'): p = (root / name).resolve()
        if not p.is_relative_to(root): raise ValueError('not here')
        pic = T.read(p)
        if pic is None: raise ValueError('This picture cannot be read.')
        return pic
    def small(pic):   # for the screen only
        k = min(1, 1600 / max(pic.shape[:2])); return 'data:image/jpeg;base64,' + base64.b64encode(cv2.imencode('.jpg', cv2.resize(pic, None, fx=k, fy=k, interpolation=cv2.INTER_AREA))[1]).decode()
    def show(name, **more):
        pic = picture(name); q = T.find_card(pic); h, w = pic.shape[:2]
        return {'name': name, 'photo': small(pic), 'corners': (T.upright(q) / [w, h]).tolist() if q is not None else None, **more}
    def state(_):
        all_, left, done = T.todo(root); r = root / 'model' / 'result.txt'
        return {'home': str(root), 'pictures': len(all_), 'left': len(left), 'cards': {k: len({v['card'] for v in done.values() if v and v['kind'] == k}) for k in T.KINDS}, 'training': now['train'], 'text': now['text'], 'result': r.read_text('utf8') if r.exists() else None, 'model': (root / 'model' / 'card-model.json').exists()}
    def next_(_):
        all_, left, _ = T.todo(root)
        return show(left[0][2], i=len(all_) - len(left) + 1, n=len(all_)) if left else {'name': None}
    def flat(b):
        pic = picture(b['name']); h, w = pic.shape[:2]; card = T.flat(pic, np.float32(b['corners']) * [w, h]); now['card'] = {'name': b['name'], 'pic': card}
        return {'card': 'data:image/png;base64,' + base64.b64encode(cv2.imencode('.png', card)[1]).decode(), 'faces': T.faces(card)}
    def mine(b):
        if now['card'].get('name') != b['name']: raise ValueError('Open this picture again.')
        if b['side'] not in T.SIDES: raise ValueError('Front or back?')
        return now['card']['pic']
    def keep(b): T.keep(root, b['name'], mine(b), b['side'], b['covers'], b['lines']); return {}
    def skip(b): done = T.load(root / 'prepared' / 'list.json', {}); done[b['name']] = None; T.save(root / 'prepared' / 'list.json', done); return {}
    def bring(b):   # pictures chosen in the page: they are copied into the folder, from this computer to this computer
        kind, card = b['kind'], int(b['card']); name = re.sub(r'[^\w.-]+', '_', Path(b['file']).name)
        if Path(name).suffix.lower() not in T.PICTURES: raise ValueError(f'{name}: only JPG or PNG pictures can be read.')
        if kind not in (*T.KINDS, 'try') or not 1 <= card <= 999: raise ValueError('Which card is it?')
        folder = root / 'try' if kind == 'try' else root / 'pictures' / kind / f'card-{card:02d}'; folder.mkdir(parents=True, exist_ok=True); p = folder / name; n = 2
        while p.exists() and kind != 'try': p = folder / f'{Path(name).stem}-{n}{Path(name).suffix}'; n += 1
        p.write_bytes(base64.b64decode(b['data'])); return show('try/' + name) if kind == 'try' else {}
    def judge(b):
        r = T.judge(root, mine(b), b['side'], b['covers'], b['lines']); (root / b['name']).unlink(missing_ok=True) if b['name'].startswith('try/') else None; return r
    def train(_):
        if now['train'] == 'busy': return {}
        now.update(train='busy', text='Starting')
        def work():
            try: T.train(root, tell=lambda t: now.update(text=t)); now.update(train='done', text='')
            except Exception as e: now.update(train='failed', text=f'{type(e).__name__}: {e}')
        threading.Thread(target=work, daemon=True).start(); return {}
    def forget(_): T.forget(root); return {}
    DO = {f.__name__.strip('_'): f for f in (state, next_, flat, keep, skip, bring, judge, train, forget)}

    class Page(BaseHTTPRequestHandler):
        def log_message(self, *_): pass
        def send(self, code, body, kind='application/json'):
            self.send_response(code); self.send_header('Content-Type', kind); self.send_header('Content-Length', str(len(body))); self.send_header('Cache-Control', 'no-store'); self.send_header('Referrer-Policy', 'no-referrer')
            # the page itself may talk to nobody but this tool
            self.send_header('Content-Security-Policy', "default-src 'none'; script-src 'self' blob: 'wasm-unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'self' blob: data:; form-action 'none'; frame-ancestors 'none'; base-uri 'none'"); self.end_headers(); self.wfile.write(body)
        def here(self): return self.headers.get('Host') == f'127.0.0.1:{server.server_port}'      # no other web site can pretend to be this page
        def do_GET(self):
            path = self.path.split('?')[0]
            if not self.here(): return self.send(403, b'')
            if path == '/': f = T.HERE / 'page.html'
            elif path == '/page.js': f = T.HERE / 'page.js'
            elif re.fullmatch(r'/app/[\w-]+\.js', path): f = APP / path[5:]
            elif re.fullmatch(r'/reader/[\w.-]+', path): f = READER / path[8:]
            else: return self.send(404, b'')
            self.send(200, f.read_bytes(), TYPES.get(f.suffix, 'application/octet-stream')) if f.is_file() else self.send(404, b'')
        def do_POST(self):
            if not self.here() or not secrets.compare_digest(self.headers.get('X-Key', ''), key): return self.send(403, b'{"error":"Open the tool again."}')
            try:
                body = json.loads(self.rfile.read(int(self.headers.get('Content-Length', 0))) or b'{}'); f = DO[self.path.removeprefix('/api/')]
                if f in (state, train): r = f(body)
                else:
                    with lock: r = f(body)
                self.send(200, json.dumps(r).encode())
            except (KeyError, ValueError, OSError) as e: self.send(400, json.dumps({'error': str(e)}).encode())
    server = ThreadingHTTPServer(('127.0.0.1', port), Page); url = f'http://127.0.0.1:{server.server_port}/#{key}'
    print(f'The tool is open at\n  {url}\nYour pictures are in\n  {root}\nKeep this window open. Close it when you are done.', flush=True)
    if browser: webbrowser.open(url)
    try: server.serve_forever()
    except KeyboardInterrupt: pass
