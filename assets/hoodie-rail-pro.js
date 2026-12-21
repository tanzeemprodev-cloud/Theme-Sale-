(() => {
  "use strict";
  const root = document.currentScript.previousElementSibling;
  if (!root || !root.classList.contains("hrl-wrap") || root.dataset.ready) return;
  root.dataset.ready = "true";
  const $ = (s) => root.querySelector(s);
  const products = JSON.parse($(".hrl-data").textContent);
  const artwork = JSON.parse($(".hrl-art-data").textContent);
  // The reference rail repeats five colors. Repeat real collection products only
  // for the visual rail; each copy retains the original product and variants.
  const PRODUCTS = products.length ? Array.from({length: Math.max(19, products.length)}, (_, i) => products[i % products.length]) : [];
  const artFor = (product, view) => {
    if (root.dataset.art !== "true") return null;
    const text = [product.railColor, ...product.variants.flatMap(v => v.options)].join(" ").toLowerCase();
    const color = Object.keys(artwork).find(c => text.includes(c)) || (text.includes("gray") ? "grey" : null);
    return color ? artwork[color][view] : null;
  };
  const CFG = { first: 90, pitch: 111, push: 72, height: 470, endAt: 990, turn: 0.34 };
  const stage = $(".hrl-stage"), list = $(".hrl-items"), rail = $(".hrl-rail"), info = $(".hrl-info");
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ease = (t) => t * t * (3 - 2 * t);


  /* ---------- state ---------- */
  // hanger first, so the garment covers it and only the hook and neck show
  const hung = (view, product) => {
    const art = document.createElement("span");
    art.className = `hrl-art hrl-${view}`;
    const hanger = document.createElement("img");
    hanger.className = "hrl-hanger";
    hanger.src = view === "front" ? root.dataset.hangerFront : root.dataset.hangerSide;
    hanger.alt = "";
    const cloth = document.createElement("img");
    cloth.className = "hrl-cloth";
    const originalArt = artFor(product, view);
    cloth.src = originalArt || product.images[view === "front" ? 0 : Math.min(1, product.images.length - 1)] || "";
    if (!originalArt) cloth.classList.add("hrl-product-photo");
    cloth.alt = "";
    art.append(hanger, cloth);
    return art;
  };
  const items = PRODUCTS.map((product, i) => {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "hrl-item";
    el.setAttribute("aria-label", product.title);
    el.append(hung("side", product), hung("front", product));
    const tag = document.createElement("span");
    tag.className = "hrl-tag";
    tag.textContent = product.price;
    el.append(tag);
    const sale = product.variants.some(v => v.compare > v.amount);
    if (sale) {
      const badge = document.createElement("span");
      badge.className = "hrl-sale"; badge.textContent = "SALE"; el.append(badge);
    }
    list.append(el);
    return { el, product, name: product.title, price: product.price, sale, i, p: 0, x: 0, angle: 0, spin: 0,
      sideEl: el.children[0], frontEl: el.children[1] };
  });
  if (!items.length) { root.hidden = true; return; }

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
        $(".hrl-price").textContent = on.price;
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
  root.addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (e.key === "Escape") pinned = hover = null;
    if (!step || modal.open) return;
    e.preventDefault();
    const next = items[clamp(pinned ? pinned.i + step : 0, 0, items.length - 1)];
    next.el.focus({ preventScroll: true });
    reveal(next);
    stage.scrollLeft = 0;
  });

  /* ---------- Shopify product quick photoIndex ---------- */
  const modal = $(".hrl-modal");
  let current, choice = [], qty = 1, photoIndex = 0;
  const variant = () => current.product.variants.find(v => v.options.every((o,i) => o === choice[i]));
  const images = () => {
    const p = current.product, v = variant();
    return [...new Set([...(v && v.image ? [v.image] : []), ...p.images])];
  };
  function paint() {
    const p = current.product, v = variant(), pics = images();
    const img = $(".hrl-m-img");
    img.src = pics[photoIndex] || "";
    img.alt = p.title;
    $(".hrl-m-title").textContent = p.title;
    $(".hrl-m-price-value").textContent = v ? v.price : p.price;
    $(".hrl-m-sale").hidden = !(v && v.compare > v.amount);
    $(".hrl-m-desc").textContent = p.description;
    $(".hrl-m-qty").textContent = qty;
    $(".hrl-m-add").disabled = !v || !v.available;
    $(".hrl-m-add").textContent = !v || !v.available ? "Sold out" : "Add to cart · " + v.price + " / item";
    root.querySelectorAll(".hrl-option button").forEach(b => {
      b.setAttribute("aria-pressed", choice[Number(b.dataset.index)] === b.dataset.value);
    });
    root.querySelectorAll("[data-nav]").forEach(b => b.hidden = pics.length < 2);
  }
  function openModal(it) {
    current = it;
    const p = it.product, v = p.variants.find(v => v.available) || p.variants[0];
    if (!v) return;
    choice = [...v.options]; qty = 1; photoIndex = 0;
    const options = $(".hrl-m-options");
    options.replaceChildren();
    p.options.forEach((name, i) => {
      const row = document.createElement("div"); row.className = "hrl-option";
      const label = document.createElement("label"); label.textContent = name; row.append(label);
      [...new Set(p.variants.map(v => v.options[i]))].forEach(value => {
        const b = document.createElement("button"); b.type = "button"; b.textContent = value;
        b.dataset.index = i; b.dataset.value = value; row.append(b);
      });
      options.append(row);
    });
    $(".hrl-m-msg").textContent = "";
    paint(); modal.showModal();
  }
  modal.addEventListener("click", async e => {
    if (e.target === modal) return modal.close();
    const b = e.target.closest("button");
    if (!b) return;
    if (b.classList.contains("hrl-m-close")) return modal.close();
    if (b.classList.contains("hrl-m-add")) {
      const v = variant();
      if (!v || !v.available) return;
      b.disabled = true;
      try {
        const res = await fetch(root.dataset.root.replace(/\/$/, "") + "/cart/add.js", {
          method: "POST", headers: {"Content-Type":"application/json", "Accept":"application/json"},
          body: JSON.stringify({items:[{id:v.id, quantity:qty}]})
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.description || "Could not add to cart.");
        $(".hrl-m-msg").textContent = "Added to cart successfully.";
        document.dispatchEvent(new CustomEvent("cart:refresh"));
      } catch (err) { $(".hrl-m-msg").textContent = err.message; }
      finally { b.disabled = false; }
      return;
    }
    if (b.dataset.nav) {
      const n = images().length;
      if (n) photoIndex = (photoIndex + Number(b.dataset.nav) + n) % n;
    } else if (b.dataset.step) qty = clamp(qty + Number(b.dataset.step), 1, 99);
    else if (b.dataset.index !== undefined) { choice[Number(b.dataset.index)] = b.dataset.value; photoIndex = 0; }
    $(".hrl-m-msg").textContent = ""; paint();
  });
  modal.addEventListener("close", () => { pinned = hover = null; });
  new ResizeObserver(resize).observe(stage);
  resize();
  requestAnimationFrame(frame);
})();
