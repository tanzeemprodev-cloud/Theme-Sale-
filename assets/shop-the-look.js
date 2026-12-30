(() => {
  "use strict";

  const PINS = [[46, 28], [36, 59], [78, 95]];

  function formatMoney(cents, format) {
    const amount = Number(cents || 0);
    const withDelims = (value, precision, thousands, decimal) => {
      const fixed = (value / 100).toFixed(precision);
      const parts = fixed.split(".");
      parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, thousands);
      return parts.join(decimal);
    };
    const token = (format || "${{amount}}").match(/\{\{\s*(\w+)\s*\}\}/);
    const key = token ? token[1] : "amount";
    let value = withDelims(amount, 2, ",", ".");
    if (key === "amount_no_decimals") value = withDelims(amount, 0, ",", ".");
    if (key === "amount_with_comma_separator") value = withDelims(amount, 2, ".", ",");
    if (key === "amount_no_decimals_with_comma_separator") value = withDelims(amount, 0, ".", ",");
    if (key === "amount_with_apostrophe_separator") value = withDelims(amount, 2, "'", ".");
    return (format || "${{amount}}").replace(/\{\{\s*\w+\s*\}\}/, value);
  }

  function initLook(host) {
    if (host._stlDestroy) host._stlDestroy();

    const root = host.querySelector(".sl");
    const dataNode = host.querySelector("[data-stl-looks]");
    if (!root || !dataNode) return;

    let LOOKS = [];
    try {
      LOOKS = JSON.parse(dataNode.textContent);
    } catch (error) {
      LOOKS = [];
    }
    if (!LOOKS.length) return;

    const moneyFormat = host.dataset.moneyFormat || "${{amount}}";
    const $ = (s) => root.querySelector(s);
    const stage = $(".sl-stage"), list = $(".sl-list"), pins = $(".sl-pins"), segs = $(".sl-segs"),
      panel = $(".sl-panel"), cursor = $(".sl-cursor"), pause = $(".sl-pause"), bag = $(".sl-bag");
    const N = LOOKS.length, mod = (n) => ((n % N) + N) % N, pad = (n) => String(n).padStart(2, "0");
    const money = (n) => formatMoney(n, moneyFormat);
    const added = new Set();
    const abort = new AbortController();
    const { signal } = abort;
    let current = 0, timer, swipeX = null, swiped = false, trackId = 0, adding = false;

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
      b.innerHTML = `<span class="sl-crop"><img src="${look.photo}" alt="" draggable="false" crossorigin="anonymous"></span>`;
      b.setAttribute("aria-label", `View ${look.name}`);
      const img = b.querySelector("img");
      const apply = () => { fitModel(b, img); syncPins(); };
      img.addEventListener("error", () => {
        if (img.crossOrigin) {
          img.removeAttribute("crossorigin");
          img.src = look.photo;
        }
      }, { signal });
      if (img.complete && img.naturalWidth) apply();
      else img.addEventListener("load", apply, { once: true, signal });
      b.addEventListener("click", () => {
        if (swiped) return;
        if (i === current) setFocus(true);
        else go(i);
      }, { signal });
      $(".sl-track").append(b);
      return b;
    });

    const dots = LOOKS.map((look, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "sl-seg";
      b.innerHTML = `<i></i>${pad(i + 1)}<span>${look.name}</span>`;
      b.addEventListener("click", () => go(i), { signal });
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
      const pieces = look.pieces || [];
      const spots = look.pins || PINS;
      list.innerHTML = pieces.map((p, n) => `<li class="sl-item" data-n="${n}">
      <span class="sl-thumb"><img src="${p.image}" alt="${p.title}"><b>${n + 1}</b></span>
      <p><small>BRAND</small>${p.title}<br>${p.price || money(p.cents)}</p>
      <button type="button" class="sl-add" aria-label="Add ${p.title} to bag">${added.has(`${current}-${n}`) ? "✓" : "+"}</button></li>`).join("");
      pins.innerHTML = pieces.map((p, n) => {
        const spot = spots[n] || PINS[n] || [50, 50];
        return `<button type="button" class="sl-pin" data-n="${n}" style="left:${spot[0]}%;top:${spot[1]}%" aria-label="${p.title}">${n + 1}<span>${p.title}</span></button>`;
      }).join("");
      const sum = pieces.reduce((t, p) => t + Number(p.cents || 0), 0);
      const save = Number(host.dataset.bundleSave || 10);
      $(".sl-top small").textContent = `${pieces.length} ${pieces.length === 1 ? "PIECE" : "PIECES"}`;
      $(".sl-total s").textContent = money(sum);
      $(".sl-total b").textContent = money(Math.round(sum * (100 - save) / 100));
      const allIn = pieces.length > 0 && pieces.every((_, n) => added.has(`${current}-${n}`));
      bag.innerHTML = allIn ? "Added to bag ✓" : `Add full look to bag <span>→</span>`;
      $(".sl-title small").textContent = `LOOK ${pad(current + 1)}`;
      $(".sl-title strong").textContent = look.name;
      const bundle = $(".sl-total p:first-child small");
      if (bundle) bundle.textContent = `Bundle all ${pieces.length} and save ${save}%`;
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

    async function notifyCart(lines, addResponse) {
      const cartUrl = (window.Theme && Theme.routes && Theme.routes.cart_url) || "/cart";
      const cart = await fetch(cartUrl + ".js", { credentials: "same-origin" }).then((res) => res.json());
      try {
        const { CartLinesUpdateEvent } = await import("@shopify/events");
        const deferred = CartLinesUpdateEvent.createPromise();
        bag.dispatchEvent(
          new CartLinesUpdateEvent({
            action: "add",
            context: "product",
            lines,
            promise: deferred.promise,
          })
        );
        deferred.resolve({
          cart: CartLinesUpdateEvent.createCartFromAjaxResponse(cart),
          detail: {
            items: cart.items,
            itemCount: cart.item_count,
            sections: addResponse.sections,
            didError: false,
          },
        });
      } catch (error) {
        const bubble = document.querySelector("[data-cart-count], .cart-bubble__text, cart-icon");
        if (bubble && cart.item_count != null) {
          const countEl = bubble.matches("cart-icon")
            ? bubble.querySelector(".cart-bubble__text, [ref='cartBubbleCount']")
            : bubble;
          if (countEl) countEl.textContent = String(cart.item_count);
        }
        const drawer = document.querySelector("cart-drawer-component")?.closest("theme-drawer");
        drawer?.open?.();
      }
    }

    async function addPieces(indexes) {
      const pieces = LOOKS[current].pieces || [];
      const chosen = indexes.map((n) => pieces[n]).filter(Boolean);
      if (!chosen.length || adding) return;
      adding = true;

      const shopifyItems = chosen.filter((piece) => piece.shopify && piece.variantId);
      if (!shopifyItems.length) {
        indexes.forEach((n) => added.add(`${current}-${n}`));
        fillPanel();
        adding = false;
        return;
      }

      try {
        const sectionIds = [...document.querySelectorAll("cart-items-component")]
          .map((item) => item.dataset.sectionId)
          .filter(Boolean);
        const addUrl = (window.Theme && Theme.routes && Theme.routes.cart_add_url) || "/cart/add.js";
        const lines = shopifyItems.map((piece) => ({
          merchandiseId: String(piece.variantId),
          quantity: 1,
        }));
        const response = await fetch(addUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            items: shopifyItems.map((piece) => ({ id: piece.variantId, quantity: 1 })),
            sections: sectionIds.join(","),
          }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.description || "Could not add to cart");
        await notifyCart(lines, data);
        indexes.forEach((n) => added.add(`${current}-${n}`));
        fillPanel();
      } catch (error) {
        fillPanel();
      }
      adding = false;
    }

    segs.addEventListener("animationend", (e) => {
      if (e.animationName === "sl-fill") go(current + 1);
    }, { signal });
    $(".sl-prev").addEventListener("click", () => go(current - 1), { signal });
    $(".sl-next").addEventListener("click", () => go(current + 1), { signal });
    pause.addEventListener("click", () => { userPaused = !userPaused; syncPlay(); }, { signal });
    $(".sl-close").addEventListener("click", () => setFocus(false), { signal });

    root.addEventListener("pointerover", (e) => {
      const el = e.target.closest("[data-n]");
      if (e.pointerType === "mouse") hot(el ? el.dataset.n : null);
    }, { signal });
    pins.addEventListener("click", (e) => {
      const pin = e.target.closest(".sl-pin");
      if (!pin) return;
      hot(pin.dataset.n);
      list.children[pin.dataset.n]?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, { signal });
    list.addEventListener("click", (e) => {
      const add = e.target.closest(".sl-add");
      if (!add) return;
      addPieces([Number(add.parentElement.dataset.n)]);
    }, { signal });
    bag.addEventListener("click", () => {
      addPieces((LOOKS[current].pieces || []).map((_, n) => n));
    }, { signal });

    stage.addEventListener("pointerdown", (e) => { swipeX = e.clientX; swiped = false; }, { signal });
    stage.addEventListener("pointerup", (e) => {
      const dx = swipeX === null ? 0 : e.clientX - swipeX;
      swipeX = null;
      if (Math.abs(dx) > 40 && !root.classList.contains("sl-focus")) {
        swiped = true;
        go(current - Math.sign(dx));
      }
    }, { signal });
    stage.addEventListener("pointercancel", () => { swipeX = null; }, { signal });
    stage.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      const box = stage.getBoundingClientRect();
      cursor.style.transform = `translate(${e.clientX - box.left}px,${e.clientY - box.top}px)`;
      cursor.classList.add("is-on");
      cursor.classList.toggle("is-view", e.target === models[current] && !root.classList.contains("sl-focus"));
    }, { signal });
    stage.addEventListener("pointerleave", () => cursor.classList.remove("is-on"), { signal });

    document.addEventListener("keydown", (e) => {
      if (!host.isConnected) return;
      const box = host.getBoundingClientRect();
      const visible = box.bottom > 0 && box.top < window.innerHeight;
      if (!visible) return;
      if (e.key === "Escape") setFocus(false);
      if (root.classList.contains("sl-focus")) return;
      if (e.key === "ArrowLeft") go(current - 1);
      if (e.key === "ArrowRight") go(current + 1);
    }, { signal });
    addEventListener("resize", () => { syncPins(); }, { signal });

    place();
    fillPanel();
    syncPlay();

    host._stlDestroy = () => {
      abort.abort();
      clearTimeout(timer);
      trackId += 1;
      host._stlDestroy = null;
    };
  }

  function initAll(scope = document) {
    scope.querySelectorAll("[data-stl-root]").forEach(initLook);
  }

  if (!window.__stlBooted) {
    window.__stlBooted = true;
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => initAll());
    } else {
      initAll();
    }
    document.addEventListener("shopify:section:load", (event) => initAll(event.target));
    document.addEventListener("shopify:section:unload", (event) => {
      event.target.querySelectorAll("[data-stl-root]").forEach((section) => section._stlDestroy?.());
    });
  } else {
    initAll();
  }
})();
