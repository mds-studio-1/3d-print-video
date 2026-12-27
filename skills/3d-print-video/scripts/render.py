#!/usr/bin/env python3
"""3D Print Video: turn a 3D-print model into promo videos. No window, no installs.

  render.py DIR init --model part.stl       start a project (or --demo for a sample vase)
  render.py DIR parts                       numbered parts, sizes and likely hinges, for products that move
  render.py DIR options palette font layout pictures with numbered choices, on the real model
  render.py DIR styles                      the film as "dynamic" and as "calm", two small videos to compare
  render.py DIR sound                       both sound styles as WAV, to listen to before choosing
  render.py DIR preview                     one picture of the finished video
  render.py DIR strip [--range 1 2]         frames at equal steps, to check the movement
  render.py DIR video                       MP4 files, covers and, if asked for, the website folder

Needs Python 3.8+ and Chrome, Edge, Brave or Chromium, which runs hidden and does the drawing
and encoding. Without one, add --visible to use the default browser for a few seconds.
"""
import argparse, json, math, os, re, secrets, shutil, signal, struct, subprocess, sys, tempfile, threading, time, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, unquote, urlparse

ASSETS = Path(__file__).resolve().parent.parent / "assets"
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
         ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml"}
MODELS = {".stl", ".3mf", ".obj"}
OUTPUT = {".mp4", ".wav", ".jpg", ".html", ".js", ".txt"}


def safe_name(name):
    name = re.sub(r"[^\w.\-]+", "-", os.path.basename(name), flags=re.UNICODE).strip(".-")
    return name[-100:] or "file"


def write_demo(path):
    """A twisted, lobed, thick-walled vase, so the studio can be tried without a model."""
    n, m, height, wall = 160, 120, 110.0, 2.4

    def ring(k, inset, floor=0.0):
        u = k / m
        z = floor + (height - floor) * u
        base = 27 + 15 * math.sin(math.pi * (0.12 + 0.88 * u)) - 7 * u
        out = []
        for i in range(n):
            a = 2 * math.pi * i / n
            r = base * (1 + 0.075 * math.cos(9 * (a + 1.5 * u))) - inset
            out.append((r * math.cos(a), r * math.sin(a), z))
        return out

    outer = [ring(k, 0) for k in range(m + 1)]
    inner = [ring(k, wall, wall) for k in range(m + 1)]
    tris = []

    def quad(a, b, c, d):
        tris.append((a, b, c))
        tris.append((a, c, d))

    for k in range(m):
        for i in range(n):
            j = (i + 1) % n
            quad(outer[k][i], outer[k][j], outer[k + 1][j], outer[k + 1][i])
            quad(inner[k][j], inner[k][i], inner[k + 1][i], inner[k + 1][j])
    for i in range(n):
        j = (i + 1) % n
        quad(outer[m][i], outer[m][j], inner[m][j], inner[m][i])
        tris.append(((0, 0, 0), outer[0][j], outer[0][i]))
        tris.append(((0, 0, wall), inner[0][i], inner[0][j]))
    with open(path, "wb") as f:
        f.write(b"print-reel demo vase".ljust(80, b" ") + struct.pack("<I", len(tris)))
        for t in tris:
            f.write(struct.pack("<12fH", 0, 0, 0, *t[0], *t[1], *t[2], 0))


class Job:
    def __init__(self, root, spec):
        self.root, self.spec, self.token = root, spec, secrets.token_urlsafe(24)
        self.done, self.result, self.files, self.beat, self.opened = threading.Event(), None, [], time.time(), False


def handler(job):
    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def send(self, code, body=b"", ctype="application/json; charset=utf-8"):
            self.send_response(code)
            for k, v in (("Content-Type", ctype), ("Content-Length", str(len(body))), ("Cache-Control", "no-store"), ("X-Content-Type-Options", "nosniff")):
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(body)

        def allowed(self):
            # A foreign Host header means some website is trying to reach us by DNS rebinding.
            return self.headers.get("Host") == "127.0.0.1:%d" % self.server.server_address[1]

        def do_GET(self):
            path = unquote(urlparse(self.path).path)
            if not self.allowed():
                return self.send(403)
            if path == "/":
                job.opened, job.beat = True, time.time()
                page = (ASSETS / "engine" / "page.html").read_text("utf-8")
                spec = json.dumps(dict(job.spec, token=job.token)).replace("<", "\\u003c")
                return self.send(200, page.replace("__JOB__", spec).encode(), TYPES[".html"])
            for prefix, base in (("/project/", job.root), ("/site/", ASSETS / "site"), ("/", ASSETS / "engine")):
                if path.startswith(prefix):
                    f = (base / path[len(prefix):]).resolve()
                    if base.resolve() not in f.parents or not f.is_file():
                        return self.send(404)
                    return self.send(200, f.read_bytes(), TYPES.get(f.suffix.lower(), "application/octet-stream"))

        def do_PUT(self):
            if not self.allowed() or not secrets.compare_digest(self.headers.get("X-Token", ""), job.token):
                return self.send(403)
            body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
            path = unquote(urlparse(self.path).path)
            job.beat = time.time()
            if path == "/progress":
                return self.send(200)
            if path == "/done":
                job.result = json.loads(body)
                self.send(200)
                return job.done.set()
            parts = path.strip("/").split("/")
            name = safe_name(parts[-1])
            if parts[0] != "out" or len(parts) > 3 or (len(parts) == 3 and not re.fullmatch(r"site(-[A-Za-z-]{2,8})?", parts[1])) or Path(name).suffix not in OUTPUT:
                return self.send(400)
            folder = job.root / (parts[1] if len(parts) == 3 else "")
            folder.mkdir(exist_ok=True)
            (folder / name).write_bytes(body)
            job.files.append(folder / name)
            self.send(200)

    return H


def find_browser():
    env = os.environ.get("PRINT_REEL_BROWSER")
    if env:
        return env
    apps = ["Google Chrome", "Microsoft Edge", "Brave Browser", "Chromium"]
    paths = ["%s/Applications/%s.app/Contents/MacOS/%s" % (h, a, a) for a in apps for h in ("", str(Path.home()))]
    for var in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"):
        if os.environ.get(var):
            paths += [os.path.join(os.environ[var], p) for p in (r"Google\Chrome\Application\chrome.exe", r"Microsoft\Edge\Application\msedge.exe", r"BraveSoftware\Brave-Browser\Application\brave.exe")]
    for p in paths:
        if os.path.isfile(p):
            return p
    for c in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "brave-browser"):
        if shutil.which(c):
            return shutil.which(c)


def stop(proc):
    if proc.poll() is None:
        proc.terminate()
        try:
            proc.wait(10)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()


def run(root, spec, visible):
    browser = None if visible else find_browser()
    if not visible and not browser:
        sys.exit("NO_BROWSER: Chrome, Edge, Brave or Chromium not found. Run again with --visible to use the default browser.")
    job = Job(root, spec)
    ThreadingHTTPServer.request_queue_size = 64  # the default of 5 loses requests when the browser opens many at once
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler(job))
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url, proc, profile, start = "http://127.0.0.1:%d/" % server.server_address[1], None, None, time.time()
    retried = False
    try:
        if visible:
            webbrowser.open(url)
        else:
            profile = tempfile.mkdtemp(prefix="print-reel-")
            args = [browser, "--headless=new", "--user-data-dir=" + profile, "--no-first-run", "--no-default-browser-check",
                                     "--disable-extensions", "--autoplay-policy=no-user-gesture-required", "--disable-sync", "--mute-audio", "--disable-background-networking", "--disable-component-update", "--use-mock-keychain", "--password-store=basic", "--enable-unsafe-swiftshader", "--window-size=800,600", url]
            proc = subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        while not job.done.wait(0.25):
            if proc and proc.poll() is not None:
                sys.exit("The hidden browser closed early (code %s). Try --visible." % proc.returncode)
            # A hidden browser sometimes falls asleep while starting. One fresh start cures it.
            if proc and not retried and time.time() - job.beat > (45 if job.opened else 12):
                retried = True
                stop(proc)
                job.beat, job.opened, job.files = time.time(), False, []
                proc = subprocess.Popen(args[:1] + [a + "-2" if a.startswith("--user-data-dir=") else a for a in args[1:]], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            if time.time() - job.beat > 120:
                sys.exit("No progress for 2 minutes, stopped. Try --visible.")
    finally:
        if proc:
            stop(proc)
        server.shutdown()
        if profile:
            shutil.rmtree(profile, ignore_errors=True)
            shutil.rmtree(profile + "-2", ignore_errors=True)
    r = job.result
    for w in r.get("warnings", []):
        print("WARNING " + w)
    if r.get("error"):
        sys.exit("ERROR " + r["error"])
    for line in r.get("notes", []):
        print(line)
    for f in job.files:
        print("%7.2f MB  %s" % (f.stat().st_size / 1e6, f))
    print("Done in %.0f s" % (time.time() - start))


def main():
    signal.signal(signal.SIGTERM, lambda *_: sys.exit("Stopped."))  # so that the hidden browser is closed too
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("project", type=Path)
    ap.add_argument("action", choices=["init", "parts", "styles", "sound", "options", "preview", "strip", "video"])
    ap.add_argument("what", nargs="*", help="for options: palette, font, layout")
    ap.add_argument("--only", action="append", default=[], metavar="KIND=A,B,C", help="choices to show, e.g. font=Rubik,Oswald")
    ap.add_argument("--model", type=Path, action="append", help="repeat for several files in the same coordinates")
    ap.add_argument("--range", nargs=2, type=float, metavar=("FROM", "TO"), help="for strip: seconds to look at closely")
    ap.add_argument("--demo", action="store_true")
    ap.add_argument("--visible", action="store_true", help="use the default browser instead of a hidden one")
    a = ap.parse_args()
    root = a.project.expanduser().resolve()
    file = root / "project.json"

    if a.action == "init":
        (root / "files").mkdir(parents=True, exist_ok=True)
        project = json.loads(file.read_text("utf-8")) if file.exists() else {}
        if a.demo:
            write_demo(root / "files" / "demo-vase.stl")
            project["model"] = "files/demo-vase.stl"
        elif a.model:
            names = []
            for src in (m.expanduser().resolve() for m in a.model):
                if src.suffix.lower() not in MODELS or not src.is_file():
                    sys.exit("Need an existing STL, 3MF or OBJ file: %s" % src)
                dst = root / "files" / safe_name(src.name)
                if src != dst:
                    shutil.copyfile(src, dst)
                names.append("files/" + dst.name)
            project["model"] = names[0] if len(names) == 1 else names
        else:
            sys.exit("Give --model FILE or --demo")
        if len(project) == 1:
            project["style"] = "dynamic"
        file.write_text(json.dumps(project, ensure_ascii=False, indent=2), "utf-8")
        return print("Project ready: %s" % file)

    if not file.exists():
        sys.exit("No project.json in %s. Run init first." % root)
    try:
        project = json.loads(file.read_text("utf-8"))
    except ValueError as e:
        sys.exit("project.json is not valid JSON: %s" % e)
    models = project.get("model")
    for src in (models if isinstance(models, list) else [models]) + [b.get("src") for b in project.get("blocks", []) if "src" in b] + [f.get("src") for f in project.get("customFonts", [])]:
        if not src or root not in (root / src).resolve().parents or not (root / src).is_file():
            sys.exit("File missing from the project folder: %s" % src)
    kinds = a.what or ["palette", "font", "layout"]
    if a.action == "options" and set(kinds) - {"palette", "font", "layout"}:
        sys.exit("options takes: palette, font, layout")
    only = {}
    for o in a.only:
        k, _, v = o.partition("=")
        only[k] = [x.strip() for x in v.split(",") if x.strip()]
    run(root, {"action": a.action, "kinds": kinds, "only": only, "range": a.range}, a.visible)


if __name__ == "__main__":
    main()
