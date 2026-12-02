(function () {
  var book = document.querySelector('.book');
  if (!book) return;
  document.documentElement.classList.add('book-on');
  var stage = book.parentNode, kind = book.dataset.kind, src = book.innerHTML;
  var sheets = [], cur = 0, lw = 0, lh = 0, timer;

  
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
   
    if (i >= sheets.length && kind === 'entry' && book.dataset.next) { location.href = book.dataset.next; return; }
    if (i >= 0 && i < sheets.length && i !== cur) show(i);
  }
  function jump(i) {
    book.classList.add('instant'); show(i); void book.offsetWidth;
    setTimeout(function () { book.classList.remove('instant'); }, 60);
  }
  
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
    jump(i);
  }
  function rebuild(id, ratio) {
    book.innerHTML = src;
    return Promise.resolve(kind === 'home' ? buildHome() : buildEntry()).then(function () { finish(id, ratio); });
  }

  /* ---- input: click, swipe, keys ---- */
  var down = null, swiped = false;
  stage.addEventListener('pointerdown', function (e) { down = { x: e.clientX, y: e.clientY }; swiped = false; });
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
