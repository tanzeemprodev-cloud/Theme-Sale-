(function () {
  'use strict';

  /* ---------- Config: apne products yahan add/edit karein (images/ folder se) ---------- */
  var PRODUCTS = [
    {
      name: 'Midnight\nRunner', price: '$149.00', img: 'images/shoe-1.png',
      kicker: 'All black', blurb: 'A quiet city runner. Matte upper, stacked sole, nothing extra.',
      bg: '#e6e4e0', glow: 'rgba(28,28,30,.34)', accent: '#161616'
    },
    {
      name: 'Olive\nTerrain', price: '$149.00', img: 'images/shoe-2.png',
      kicker: 'Sage', blurb: 'Washed olive and cream, made for the long way around.',
      bg: '#e7e4da', glow: 'rgba(98,106,62,.36)', accent: '#4d5434'
    },
    {
      name: 'Desert\nClay', price: '$149.00', img: 'images/shoe-3.png',
      kicker: 'Clay', blurb: 'Sand and terracotta. Soft in daylight, easy underfoot.',
      bg: '#f1e6dc', glow: 'rgba(190,104,68,.38)', accent: '#a35634'
    },
    {
      name: 'Tidal\nTrail', price: '$149.00', img: 'images/shoe-4.png',
      kicker: 'Tide', blurb: 'Slate blue with a teal flash. Light on the foot.',
      bg: '#e2eaee', glow: 'rgba(24,132,146,.36)', accent: '#176674'
    }
  ];
  var SIZES = [40, 41, 42, 43, 44, 45, 46];
  var CONFIG = { wheelScroll: true };   // false = mouse wheel se page normal scroll hoga

  var N = PRODUCTS.length, H = N / 2;

  /* ---------- DOM ---------- */
  var $ = function (id) { return document.getElementById(id); };
  var root = $('nksRoot'), stage = $('nksStage'), wheel = $('nksWheel'), detail = $('nksDetail');
  var elTitle = $('nksTitle'), elPrice = $('nksPrice'), elCount = $('nksCount');

  /* ---------- State (pos is unbounded => infinite loop) ---------- */
  var pos = 0, target = 0, active = -1, size = null, raf = 0, wheelLock = 0, lastFocus = null, lockActive = false;
  var shoeEls = [];

  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var mod = function (a) { return ((a % N) + N) % N; };
  var wrapD = function (d) { return d - N * Math.round(d / N); };   // shortest signed distance on the loop
  var plain = function (s) { return s.replace('\n', ' '); };

  $('nksWTo').textContent = pad(N);
  wheel.setAttribute('aria-valuemax', N);

  /* ---------- Build shoes ---------- */
  PRODUCTS.forEach(function (p, i) {
    var el = document.createElement('div');
    el.className = 'nks-shoe';
    el.tabIndex = 0;
    el.setAttribute('aria-label', plain(p.name));
    el.innerHTML = '<div class="nks-float"><span class="nks-shadow"></span><img alt="" draggable="false" src="' + p.img + '"></div>';
    var fl = el.firstChild, delay = (-i * 0.9) + 's';
    fl.style.setProperty('--nks-d', delay);
    fl.firstChild.style.setProperty('--nks-d', delay);
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter') { i === active ? openDetail() : goTo(i); } });
    stage.appendChild(el);
    shoeEls.push(el);
  });

  /* ---------- Orbit path ---------- */
  function place(d) {
    var x, y, s, o;
    if (d >= 0) {                       // upcoming: top-right, shrinking
      var k = (1 - Math.pow(0.6, d)) / 0.4;
      x = 68 + 14 * k; y = 42 - 16 * k; s = Math.pow(0.56, d);
      o = clamp((H - d) / 0.9, 0, 1);
    } else {                            // passed: lower-left, leaving the wheel clear
      var a = -d;
      x = 68 - 10 * a; y = 42 + 20 * a; s = Math.pow(0.78, a);
      o = clamp((H - a) / 0.9, 0, 1);
    }
    return { x: x, y: y, s: s, o: o };
  }

  function render() {
    var w = stage.clientWidth, h = stage.clientHeight, mob = w < 640;
    for (var i = 0; i < N; i++) {
      var d = wrapD(i - pos), p = place(d), el = shoeEls[i];
      var px = p.x, py = p.y, sc = p.s;
      if (mob) {
        px = 50 + (p.x - 66) * 0.32;
        var t = clamp((p.y - 24) / 56, 0, 1);
        py = 58 + t * 18;
        sc = p.s * 0.7;
      }
      el.style.transform = 'translate(' + (px / 100 * w).toFixed(1) + 'px,' + (py / 100 * h).toFixed(1) +
        'px) translate(-50%,-50%) scale(' + sc.toFixed(3) + ')';
      el.style.opacity = p.o.toFixed(3);
      el.style.zIndex = String(100 - Math.round(Math.abs(d) * 10));
      el.style.pointerEvents = p.o < 0.2 ? 'none' : 'auto';
      el.style.visibility = p.o < 0.01 ? 'hidden' : 'visible';
    }
    wheel.style.setProperty('--nks-wx', (-pos * 90).toFixed(1) + 'px');
    if (!lockActive) {
      var idx = mod(Math.round(pos));
      if (idx !== active) setActive(idx);
    }
  }

  function loop() {
    var diff = target - pos;
    if (Math.abs(diff) < 0.0008) { pos = target; lockActive = false; render(); raf = 0; return; }
    pos += diff * 0.11;
    render();
    raf = requestAnimationFrame(loop);
  }
  function kick() { if (!raf) raf = requestAnimationFrame(loop); }

  function goTo(i) {
    var base = Math.round(target);
    target = base + wrapD(i - base);
    lockActive = true;
    setActive(mod(i));
    kick();
  }
  function stepBy(dir) {
    target = Math.round(target) + dir;
    lockActive = true;
    setActive(mod(Math.round(target)));
    kick();
  }

  /* ---------- Info + sizes ---------- */
  function setActive(i) {
    active = i;
    var p = PRODUCTS[i];
    elTitle.textContent = p.name;
    elPrice.textContent = p.price;
    elCount.textContent = pad(i + 1) + ' / ' + pad(N);
    $('nksKicker').textContent = p.kicker;
    $('nksBlurb').textContent = p.blurb;
    $('nksDKicker').textContent = p.kicker;
    $('nksDBlurb').textContent = p.blurb;
    root.style.setProperty('--nks-bg', p.bg);
    root.style.setProperty('--nks-glow', p.glow);
    root.style.setProperty('--nks-accent', p.accent);
    $('nksWFrom').textContent = pad(i + 1);
    wheel.setAttribute('aria-valuenow', i + 1);
    Array.prototype.forEach.call($('nksRail').children, function (b, n) {
      if (n === i) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
    if (detail.classList.contains('nks-open')) fillDetail();
  }

  function buildSizes(box) {
    box.innerHTML = '';
    SIZES.forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'nks-size'; b.textContent = s;
      b.setAttribute('aria-pressed', String(size === s));
      b.addEventListener('click', function (e) { e.stopPropagation(); setSize(s); });
      box.appendChild(b);
    });
  }
  function setSize(s) {
    size = size === s ? null : s;
    [$('nksSizes'), $('nksDSizes')].forEach(function (box) {
      Array.prototype.forEach.call(box.children, function (b) { b.setAttribute('aria-pressed', String(Number(b.textContent) === size)); });
    });
    $('nksSizeVal').textContent = size || '—';
    $('nksSizeLive').textContent = size || 'Select';
    $('nksAdd').disabled = size === null;
    $('nksAdd').textContent = 'Add to bag';
  }
  buildSizes($('nksSizes')); buildSizes($('nksDSizes'));

  /* ---------- Detail overlay ---------- */
  function fillDetail() {
    var p = PRODUCTS[active];
    $('nksDShoe').innerHTML = '<img alt="' + plain(p.name) + '" src="' + p.img + '">';
    $('nksDName').textContent = plain(p.name);
    $('nksDPrice').textContent = p.price;
    $('nksDCount').textContent = pad(active + 1) + ' / ' + pad(N);
    Array.prototype.forEach.call($('nksThumbs').children, function (t, i) {
      if (i === active) t.setAttribute('aria-current', 'true');
      else t.removeAttribute('aria-current');
    });
  }
  PRODUCTS.forEach(function (p, i) {
    var dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'nks-swatch';
    dot.style.background = p.accent;
    dot.setAttribute('aria-label', plain(p.name));
    dot.addEventListener('click', function () { goTo(i); });
    $('nksRail').appendChild(dot);

    var t = document.createElement('button');
    t.type = 'button'; t.className = 'nks-thumb'; t.setAttribute('aria-label', 'Show ' + plain(p.name));
    t.innerHTML = '<img alt="" src="' + p.img + '">';
    t.addEventListener('click', function () { goTo(i); });
    $('nksThumbs').appendChild(t);
  });
  function openDetail() {
    lastFocus = document.activeElement;
    size = null; setSize(null); fillDetail();
    detail.classList.add('nks-open'); detail.setAttribute('aria-hidden', 'false');
    $('nksClose').focus({ preventScroll: true });
  }
  function closeDetail() {
    detail.classList.remove('nks-open'); detail.setAttribute('aria-hidden', 'true');
    if (lastFocus) lastFocus.focus({ preventScroll: true });
  }

  $('nksView').addEventListener('click', openDetail);
  $('nksFull').addEventListener('click', function () { /* yahan product page ka link lagayein */ });
  $('nksClose').addEventListener('click', closeDetail);
  $('nksPrev').addEventListener('click', function () { stepBy(-1); });
  $('nksNext').addEventListener('click', function () { stepBy(1); });
  $('nksAdd').addEventListener('click', function () {
    var b = $('nksAdd'); b.textContent = 'Added ✓ (size ' + size + ')';
    setTimeout(function () { b.textContent = 'Add to bag'; }, 1600);
  });

  /* ---------- Dragging (wheel + stage) ---------- */
  function makeDrag(node, perIndex, onClick) {
    var sx = 0, sp = 0, moved = 0, down = false, hit = -1;
    node.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      down = true; moved = 0; sx = e.clientX; sp = pos; lockActive = false;
      var s = e.target.closest ? e.target.closest('.nks-shoe') : null;
      hit = s ? shoeEls.indexOf(s) : -1;
      node.setPointerCapture(e.pointerId); stage.classList.add('nks-drag');
    });
    node.addEventListener('pointermove', function (e) {
      if (!down) return;
      var dx = e.clientX - sx; moved = Math.max(moved, Math.abs(dx));
      if (moved < 4) return;
      pos = sp - dx / perIndex(); target = pos; render();
    });
    function up() {
      if (!down) return; down = false; stage.classList.remove('nks-drag');
      if (moved < 6 && onClick) onClick(hit);
      else { target = Math.round(pos); kick(); }
    }
    node.addEventListener('pointerup', up);
    node.addEventListener('pointercancel', up);
  }
  makeDrag(wheel, function () { return 90; });
  makeDrag(stage, function () { return Math.max(140, stage.clientWidth * 0.22); }, function (i) {
    if (i === -1) return;
    if (i === active && Math.abs(pos - Math.round(pos)) < 0.05 && mod(Math.round(pos)) === i) openDetail(); else goTo(i);
  });

  /* ---------- Mouse wheel / keyboard ---------- */
  root.addEventListener('wheel', function (e) {
    if (!CONFIG.wheelScroll || detail.classList.contains('nks-open')) return;
    var v = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    e.preventDefault();
    var now = Date.now(); if (now - wheelLock < 420 || Math.abs(v) < 4) return;
    wheelLock = now; stepBy(v > 0 ? 1 : -1);
  }, { passive: false });

  wheel.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { stepBy(1); e.preventDefault(); }
    if (e.key === 'ArrowLeft') { stepBy(-1); e.preventDefault(); }
  });
  document.addEventListener('keydown', function (e) {
    var open = detail.classList.contains('nks-open');
    if (e.key === 'Escape' && open) closeDetail();
    else if ((open || root.contains(document.activeElement)) && e.key === 'ArrowRight') stepBy(1);
    else if ((open || root.contains(document.activeElement)) && e.key === 'ArrowLeft') stepBy(-1);
  });

  window.addEventListener('resize', render);
  render();
})();
