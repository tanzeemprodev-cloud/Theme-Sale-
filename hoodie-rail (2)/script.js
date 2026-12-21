(() => {
  "use strict";
  // Measurements taken from the video on a 1280px-wide screen
  const CFG = { first: 90, pitch: 111, push: 72, height: 470, endAt: 990, turn: 0.34 };
  // One entry per colour: change prices here.
  const VARIANTS = {
    navy: { name: "Navy Hoodie", price: 179 },
    grey: { name: "Grey Hoodie", price: 169 },
    black: { name: "Black Hoodie", price: 199 },
    cream: { name: "Cream Hoodie", price: 189 },
    olive: { name: "Olive Hoodie", price: 209 }
  };
  const PRODUCTS = Array.from({ length: 19 }, (_, i) => {
    const color = Object.keys(VARIANTS)[i % 5];
    return { ...VARIANTS[color], type: "hoodie", color, sale: i % 4 === 1 };
  });
  const photoSrc = (view, color) => `images/${view}-${color}.png`;

  const $ = (s) => document.querySelector(s);
  const stage = $(".hrl-stage"), list = $(".hrl-items"), rail = $(".hrl-rail"), info = $(".hrl-info");
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ease = (t) => t * t * (3 - 2 * t);


  /* ---------- state ---------- */
  // hanger first, so the garment covers it and only the hook and neck show
  const hung = (view, color) => `<span class="hrl-art hrl-${view}">
    <img class="hrl-hanger" src="images/hanger-${view}.png" alt="" draggable="false">
    <img class="hrl-cloth" src="${photoSrc(view, color)}" alt="" draggable="false"></span>`;

  const items = PRODUCTS.map(({ name, type, color, price, sale }, i) => {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "hrl-item";
    el.setAttribute("aria-label", `${name}, $${price}${sale ? ", on sale" : ""}`);
    el.innerHTML = hung("side", color) + hung("front", color) +
      '<span class="hrl-tag">$' + price + '</span>' +
      (sale ? '<span class="hrl-sale">SALE</span>' : '');
    list.append(el);
    return { el, name, type, color, price, sale, i, p: 0, x: 0, angle: 0, spin: 0,
      sideEl: el.children[0], frontEl: el.children[1] };
  });

  let scale = 1, view = 1280, max = 0, scroll = 0, target = 0, fling = 0;
  let hover = null, pinned = null, shown, drag = null;
  let start = performance.now(), last = start;
  const active = () => (drag && drag.moved ? null : hover || pinned);
  const railY = (x) => 178 - 36 * ((x - view / 2) / (view / 2)) ** 2;

  function resize() {
    const w = stage.clientWidth;
    scale = clamp(w / 1280, 0.68, 1.5);
    view = w / scale;
    const end = view * (CFG.endAt / 1280);
    max = Math.max(0, CFG.first + (items.length - 1) * CFG.pitch - end);
    target = clamp(target, 0, max);
    stage.style.height = `${CFG.height * scale}px`;
    list.style.transform = `scale(${scale})`;
    rail.setAttribute("viewBox", `0 0 ${view} ${CFG.height}`);
    rail.firstElementChild.setAttribute("d", `M-20 140Q${view / 2} 216 ${view + 20} 140`);
  }

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.033);
    last = now;
    if (!drag && Math.abs(fling) > 5) {
      target = clamp(target + fling * dt, 0, max);
      fling *= Math.exp(-4 * dt);
    }
    const prev = scroll;
    scroll += (target - scroll) * (1 - Math.exp(-12 * dt));
    const speed = dt ? (prev - scroll) / dt : 0;
    const on = active();
    let shift = 0;

    for (const it of items) {
      it.p = clamp(it.p + (it === on ? dt : -dt) / CFG.turn, 0, 1);
      const e = ease(it.p);
      // the turned piece moves by one push, everything to its right by two
      it.x = CFG.first + it.i * CFG.pitch - scroll + shift + CFG.push * e;
      shift += CFG.push * 2 * e;

      // damped spring: garments lag behind the rail, then settle
      const goal = clamp(speed * 0.008, -9, 9) * (1 - e);
      it.spin += ((goal - it.angle) * 90 - it.spin * 9) * dt;
      it.angle += it.spin * dt;

      const intro = clamp((now - start - it.i * 70) / 450, 0, 1);
      it.el.style.opacity = intro;
      it.el.style.transform = `translate(${it.x}px,${railY(it.x) - (1 - ease(intro)) * 24}px) rotate(${it.angle}deg)`;
      it.el.style.zIndex = it === on ? 2 : 1;

      // turn: side squeezes thin, then front opens out
      const a = clamp(it.p * 2, 0, 1), b = clamp(it.p * 2 - 1, 0, 1);
      it.sideEl.style.transform = `scaleX(${1 - 0.88 * ease(a)})`;
      it.sideEl.style.opacity = 1 - clamp(b * 2, 0, 1);
      it.frontEl.style.transform = `scaleX(${0.4 + 0.6 * ease(b)})`;
      it.frontEl.style.opacity = clamp(b * 1.6, 0, 1);
    }

    if (on !== shown) {
      shown = on;
      info.classList.toggle("is-on", !!on);
      if (on) {
        $(".hrl-name").textContent = on.sale ? `${on.name} · Sale` : on.name;
        $(".hrl-price").textContent = `$${on.price}.00`;
      }
    }
    $(".hrl-progress span").style.transform = `translateX(${max ? (scroll / max) * 72 : 0}px)`;
    requestAnimationFrame(frame);
  }

  /* ---------- input ---------- */
  function hit(event) {
    const box = stage.getBoundingClientRect();
    const x = (event.clientX - box.left) / scale, y = (event.clientY - box.top) / scale;
    const reach = (it) => (it === hover || it === pinned ? 108 : CFG.pitch / 2);
    return items.find((it) => Math.abs(x - it.x) <= reach(it) &&
      y > railY(it.x) && y < railY(it.x) + 270) || null;
  }

  stage.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    fling = 0;
    drag = { x: e.clientX, y: e.clientY, from: target, lastX: e.clientX, t: e.timeStamp, v: 0, moved: false };
    stage.setPointerCapture(e.pointerId);
  });

  stage.addEventListener("pointermove", (e) => {
    if (drag) {
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) > 6) {
        drag.moved = true;
        pinned = hover = null;
        stage.classList.add("is-drag");
      }
      if (!drag.moved) return;
      target = clamp(drag.from - dx / scale, 0, max);
      drag.v = (drag.lastX - e.clientX) / scale / Math.max(e.timeStamp - drag.t, 8) * 1000;
      drag.lastX = e.clientX;
      drag.t = e.timeStamp;
    } else if (e.pointerType === "mouse") {
      hover = hit(e);
      stage.classList.toggle("is-over", !!hover);
    }
  });

  function release(e) {
    if (!drag) return;
    if (drag.moved) fling = e.timeStamp - drag.t < 80 ? clamp(drag.v, -2500, 2500) : 0;
    else if (e.type === "pointerup") {
      const it = hit(e);
      hover = null;
      pinned = it;
      if (it) setTimeout(() => openModal(it));
    }
    drag = null;
    stage.classList.remove("is-drag");
  }
  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);
  stage.addEventListener("pointerleave", () => { if (!drag) hover = null; });

  stage.addEventListener("wheel", (e) => {
    if (e.ctrlKey) return;
    const unit = e.deltaMode === 1 ? 32 : 1;
    const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * unit;
    const next = clamp(target + d / scale, 0, max);
    if (next === target) return; // at an end: let the page scroll
    e.preventDefault();
    fling = 0;
    pinned = hover = null;
    target = next;
  }, { passive: false });

  function reveal(it) {
    pinned = it;
    const x = CFG.first + it.i * CFG.pitch;
    target = clamp(target, x - view + 220, x - 100);
    target = clamp(target, 0, max);
  }
  items.forEach((it) => it.el.addEventListener("focus", () => {
    if (it.el.matches(":focus-visible")) reveal(it);
  }));
  // Enter / Space on a focused piece (pointer clicks are handled above)
  items.forEach((it) => it.el.addEventListener("click", (e) => {
    if (e.detail === 0) openModal(it);
  }));
  document.addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (e.key === "Escape") pinned = hover = null;
    if (!step || modal.open) return;
    e.preventDefault();
    const next = items[clamp(pinned ? pinned.i + step : 0, 0, items.length - 1)];
    next.el.focus({ preventScroll: true });
    reveal(next);
    stage.scrollLeft = 0;
  });

  /* ---------- product popup ---------- */
  const DESC = {
    hoodie: "Heavyweight fleece hoodie with a relaxed, oversized cut, lined hood and front pocket.",
    sweat: "Soft brushed-fleece sweatshirt with a ribbed neckline, cuffs and hem.",
    blazer: "Unstructured blazer with a clean lapel and two buttons. Easy to layer.",
    tee: "Dense cotton T-shirt with a boxy fit that keeps its shape."
  };
  const modal = $(".hrl-modal"), cart = [];
  let current, choice;

  const VIEWS = ["front", "side"];

  function paint() {
    $(".hrl-m-img").src = photoSrc(choice.view, choice.color);
    $(".hrl-m-img").alt = `${VARIANTS[choice.color].name}, ${choice.view} view`;
    modal.querySelectorAll("[data-color],[data-size]").forEach((b) => {
      const [key, value] = Object.entries(b.dataset)[0];
      b.setAttribute("aria-pressed", choice[key] === value);
    });
    $(".hrl-m-color").textContent = choice.color;
    $(".hrl-m-qty").textContent = choice.qty;
    $(".hrl-m-add").textContent = `Add to cart · $${choice.qty * VARIANTS[choice.color].price}.00`;
    $(".hrl-m-title").textContent = VARIANTS[choice.color].name;
    $(".hrl-m-price").firstChild.textContent = `$${VARIANTS[choice.color].price}.00 `;
    $(".hrl-m-sale").hidden = !choice.sale;
  }

  function openModal(it) {
    current = it;
    choice = { view: "front", color: it.color, size: "M", qty: 1, sale: it.sale };
        $(".hrl-m-desc").textContent = DESC[it.type];
    $(".hrl-m-msg").textContent = "";
    paint();
    modal.showModal();
  }

  modal.addEventListener("click", (e) => {
    if (e.target === modal) return modal.close(); // backdrop
    const b = e.target.closest("button");
    if (!b) return;
    if (b.classList.contains("hrl-m-close")) return modal.close();
    if (b.classList.contains("hrl-m-add")) {
      cart.push({ name: VARIANTS[choice.color].name, price: VARIANTS[choice.color].price, color: choice.color, size: choice.size, qty: choice.qty });
      const total = cart.reduce((n, x) => n + x.qty, 0);
      $(".hrl-m-msg").textContent = `Added: ${choice.qty} × ${VARIANTS[choice.color].name} (${choice.size}). Cart: ${total} items, $${cart.reduce((n, x) => n + x.qty * x.price, 0)}.00`;
      return;
    }
    if (b.dataset.nav) {
      const i = VIEWS.indexOf(choice.view);
      choice.view = VIEWS[(i + Number(b.dataset.nav) + VIEWS.length) % VIEWS.length];
    } else if (b.dataset.step) choice.qty = clamp(choice.qty + Number(b.dataset.step), 1, 10);
    else Object.assign(choice, b.dataset);
    $(".hrl-m-msg").textContent = "";
    paint();
  });
  modal.addEventListener("close", () => { pinned = hover = null; });

  new ResizeObserver(resize).observe(stage);
  resize();
  requestAnimationFrame(frame);
})();
