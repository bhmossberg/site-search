/*: ARCHIVE NOTES - site search (search.js on search.html), entirely client-side
   Loads search-index.json (built on the server by build_search_index.py), normalises text (lower case, accents
   removed), scores pages by term hits (title 20, slug 4, headings 8, description 5, body hits up to 15; every term must
   appear somewhere), and renders results with highlighted snippets.
   Results are built with DOM text nodes (highlight()), never innerHTML of page text. The query lives in ?q= so
   results can be linked and the back button works. :*/
/* Buffalo site search: all client-side. Loads search-index.json (built by ~/site-tools/build_search_index.py). */
(function () {
  'use strict';
  var form = document.getElementById('site-search'), input = document.getElementById('q');
  var status = document.getElementById('search-status'), list = document.getElementById('search-results');
  if (!form || !input) return;
  var pages = null, loading = null, timer = null;

  function norm(s) { return (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function terms(q) { return norm(q).split(/[^a-z0-9.\u00b5\u03a9\u03c9]+/).filter(function (t) { return t.length > 0; }); }
  /*: Fetch the index once and cache it. :*/
  function load() {
    if (loading) return loading;
    loading = fetch('search-index.json', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (d) {
      pages = d.pages.map(function (p) {
        return { p: p, t: norm(p.t), h: norm(p.h.join(' \u2022 ')), d: norm(p.d), x: norm(p.x), s: norm(p.s) };
      });
    });
    return loading;
  }
  function count(hay, t) {
    var n = 0, i = hay.indexOf(t);
    while (i !== -1 && n < 50) { n++; i = hay.indexOf(t, i + t.length); }
    return n;
  }
  /*: Rank one page: per term, title 20 + slug 4 + headings 8 + description 5 + body hits (max 15); 0 if any term is missing. :*/
  function score(e, ts) {
    var total = 0;
    for (var i = 0; i < ts.length; i++) {
      var t = ts[i];
      var s = (e.t.indexOf(t) !== -1 ? 20 : 0) + (e.s === t ? 4 : 0) + (e.h.indexOf(t) !== -1 ? 8 : 0) +
              (e.d.indexOf(t) !== -1 ? 5 : 0) + Math.min(count(e.x, t), 15);
      if (!s) return 0;            // every word has to appear somewhere
      total += s;
    }
    return total;
  }
  /*: Best-matching excerpt around the first hit. :*/
  function snippet(p, ts) {
    var src = p.x, low = norm(src), at = low.indexOf(ts.join(' ')), best = -1;
    if (at === -1) {
      // the spot where the most different search words sit close together (first 25 hits of each word)
      for (var i = 0; i < ts.length; i++) {
        for (var j = low.indexOf(ts[i]), n = 0; j !== -1 && n < 25; j = low.indexOf(ts[i], j + 1), n++) {
          var win = low.slice(Math.max(0, j - 120), j + 120), k = 0;
          ts.forEach(function (t) { if (win.indexOf(t) !== -1) k++; });
          if (k > best) { best = k; at = j; }
          if (best === ts.length) break;
        }
        if (best === ts.length) break;
      }
    }
    if (at === -1) return p.d || src.slice(0, 180);
    var start = Math.max(0, at - 80), end = Math.min(src.length, at + 160);
    while (start > 0 && src[start - 1] !== ' ') start--;
    while (end < src.length && src[end] !== ' ') end++;
    return (start > 0 ? '\u2026' : '') + src.slice(start, end).trim() + (end < src.length ? '\u2026' : '');
  }
  /*: Append text to el with <mark> around the hits, using text nodes only. :*/
  function highlight(el, text, ts) {
    // builds text nodes + <mark> without innerHTML
    var low = norm(text), i = 0;
    while (i < text.length) {
      var best = -1, len = 0;
      for (var k = 0; k < ts.length; k++) {
        var j = low.indexOf(ts[k], i);
        if (j !== -1 && (best === -1 || j < best)) { best = j; len = ts[k].length; }
      }
      if (best === -1) { el.appendChild(document.createTextNode(text.slice(i))); break; }
      if (best > i) el.appendChild(document.createTextNode(text.slice(i, best)));
      var m = document.createElement('mark'); m.textContent = text.slice(best, best + len); el.appendChild(m);
      i = best + len;
    }
  }
  function render(q) {
    var ts = terms(q);
    list.textContent = '';
    if (!ts.length) { status.textContent = 'Type a word or two to search the site.'; return; }
    var hits = [];
    pages.forEach(function (e) { var s = score(e, ts); if (s) hits.push({ s: s, p: e.p }); });
    hits.sort(function (a, b) { return b.s - a.s; });
    status.textContent = hits.length ? hits.length + (hits.length === 1 ? ' page' : ' pages') + ' found for \u201c' + q.trim() + '\u201d'
                                     : 'Nothing found for \u201c' + q.trim() + '\u201d. Try fewer or different words.';
    hits.slice(0, 50).forEach(function (h) {
      var li = document.createElement('li'), a = document.createElement('a'), meta = document.createElement('div'), p = document.createElement('p');
      a.href = h.p.u; highlight(a, h.p.t, ts);
      meta.className = 'search-meta'; meta.textContent = (h.p.s ? h.p.s + ' \u00b7 ' : '') + '/' + h.p.u;
      highlight(p, snippet(h.p, ts), ts);
      li.appendChild(a); li.appendChild(meta); li.appendChild(p); list.appendChild(li);
    });
  }
  /*: Read the box, update ?q= in the URL and render. :*/
  function run(push) {
    var q = input.value;
    if (push) {
      var url = new URL(location.href);
      if (q.trim()) url.searchParams.set('q', q.trim()); else url.searchParams.delete('q');
      history.replaceState(null, '', url);
    }
    if (pages) { render(q); return; }
    status.textContent = 'Loading the search index\u2026';
    load().then(function () { render(input.value); })
          .catch(function () { status.textContent = 'Sorry, the search index could not be loaded.'; });
  }
  form.addEventListener('submit', function (ev) { ev.preventDefault(); run(true); });
  input.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(function () { run(true); }, 180); });
  var q0 = new URLSearchParams(location.search).get('q');
  if (q0) { input.value = q0; run(false); } else { load().catch(function () {}); }
})();
