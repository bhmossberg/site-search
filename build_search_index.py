#!/usr/bin/env python3
#: ARCHIVE NOTES - builds search-index.json for the client-side site search. Run on the server by deploy.sh after every deploy; only rewrites the file when the content changes.
"""Build search-index.json for the site search page (search.html + search.js; all client-side).

Usage:  python3 ~/site-tools/build_search_index.py ["/var/www/html/site/Web Server Backup 18dec25"]

Indexes every .html page under the site root EXCEPT:
  gallery/, download/, any */template.html, error pages, *.__new temp files,
  search.html itself, and any page with <meta name="robots" content="...noindex...">.
For each page it stores the URL, title (without the " | Buffalo ..." suffix), section,
meta description, h1-h4 headings and the visible text inside <main> (scripts/styles removed).
Writes search-index.json.__new and renames it over search-index.json (atomic); only rewrites
when the content changes. Run it after any page is added, removed or edited (deploys do this).
"""
import html, json, os, re, sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else "/var/www/html/site/Web Server Backup 18dec25"
EXCLUDE_DIRS = {"gallery", "download"}
EXCLUDE_FILES = {"template.html", "search.html", "error.html", "404.html", "50x.html"}
MAX_TEXT = 20000
SECTIONS = {"tone": "Tone", "brews": "Brews", "builds": "Builds", "midrats": "Midrats",
            "archive.html": "Midrats", "about.html": "About", "index.html": "Home"}

#: HTML fragment to plain text (tags dropped, entities decoded, whitespace collapsed).
def clean(fragment):
    t = re.sub(r"(?is)<(script|style|noscript|template|svg)\b.*?</\1>", " ", fragment)
    t = re.sub(r"(?is)<!--.*?-->", " ", t)
    t = re.sub(r"(?i)<br\s*/?>|</(p|div|li|h[1-6]|tr|td|th|figcaption|section)>", " ", t)
    t = re.sub(r"<[^>]+>", " ", t)
    return re.sub(r"\s+", " ", html.unescape(t)).strip()

def meta(src, name):
    m = re.search(r'<meta\s+(?:name|property)="%s"\s+content="([^"]*)"' % re.escape(name), src, re.I)
    return html.unescape(m.group(1)).strip() if m else ""

pages = []
for dirpath, dirs, files in os.walk(ROOT):
    rel_dir = os.path.relpath(dirpath, ROOT)
    top = rel_dir.split(os.sep)[0]
    if top in EXCLUDE_DIRS: dirs[:] = []; continue
    dirs[:] = sorted(d for d in dirs if not d.startswith(".") and not d.endswith("-preview"))
    for fn in sorted(files):
        if not fn.endswith(".html") or fn in EXCLUDE_FILES: continue
        rel = fn if rel_dir == "." else f"{rel_dir}/{fn}".replace(os.sep, "/")
        with open(os.path.join(dirpath, fn), encoding="utf-8", errors="replace") as f: src = f.read()
        robots = meta(src, "robots").lower()
        if "noindex" in robots: continue
        tm = re.search(r"(?is)<title>(.*?)</title>", src)
        title = clean(tm.group(1)) if tm else rel
        title = re.sub(r"\s*\|\s*Buffalo.*$", "", title) or title
        if rel == "index.html": title = "Home"
        main = re.search(r"(?is)<main\b[^>]*>(.*?)</main>", src)
        body = main.group(1) if main else src
        heads = [clean(h) for h in re.findall(r"(?is)<h[1-4]\b[^>]*>(.*?)</h[1-4]>", body)]
        heads = [h for h in heads if h and h != title]
        text = clean(body)
        if len(text) > MAX_TEXT: text = text[:MAX_TEXT].rsplit(" ", 1)[0]
        key = rel.split("/")[0] if "/" in rel else rel
        sect = SECTIONS.get(key, SECTIONS.get(rel_dir.split("/")[0], ""))
        if rel in ("tone.html", "brews.html", "builds.html", "midrats.html"): sect = SECTIONS[rel[:-5]]
        pages.append({"u": rel, "t": title, "s": sect, "d": meta(src, "description"),
                      "h": heads[:40], "x": text})

pages.sort(key=lambda p: (p["u"].count("/"), p["u"]))
data = json.dumps({"v": 1, "pages": pages}, ensure_ascii=False, separators=(",", ":"))
dest = os.path.join(ROOT, "search-index.json")
old = open(dest, encoding="utf-8").read() if os.path.exists(dest) else None
if old == data:
    print("search-index.json unchanged (%d pages)" % len(pages))
else:
    tmp = dest + ".__new"
    with open(tmp, "w", encoding="utf-8") as f: f.write(data)
    os.chmod(tmp, 0o644); os.replace(tmp, dest)
    print("wrote search-index.json: %d pages, %d KB" % (len(pages), len(data) // 1024))
