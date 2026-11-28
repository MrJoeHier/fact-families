# Build a one-file copy with every assets/... path replaced by a base64 data URI.
import base64, re, sys, os
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, "index.html"), encoding="utf-8").read()
out = sys.argv[1] if len(sys.argv) > 1 else "/workspace/Fact-Families-prototype.html"
MIME = {".mp3": "audio/mpeg", ".jpg": "image/jpeg", ".png": "image/png", ".woff2": "font/woff2", ".svg": "image/svg+xml"}
paths = sorted(set(re.findall(r"assets/[A-Za-z0-9/._-]+", src)), key=len, reverse=True)
for pth in paths:
    data = open(os.path.join(here, pth), "rb").read()
    src = src.replace(pth, "data:%s;base64,%s" % (MIME[os.path.splitext(pth)[1]], base64.b64encode(data).decode()))
assert "assets/" not in src, "assets/ reference left"
src = src.replace("<head>", "<head>\n<!-- One-file copy of fact-families/index.html: assets inlined as data URIs -->", 1)
open(out, "w", encoding="utf-8").write(src)
print("wrote", out, len(src), "bytes;", len(paths), "assets inlined")
