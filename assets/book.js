(function () {
  var book = document.querySelector('.book');
  if (!book) return;
  document.documentElement.classList.add('book-on');
  var stage = book.parentNode, kind = book.dataset.kind, src = book.innerHTML;
  var sheets = [], cur = 0, lw = 0, lh = 0, timer;

  /* ---- controls ---- */
  function btn(cls, label, text, fn) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'nav ' + cls;
    b.setAttribute('aria-label', label); b.textContent = text;
    b.addEventListener('click', fn); stage.appendChild(b); return b;
  }
  var prevB = btn('prev', 'Previous page', '\u2039', function () { go(cur - 1); });
  var nextB = btn('next', 'Next page', '\u203A', function () { go(cur + 1); });
  var live = document.createElement('p');
  live.className = 'sr'; live.setAttribute('aria-live', 'polite'); stage.appendChild(live);

  /* ---- turning pages ---- */
  function idx(id) {
    if (!id) return -1;
    for (var i = 0; i < sheets.length; i++) if (sheets[i].id === id) return i;
    return -1;
  }
  function show(i) {
    cur = Math.max(0, Math.min(sheets.length - 1, i));
    sheets.forEach(function (s, j) {
      s.classList.toggle('turned', j < cur);
      s.classList.toggle('near', Math.abs(j - cur) <= 1);
      s.inert = j !== cur;
      s.setAttribute('aria-hidden', j !== cur ? 'true' : 'false');
    });
    prevB.disabled = cur === 0;
    nextB.disabled = cur === sheets.length - 1 && !(kind === 'entry' && book.dataset.next);
    live.textContent = 'Page ' + (cur + 1) + ' of ' + sheets.length;
    var id = sheets[cur].id;
    if (kind === 'home' && id) history.replaceState(null, '', '#' + id);
  }
  function go(i) {
    // past the last page of an entry: carry on with the next entry
    if (i >= sheets.length && kind === 'entry' && book.dataset.next) { location.href = book.dataset.next; return; }
    if (i >= 0 && i < sheets.length && i !== cur) show(i);
  }
  function jump(i) {
    book.classList.add('instant'); show(i); void book.offsetWidth;
    setTimeout(function () { book.classList.remove('instant'); }, 60);
  }

  /* ---- home book: contents list and previews that always fit ---- */
  function fit(t) {
    var w = t.textContent.trim().split(/\s+/), k = w.length;
    while (k > 1 && t.scrollHeight > t.clientHeight + 1) {
      k--; t.textContent = w.slice(0, k).join(' ').replace(/[.,;:!?\u2026]+$/, '') + '\u2026';
    }
  }
  function buildHome() {
    var c = book.querySelector('[data-contents]');
    if (c) {
      var ol = c.querySelector('ol'), lis = [].slice.call(ol.children), page = c, n = 1;
      lis.forEach(function (li) { li.remove(); });
      lis.forEach(function (li) {
        ol.appendChild(li);
        if (ol.scrollHeight > ol.clientHeight + 1 && ol.children.length > 1) {
          ol.removeChild(li);
          var nx = page.cloneNode(false); nx.id = 'contents-' + (++n);
          nx.innerHTML = '<h2>Contents <small>(continued)</small></h2><ol class="toc"></ol>';
          page.parentNode.insertBefore(nx, page.nextSibling);
          page = nx; ol = nx.querySelector('ol'); ol.appendChild(li);
        }
      });
    }
    [].forEach.call(book.querySelectorAll('.preview .text'), fit);
  }

  /* ---- entry book: the text flows into as many pages as it needs ---- */
  function mk(html) {
    var sh = document.createElement('section'); sh.className = 'sheet';
    sh.innerHTML = '<div class="clip"><div class="flow">' + html + '</div></div>';
    return { sheet: sh, clip: sh.firstChild, flow: sh.firstChild.firstChild };
  }
  function size(f, W, H) {
    f.style.cssText = 'width:' + W + 'px;height:' + H + 'px;column-width:' + W + 'px;column-gap:0;column-fill:auto;';
    f.style.setProperty('--ch', H + 'px');
  }
  function buildEntry() {
    var s = book.querySelector('.flow-src'), html = s.innerHTML; s.remove();
    var probe = mk(html); book.appendChild(probe.sheet);
    var imgs = [].slice.call(probe.flow.querySelectorAll('img'));
    return Promise.all(imgs.map(function (im) {
      return im.complete ? 0 : new Promise(function (r) { im.onload = im.onerror = r; });
    })).then(function () {
      var W = probe.clip.clientWidth, H = probe.clip.clientHeight;
      size(probe.flow, W, H);
      var n = Math.max(1, Math.round(probe.flow.scrollWidth / W));
      probe.sheet.remove();
      for (var i = 0; i < n; i++) {
        var p = mk(html); book.appendChild(p.sheet);
        size(p.flow, W, H); p.flow.style.transform = 'translateX(' + (-i * W) + 'px)';
      }
    });
  }

  /* ---- put it all together ---- */
  function finish(id, ratio) {
    sheets = [].slice.call(book.querySelectorAll('.sheet'));
    sheets.forEach(function (s, i) {
      s.style.zIndex = sheets.length - i;
      var cover = s.classList.contains('cover'), toc = /^contents/.test(s.id);
      if (!cover) s.dataset.n = kind === 'home' ? i : i + 1;
      if (!cover && !toc) {
        var a = document.createElement('a');
        a.className = 'corner foot';
        a.textContent = 'Back to other menial matters';
        a.href = (kind === 'home' ? '' : book.dataset.home) + '#contents'; s.appendChild(a);
      }
    });
    var i = idx(id);
    if (i < 0 && kind === 'home') i = idx(location.hash.slice(1));
    if (i < 0) i = ratio ? Math.round(ratio * (sheets.length - 1)) : 0;
    lw = book.clientWidth; lh = book.clientHeight;
    document.dispatchEvent(new Event('book:built'));
    jump(i);
  }
  function rebuild(id, ratio) {
    book.innerHTML = src;
    return Promise.resolve(kind === 'home' ? buildHome() : buildEntry()).then(function () { finish(id, ratio); });
  }

  /* ---- input: click, swipe, keys ---- */
  var down = null, swiped = false;
  stage.addEventListener('pointerdown', function (e) {
    if (e.target.closest('.np-wrap,.bookmark,.nav')) return;
    down = { x: e.clientX, y: e.clientY }; swiped = false;
  });
  stage.addEventListener('pointerup', function (e) {
    if (!down) return;
    var dx = e.clientX - down.x, dy = e.clientY - down.y; down = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { swiped = true; go(cur + (dx < 0 ? 1 : -1)); }
  });
  book.addEventListener('click', function (e) {
    if (swiped) { swiped = false; return; }
    if (e.target.closest('a,button') || String(window.getSelection())) return;
    var r = book.getBoundingClientRect();
    go(cur + (e.clientX - r.left > r.width * 0.4 ? 1 : -1));
  });
  addEventListener('keydown', function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest('input,textarea,select') || document.querySelector('.np-wrap:not([hidden])')) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') go(cur + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(cur - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(sheets.length - 1);
  });
  addEventListener('hashchange', function () {
    var i = idx(location.hash.slice(1)); if (i >= 0 && i !== cur) jump(i);
  });
  addEventListener('resize', function () {
    clearTimeout(timer);
    timer = setTimeout(function () {
      if (Math.abs(book.clientWidth - lw) < 3 && Math.abs(book.clientHeight - lh) < 3) return;
      rebuild(sheets[cur] && sheets[cur].id, sheets.length > 1 ? cur / (sheets.length - 1) : 0);
    }, 250);
  });

  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(function () { rebuild(); });
})();

/* ---------- Notes: a bookmark on each entry that opens a thread ---------- */
(function () {
  var book = document.querySelector('.book[data-kind="entry"]');
  if (!book || !book.dataset.notes || !book.dataset.slug) return;
  var endpoint = book.dataset.notes, slug = book.dataset.slug, stage = book.parentNode;
  var notes = [], state = 'loading';
  var PEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>';

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  // every page gets its own bookmark, so it turns along with the page
  function addMarks() {
    [].forEach.call(book.querySelectorAll('.sheet'), function (s) {
      if (s.querySelector('.bookmark')) return;
      var m = el('button', 'bookmark');
      m.type = 'button'; m.setAttribute('aria-haspopup', 'dialog');
      m.innerHTML = PEN + '<span class="bm-label">annotate her notes</span><span class="bm-count" hidden></span>';
      m.addEventListener('click', open);
      s.appendChild(m);
    });
    render();
  }
  document.addEventListener('book:built', addMarks);

  var wrap = el('div', 'np-wrap'); wrap.hidden = true;
  wrap.innerHTML =
    '<div class="np-backdrop"></div>' +
    '<div class="notes-panel" role="dialog" aria-modal="true" aria-labelledby="np-title" tabindex="-1">' +
      '<div class="np-head"><h2 id="np-title">Notes on this entry</h2>' +
      '<button type="button" class="np-close" aria-label="Close notes">\u00d7</button></div>' +
      '<ul class="np-list" aria-live="polite"></ul>' +
      '<form class="np-form">' +
        '<label>Your name<input name="name" maxlength="40" autocomplete="nickname" placeholder="leave empty to stay anonymous"></label>' +
        '<label>Your note<textarea name="note" maxlength="600" rows="3" required placeholder="what\'s on your mind?"></textarea></label>' +
        '<input class="np-hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">' +
        '<button type="submit" class="np-send">Add note</button>' +
        '<p class="np-status" role="status"></p>' +
        '<p class="np-fine">Notes are public.</p>' +
      '</form>' +
    '</div>';
  stage.appendChild(wrap);
  var panel = wrap.querySelector('.notes-panel'), list = wrap.querySelector('.np-list'),
      form = wrap.querySelector('.np-form'), status = wrap.querySelector('.np-status'),
      send = wrap.querySelector('.np-send');

  function say(msg) { status.textContent = msg; }

  function render() {
    var n = notes.length;
    [].forEach.call(book.querySelectorAll('.bookmark'), function (m) {
      var c = m.querySelector('.bm-count');
      if (c) { c.textContent = n || ''; c.hidden = !n; }
      m.setAttribute('aria-label', 'Annotate her notes' + (n ? ', ' + n + ' so far' : ''));
    });
    list.textContent = '';
    if (state === 'error') { list.appendChild(el('li', 'np-empty', 'Could not load the notes right now.')); return; }
    if (!n) { list.appendChild(el('li', 'np-empty', state === 'loading' ? 'Loading\u2026' : 'No notes yet. Be the first to leave one.')); return; }
    notes.forEach(function (x) {
      var li = el('li'), d = new Date(x.when);
      li.appendChild(el('p', 'np-text', x.note));
      li.appendChild(el('p', 'np-by', '\u2014 ' + (x.name || 'Anonymous') +
        (isNaN(d) ? '' : ', ' + d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }))));
      list.appendChild(li);
    });
    list.scrollTop = list.scrollHeight;
  }

  function load() {
    fetch(endpoint + (endpoint.indexOf('?') < 0 ? '?' : '&') + 'post=' + encodeURIComponent(slug), { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) { notes = d.notes || []; state = 'ready'; render(); })
      .catch(function () { state = 'error'; render(); });
  }

  function open() {
    wrap.hidden = false; book.inert = true; panel.focus();
    if (state === 'error') { state = 'loading'; render(); load(); }
  }
  function close() {
    wrap.hidden = true; book.inert = false;
    var m = book.querySelector('.sheet:not([inert]) .bookmark') || book.querySelector('.bookmark');
    if (m) m.focus();
  }

  wrap.querySelector('.np-close').addEventListener('click', close);
  wrap.querySelector('.np-backdrop').addEventListener('click', close);
  document.addEventListener('keydown', function (e) {
    if (wrap.hidden) return;
    if (e.key === 'Escape') { close(); return; }
    if (e.key === 'Tab') {
      var f = panel.querySelectorAll('button,input:not(.np-hp),textarea'), first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var name = form.elements['name'].value.trim(), note = form.elements['note'].value.trim();
    if (!note) { say('Please write a note first.'); return; }
    var last = 0; try { last = +localStorage.getItem('notes-last') || 0; } catch (x) {}
    if (Date.now() - last < 20000) { say('Please wait a few seconds before sending another note.'); return; }
    send.disabled = true; say('Sending\u2026');
    fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ post: slug, name: name, note: note, website: form.elements['website'].value })
    })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (!res.ok) throw new Error(res.error);
        notes.push({ when: new Date().toISOString(), name: name || 'Anonymous', note: note });
        state = 'ready'; render(); form.elements['note'].value = ''; say('Added. Thank you!');
        try { localStorage.setItem('notes-last', String(Date.now())); } catch (x) {}
      })
      .catch(function () { say('Sorry, that did not go through. Please try again in a little while.'); })
      .then(function () { send.disabled = false; });
  });

  render(); load();
})();
