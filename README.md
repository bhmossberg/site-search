<!-- buffaloben-github-header -->
**Live:** https://buffaloben.com/search.html

This repository is part of [buffaloben.com](https://buffaloben.com).

---

# Site search

This is a fully client-side search for buffaloben.com. A Python script on the server builds a JSON index of every page.
`search.html` and `search.js` load it in the browser, score the pages and show highlighted results. There is no search
server and no third-party service.

- Live: https://buffaloben.com/search.html?q=… (web root). The index is `/search-index.json`.
- The index is rebuilt on hp-server by `~/site-tools/build_search_index.py`, which `deploy.sh` runs after every deploy.
  It only rewrites the file when the content changes.

| File | What |
|---|---|
| `search.html` | The search page |
| `search.js` | Loads the index, normalises text (lower case, accents removed) and scores each page: title 20, slug 4, headings 8, description 5, body hits up to 15. Every term must match somewhere. Renders snippets with DOM text nodes only (documented) |
| `build_search_index.py` | Walks the web root, skips `gallery/` and `download/` and templates and error pages, extracts title, description, headings and text (capped at 20,000 characters per page) and writes `search-index.json` (documented) |
| `search-index.json` | Snapshot of the live index (388 KB, 22 Nov 2026) so the page works standalone |
| `app.json` | Site path for `tools/serve.py` |

**Run:** `python3 tools/serve.py site-search 8000`, then open http://127.0.0.1:8000/search.html?q=hefeweizen. Result
links point at site pages, which are not part of this archive.

**Rebuild the index:** `python3 build_search_index.py "/path/to/web root"`. The default is the live web root on hp-server. Python 3 standard library only.

**Dependencies:** `style.css`, favicons, Google Fonts (Ubuntu) and Font Awesome. The query lives in `?q=`, so results can be linked.
