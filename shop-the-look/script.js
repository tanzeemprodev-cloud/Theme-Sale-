(() => {
  "use strict";

  /* A look can use any cutout photo. Pieces follow pin order: top, bottom, shoes.
     pins, when set, are percentages of the visible body. */
  const PINS = [[46, 28], [36, 59], [78, 95]];
  const SHOES = ["images/sneakers.png", "Black Sneakers", 199];
  const LOOKS = [
    {
      name: "Studio Day",
      photo: "images/model.png",
      pieces: [
        ["images/sweatshirt.png", "Burgundy Sweatshirt", 199],
        ["images/jeans.png", "Grey Wide-Leg Jeans", 149],
        SHOES
      ]
    },
    {
      name: "Off Duty",
      photo: "images/model-navy.png",
      pieces: [
        ["images/sweatshirt-navy.png", "Navy Sweatshirt", 189],
        ["images/jeans-indigo.png", "Indigo Wide-Leg Jeans", 159],
        SHOES
      ]
    },
    {
      name: "City Layers",
      photo: "images/model-olive.png",
      pieces: [
        ["images/sweatshirt-olive.png", "Olive Sweatshirt", 189],
        ["images/jeans.png", "Grey Wide-Leg Jeans", 149],
        SHOES
      ]
    },
    {
      name: "Gallery Daytime",
      photo: "images/model-cream.png",
      pieces: [
        ["images/sweatshirt-cream.png", "Cream Sweatshirt", 179],
        ["images/jeans-stone.png", "Stone Wide-Leg Jeans", 159],
        SHOES
      ]
    },
    {
      name: "Park Run",
      photo: "images/model-charcoal.png",
      pieces: [
        ["images/sweatshirt-charcoal.png", "Charcoal Sweatshirt", 189],
        ["images/jeans-black.png", "Black Wide-Leg Jeans", 169],
        SHOES
      ]
    },
    {
      name: "Night Shift",
      photo: "images/model-black.png",
      pieces: [
        ["images/sweatshirt-black.png", "Black Sweatshirt", 199],
        ["images/jeans-black.png", "Black Wide-Leg Jeans", 169],
        SHOES
      ]
    }
  ];

  const root = document.querySelector(".sl"), $ = (s) => root.querySelector(s);
  const stage = $(".sl-stage"), list = $(".sl-list"), pins = $(".sl-pins"), segs = $(".sl-segs"),
    panel = $(".sl-panel"), cursor = $(".sl-cursor"), pause = $(".sl-pause"), bag = $(".sl-bag");
  const N = LOOKS.length, mod = (n) => ((n % N) + N) % N, pad = (n) => String(n).padStart(2, "0");
  const money = (n) => `$${n.toFixed(2)}`;
  const added = new Set();
  let current = 0, timer, swipeX = null, swiped = false, trackId = 0;

  function frameOf(img) {
    const w = img.naturalWidth, h = img.naturalHeight;
    const sw = 180, sh = Math.max(1, Math.round(h * (sw / w)));
    const c = document.createElement("canvas");
    c.width = sw;
    c.height = sh;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, sw, sh);
    const data = ctx.getImageData(0, 0, sw, sh).data;
    let minX = sw, minY = sh, maxX = 0, maxY = 0, n = 0;
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        if (data[(y * sw + x) * 4 + 3] > 24) {
          n++;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (!n) return null;
    const padX = Math.max(1, (maxX - minX) * 0.025);
    const padY = Math.max(1, (maxY - minY) * 0.015);
    minX = Math.max(0, minX - padX);
    minY = Math.max(0, minY - padY);
    maxX = Math.min(sw - 1, maxX + padX);
    maxY = Math.min(sh - 1, maxY + padY);
    return { l: minX / sw, t: minY / sh, w: (maxX - minX) / sw, h: (maxY - minY) / sh };
  }

  function fitModel(button, img) {
    let box = null;
    try { box = frameOf(img); } catch (e) { box = null; }
    if (!box) box = { l: 0, t: 0, w: 1, h: 1 };
    const ratio = (img.naturalWidth * box.w) / (img.naturalHeight * box.h);
    button.style.setProperty("--r", ratio.toFixed(4));
    img.style.setProperty("--cw", `${100 / box.w}%`);
    img.style.setProperty("--ch", `${100 / box.h}%`);
    img.style.setProperty("--cx", `${(-box.l / box.w) * 100}%`);
    img.style.setProperty("--cy", `${(-box.t / box.h) * 100}%`);
  }

  const models = LOOKS.map((look, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "sl-model";
    b.innerHTML = `<span class="sl-crop"><img src="${look.photo}" alt="" draggable="false"></span>`;
    b.setAttribute("aria-label", `View ${look.name}`);
    const img = b.querySelector("img");
    const apply = () => { fitModel(b, img); syncPins(); };
    if (img.complete && img.naturalWidth) apply();
    else img.addEventListener("load", apply, { once: true });
    b.addEventListener("click", () => {
      if (swiped) return;
      if (i === current) setFocus(true);
      else go(i);
    });
    $(".sl-track").append(b);
    return b;
  });

  const dots = LOOKS.map((look, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "sl-seg";
    b.innerHTML = `<i></i>${pad(i + 1)}<span>${look.name}</span>`;
    b.addEventListener("click", () => go(i));
    segs.append(b);
    return b;
  });

  function place() {
    models.forEach((m, i) => {
      const pos = mod(i - current + 2) - 2;
      const jump = Math.abs(pos - Number(m.dataset.pos || pos)) > 3;
      m.classList.toggle("is-jump", jump);
      m.dataset.pos = pos;
      m.tabIndex = pos === 3 ? -1 : 0;
      if (jump) { m.offsetWidth; m.classList.remove("is-jump"); }
    });
    dots.forEach((d, i) => d.classList.toggle("is-on", i === current));
  }

  function fillPanel() {
    const look = LOOKS[current];
    const pieces = look.pieces;
    const spots = look.pins || PINS;
    list.innerHTML = pieces.map((p, n) => `<li class="sl-item" data-n="${n}">
      <span class="sl-thumb"><img src="${p[0]}" alt="${p[1]}"><b>${n + 1}</b></span>
      <p><small>BRAND</small>${p[1]}<br>${money(p[2])}</p>
      <button type="button" class="sl-add" aria-label="Add ${p[1]} to bag">${added.has(`${current}-${n}`) ? "✓" : "+"}</button></li>`).join("");
    pins.innerHTML = pieces.map((p, n) => `<button type="button" class="sl-pin" data-n="${n}" style="left:${spots[n][0]}%;top:${spots[n][1]}%" aria-label="${p[1]}">${n + 1}<span>${p[1]}</span></button>`).join("");
    const sum = pieces.reduce((t, p) => t + p[2], 0);
    $(".sl-top small").textContent = `${pieces.length} ${pieces.length === 1 ? "PIECE" : "PIECES"}`;
    $(".sl-total s").textContent = money(sum);
    $(".sl-total b").textContent = money(sum * 0.9);
    const allIn = pieces.every((_, n) => added.has(`${current}-${n}`));
    bag.innerHTML = allIn ? "Added to bag ✓" : `Add full look to bag <span>→</span>`;
    $(".sl-title small").textContent = `LOOK ${pad(current + 1)}`;
    $(".sl-title strong").textContent = look.name;
    syncPins();
  }

  function syncPins() {
    const m = models[current];
    if (!m) return;
    const sb = stage.getBoundingClientRect();
    const mb = m.getBoundingClientRect();
    pins.style.left = `${mb.left - sb.left}px`;
    pins.style.top = `${mb.top - sb.top}px`;
    pins.style.width = `${mb.width}px`;
    pins.style.height = `${mb.height}px`;
  }

  function trackPins(ms = 800) {
    const id = ++trackId;
    const t0 = performance.now();
    const frame = (now) => {
      if (id !== trackId) return;
      syncPins();
      if (now - t0 < ms) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  function go(next) {
    next = mod(next);
    if (next === current) return;
    current = next;
    place();
    panel.classList.add("sl-swap");
    clearTimeout(timer);
    timer = setTimeout(() => { fillPanel(); list.offsetWidth; panel.classList.remove("sl-swap"); }, 380);
    trackPins();
  }

  function setFocus(on) {
    root.classList.toggle("sl-focus", on);
    syncPlay();
    cursor.classList.remove("is-view");
    trackPins();
    (on ? $(".sl-close") : models[current]).focus({ preventScroll: true });
  }

  let userPaused = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function syncPlay() {
    root.classList.toggle("sl-paused", userPaused || root.classList.contains("sl-focus"));
    pause.textContent = userPaused ? "▶" : "❚❚";
    pause.setAttribute("aria-label", userPaused ? "Play autoplay" : "Pause autoplay");
  }

  function hot(n) {
    root.querySelectorAll("[data-n]").forEach((el) => el.classList.toggle("is-hot", el.dataset.n === n));
  }

  segs.addEventListener("animationend", (e) => {
    if (e.animationName === "sl-fill") go(current + 1);
  });
  $(".sl-prev").addEventListener("click", () => go(current - 1));
  $(".sl-next").addEventListener("click", () => go(current + 1));
  pause.addEventListener("click", () => { userPaused = !userPaused; syncPlay(); });
  $(".sl-close").addEventListener("click", () => setFocus(false));

  root.addEventListener("pointerover", (e) => {
    const el = e.target.closest("[data-n]");
    if (e.pointerType === "mouse") hot(el ? el.dataset.n : null);
  });
  pins.addEventListener("click", (e) => {
    const pin = e.target.closest(".sl-pin");
    if (!pin) return;
    hot(pin.dataset.n);
    list.children[pin.dataset.n]?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
  list.addEventListener("click", (e) => {
    const add = e.target.closest(".sl-add");
    if (!add) return;
    added.add(`${current}-${add.parentElement.dataset.n}`);
    fillPanel();
  });
  bag.addEventListener("click", () => {
    LOOKS[current].pieces.forEach((_, n) => added.add(`${current}-${n}`));
    fillPanel();
  });

  stage.addEventListener("pointerdown", (e) => { swipeX = e.clientX; swiped = false; });
  stage.addEventListener("pointerup", (e) => {
    const dx = swipeX === null ? 0 : e.clientX - swipeX;
    swipeX = null;
    if (Math.abs(dx) > 40 && !root.classList.contains("sl-focus")) {
      swiped = true;
      go(current - Math.sign(dx));
    }
  });
  stage.addEventListener("pointercancel", () => { swipeX = null; });
  stage.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const box = stage.getBoundingClientRect();
    cursor.style.transform = `translate(${e.clientX - box.left}px,${e.clientY - box.top}px)`;
    cursor.classList.add("is-on");
    cursor.classList.toggle("is-view", e.target === models[current] && !root.classList.contains("sl-focus"));
  });
  stage.addEventListener("pointerleave", () => cursor.classList.remove("is-on"));

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") setFocus(false);
    if (root.classList.contains("sl-focus")) return;
    if (e.key === "ArrowLeft") go(current - 1);
    if (e.key === "ArrowRight") go(current + 1);
  });
  addEventListener("resize", () => { syncPins(); });

  place();
  fillPanel();
  syncPlay();
})();
