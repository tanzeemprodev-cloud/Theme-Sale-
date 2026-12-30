(() => {
  "use strict";

  const CONFIG = { wheelScroll: true };
  const COLOR_NAMES = {
    black: "#161616",
    white: "#f2f0ec",
    ivory: "#efe6d6",
    cream: "#e8d7b8",
    beige: "#d8c3a5",
    brown: "#6b4a2b",
    tan: "#c4a574",
    olive: "#4d5434",
    sage: "#6d7550",
    green: "#2f5d3a",
    clay: "#a35634",
    terracotta: "#a35634",
    orange: "#d06a2b",
    red: "#9d1c1c",
    burgundy: "#6e2430",
    pink: "#d48aa0",
    purple: "#5b3a78",
    blue: "#1d4e89",
    navy: "#151d36",
    teal: "#176674",
    tide: "#176674",
    grey: "#8d8b88",
    gray: "#8d8b88",
    silver: "#c5c3bf",
    gold: "#c6a15b",
    yellow: "#d4b44a",
  };

  function parseColor(value) {
    const raw = String(value || "").trim();
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw)) {
      const hex = raw.length === 4 ? "#" + raw[1] + raw[1] + raw[2] + raw[2] + raw[3] + raw[3] : raw;
      return {
        r: parseInt(hex.slice(1, 3), 16),
        g: parseInt(hex.slice(3, 5), 16),
        b: parseInt(hex.slice(5, 7), 16),
        hex,
      };
    }
    const rgb = raw.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (rgb) {
      const r = Number(rgb[1]);
      const g = Number(rgb[2]);
      const b = Number(rgb[3]);
      const hex = "#" + [r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("");
      return { r, g, b, hex };
    }
    return null;
  }

  function namedColor(label) {
    const key = String(label || "").trim().toLowerCase();
    if (COLOR_NAMES[key]) return COLOR_NAMES[key];
    const hit = Object.keys(COLOR_NAMES).find((name) => key.includes(name));
    return hit ? COLOR_NAMES[hit] : "#161616";
  }

  function themeFromColor(value) {
    const parsed = parseColor(value) || parseColor("#161616");
    const mix = (channel) => Math.round(channel * 0.16 + 236 * 0.84);
    const bg = "#" + [mix(parsed.r), mix(parsed.g), mix(parsed.b)].map((n) => n.toString(16).padStart(2, "0")).join("");
    return {
      accent: parsed.hex,
      bg,
      glow: "rgba(" + parsed.r + "," + parsed.g + "," + parsed.b + ",.34)",
    };
  }

  function expandSlides(products) {
    const slides = [];
    products.forEach((product) => {
      const colors = product.colors || [];
      if (!colors.length) {
        const theme = themeFromColor(product.accent || namedColor(product.kicker || product.title));
        slides.push({ ...product, ...theme });
        return;
      }
      colors.forEach((color) => {
        const theme = themeFromColor(color.swatch || namedColor(color.label));
        slides.push({
          ...product,
          ...theme,
          kicker: color.label,
          color: color.label,
          img: color.img || product.img,
          sizes: color.sizes && color.sizes.length ? color.sizes : product.sizes,
          available: color.available,
          variantId: color.variantId || product.variantId,
        });
      });
    });
    return slides;
  }

  function initSlider(section) {
    if (!section || section.dataset.nksReady === "true") return;
    const root = section.querySelector(".nks-root");
    const dataEl = section.querySelector("[data-nks-products]");
    if (!root || !dataEl) return;

    let PRODUCTS = [];
    try {
      PRODUCTS = JSON.parse(dataEl.textContent || "[]");
    } catch (error) {
      PRODUCTS = [];
    }
    PRODUCTS = expandSlides(PRODUCTS);
    if (!PRODUCTS.length) return;

    section.dataset.nksReady = "true";
    const abort = new AbortController();
    const { signal } = abort;
    section._nksDestroy = () => {
      abort.abort();
      section.dataset.nksReady = "false";
    };

    const $ = (selector) => root.querySelector(selector);
    const stage = $(".nks-stage");
    const wheel = $(".nks-wheel");
    const detail = $(".nks-detail");
    const elTitle = $(".nks-title");
    const elPrice = $(".nks-price");
    const elCount = $(".nks-count");
    const rail = $(".nks-rail");
    const thumbs = $(".nks-thumbs");
    const sizesBox = $(".nks-sizes");
    const detailSizes = $(".nks-dsizes");
    const addButton = $(".nks-add");

    const N = PRODUCTS.length;
    const H = N / 2;
    let pos = 0;
    let target = 0;
    let active = -1;
    let size = null;
    let raf = 0;
    let wheelLock = 0;
    let lastFocus = null;
    let lockActive = false;
    let adding = false;
    const shoeEls = [];

    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const pad = (n) => (n < 10 ? "0" : "") + n;
    const mod = (a) => ((a % N) + N) % N;
    const wrapD = (d) => d - N * Math.round(d / N);
    const plain = (s) => String(s || "").replace("\n", " ");

    $(".nks-wto").textContent = pad(N);
    wheel.setAttribute("aria-valuemax", String(N));

    PRODUCTS.forEach((p, i) => {
      const el = document.createElement("div");
      el.className = "nks-shoe";
      el.tabIndex = 0;
      el.setAttribute("aria-label", plain(p.name));
      el.innerHTML =
        '<div class="nks-float"><span class="nks-shadow"></span><img alt="" draggable="false" src="' +
        p.img +
        '"></div>';
      const fl = el.firstChild;
      const delay = -i * 0.9 + "s";
      fl.style.setProperty("--nks-d", delay);
      fl.firstChild.style.setProperty("--nks-d", delay);
      el.addEventListener(
        "keydown",
        (e) => {
          if (e.key === "Enter") {
            if (i === active) openDetail();
            else goTo(i);
          }
        },
        { signal }
      );
      stage.appendChild(el);
      shoeEls.push(el);
    });

    function place(d) {
      let x;
      let y;
      let s;
      let o;
      if (d >= 0) {
        const k = (1 - Math.pow(0.6, d)) / 0.4;
        x = 68 + 14 * k;
        y = 42 - 16 * k;
        s = Math.pow(0.56, d);
        o = clamp((H - d) / 0.9, 0, 1);
      } else {
        const a = -d;
        x = 68 - 10 * a;
        y = 42 + 20 * a;
        s = Math.pow(0.78, a);
        o = clamp((H - a) / 0.9, 0, 1);
      }
      return { x, y, s, o };
    }

    function render() {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      const mob = w < 640;
      for (let i = 0; i < N; i++) {
        const d = wrapD(i - pos);
        const p = place(d);
        const el = shoeEls[i];
        let px = p.x;
        let py = p.y;
        let sc = p.s;
        if (mob) {
          px = 50 + (p.x - 66) * 0.32;
          const t = clamp((p.y - 24) / 56, 0, 1);
          py = 58 + t * 18;
          sc = p.s * 0.7;
        }
        el.style.transform =
          "translate(" +
          ((px / 100) * w).toFixed(1) +
          "px," +
          ((py / 100) * h).toFixed(1) +
          "px) translate(-50%,-50%) scale(" +
          sc.toFixed(3) +
          ")";
        el.style.opacity = p.o.toFixed(3);
        el.style.zIndex = String(100 - Math.round(Math.abs(d) * 10));
        el.style.pointerEvents = p.o < 0.2 ? "none" : "auto";
        el.style.visibility = p.o < 0.01 ? "hidden" : "visible";
      }
      wheel.style.setProperty("--nks-wx", (-pos * 90).toFixed(1) + "px");
      if (!lockActive) {
        const idx = mod(Math.round(pos));
        if (idx !== active) setActive(idx);
      }
    }

    function loop() {
      const diff = target - pos;
      if (Math.abs(diff) < 0.0008) {
        pos = target;
        lockActive = false;
        render();
        raf = 0;
        return;
      }
      pos += diff * 0.11;
      render();
      raf = requestAnimationFrame(loop);
    }
    function kick() {
      if (!raf) raf = requestAnimationFrame(loop);
    }

    function goTo(i) {
      const base = Math.round(target);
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

    function currentProduct() {
      return PRODUCTS[active] || PRODUCTS[0];
    }

    function selectedSize() {
      const product = currentProduct();
      return (product.sizes || []).find((item) => item.label === size) || null;
    }

    function setActive(i) {
      active = i;
      const p = PRODUCTS[i];
      elTitle.textContent = p.name;
      elPrice.textContent = p.price;
      elCount.textContent = pad(i + 1) + " / " + pad(N);
      $(".nks-kicker").textContent = p.kicker || "";
      $(".nks-blurb").textContent = p.blurb || "";
      $(".nks-dkicker").textContent = p.kicker || "";
      $(".nks-dblurb").textContent = p.blurb || "";
      root.style.setProperty("--nks-bg", p.bg);
      root.style.setProperty("--nks-glow", p.glow);
      root.style.setProperty("--nks-accent", p.accent);
      $(".nks-wfrom").textContent = pad(i + 1);
      wheel.setAttribute("aria-valuenow", String(i + 1));
      Array.prototype.forEach.call(rail.children, (b, n) => {
        if (n === i) b.setAttribute("aria-current", "true");
        else b.removeAttribute("aria-current");
      });
      const labels = (p.sizes || []).map((item) => item.label);
      if (size && !labels.includes(size)) size = null;
      buildSizes(sizesBox);
      buildSizes(detailSizes);
      syncSize();
      if (detail.classList.contains("nks-open")) fillDetail();
    }

    function buildSizes(box) {
      const product = currentProduct();
      const sizes = product.sizes || [];
      box.innerHTML = "";
      sizes.forEach((item) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "nks-size";
        b.textContent = item.label;
        b.disabled = !item.available;
        b.setAttribute("aria-pressed", String(size === item.label));
        b.addEventListener(
          "click",
          (e) => {
            e.stopPropagation();
            if (!item.available) return;
            setSize(item.label);
          },
          { signal }
        );
        box.appendChild(b);
      });
      const block = box.closest(".nks-sizeblock, .nks-sizehead");
      if (box === sizesBox) {
        const wrap = root.querySelector(".nks-sizeblock");
        if (wrap) wrap.hidden = !sizes.length;
      }
      if (box === detailSizes) {
        const head = root.querySelector(".nks-sizehead");
        if (head) head.hidden = !sizes.length;
        box.hidden = !sizes.length;
      }
      void block;
    }

    function setSize(next) {
      size = size === next ? null : next;
      [sizesBox, detailSizes].forEach((box) => {
        Array.prototype.forEach.call(box.children, (b) => {
          b.setAttribute("aria-pressed", String(b.textContent === size));
        });
      });
      syncSize();
    }

    function syncSize() {
      const product = currentProduct();
      const sizes = product.sizes || [];
      const chosen = selectedSize();
      $(".nks-sizeval").textContent = size || "—";
      $(".nks-sizelive").textContent = size || "Select";
      const needsSize = sizes.length > 0;
      const available = needsSize ? Boolean(chosen && chosen.available) : Boolean(product.available);
      addButton.disabled = adding || !available || (needsSize && !size);
      if (!adding) addButton.textContent = available || needsSize ? "Add to bag" : "Sold out";
      if (chosen && chosen.price) {
        elPrice.textContent = chosen.price;
        if (detail.classList.contains("nks-open")) $(".nks-dprice").textContent = chosen.price;
      } else {
        elPrice.textContent = product.price;
      }
    }

    function fillDetail() {
      const p = currentProduct();
      $(".nks-dshoe").innerHTML = '<img alt="' + plain(p.name) + '" src="' + p.img + '">';
      $(".nks-dname").textContent = plain(p.name);
      $(".nks-dprice").textContent = (selectedSize() && selectedSize().price) || p.price;
      $(".nks-dcount").textContent = pad(active + 1) + " / " + pad(N);
      Array.prototype.forEach.call(thumbs.children, (t, i) => {
        if (i === active) t.setAttribute("aria-current", "true");
        else t.removeAttribute("aria-current");
      });
    }

    PRODUCTS.forEach((p, i) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "nks-swatch";
      dot.style.background = p.accent;
      dot.setAttribute("aria-label", plain(p.name) + (p.color ? ", " + p.color : ""));
      dot.addEventListener("click", () => goTo(i), { signal });
      rail.appendChild(dot);

      const t = document.createElement("button");
      t.type = "button";
      t.className = "nks-thumb";
      t.setAttribute("aria-label", "Show " + plain(p.name));
      t.innerHTML = '<img alt="" src="' + p.img + '">';
      t.addEventListener("click", () => goTo(i), { signal });
      thumbs.appendChild(t);
    });

    function openDetail() {
      lastFocus = document.activeElement;
      size = null;
      buildSizes(sizesBox);
      buildSizes(detailSizes);
      syncSize();
      fillDetail();
      detail.classList.add("nks-open");
      detail.setAttribute("aria-hidden", "false");
      $(".nks-close").focus({ preventScroll: true });
    }
    function closeDetail() {
      detail.classList.remove("nks-open");
      detail.setAttribute("aria-hidden", "true");
      if (lastFocus) lastFocus.focus({ preventScroll: true });
    }

    async function notifyCart(variantId, addResponse) {
      const cartUrl = (window.Theme && Theme.routes && Theme.routes.cart_url) || "/cart";
      const cart = await fetch(cartUrl + ".js", { credentials: "same-origin" }).then((res) => res.json());
      try {
        const { CartLinesUpdateEvent } = await import("@shopify/events");
        const deferred = CartLinesUpdateEvent.createPromise();
        addButton.dispatchEvent(
          new CartLinesUpdateEvent({
            action: "add",
            context: "product",
            lines: [{ merchandiseId: String(variantId), quantity: 1 }],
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

    async function addToBag() {
      const product = currentProduct();
      const chosen = selectedSize();
      const variantId = chosen ? chosen.id : product.variantId;
      const needsSize = (product.sizes || []).length > 0;
      if (adding || !variantId || (needsSize && !chosen)) return;
      adding = true;
      addButton.disabled = true;
      addButton.textContent = "Add to bag";

      if (!product.shopify) {
        addButton.textContent = "Added ✓ (size " + (size || "") + ")";
        setTimeout(() => {
          adding = false;
          syncSize();
        }, 1600);
        return;
      }

      try {
        const sectionIds = [...document.querySelectorAll("cart-items-component")]
          .map((item) => item.dataset.sectionId)
          .filter(Boolean);
        const addUrl = (window.Theme && Theme.routes && Theme.routes.cart_add_url) || "/cart/add.js";
        const response = await fetch(addUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            id: variantId,
            quantity: 1,
            sections: sectionIds.join(","),
          }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.description || "Could not add to cart");
        await notifyCart(variantId, data);
        addButton.textContent = "Added ✓" + (size ? " (size " + size + ")" : "");
      } catch (error) {
        addButton.textContent = "Add to bag";
      }
      setTimeout(() => {
        adding = false;
        syncSize();
      }, 1600);
    }

    $(".nks-view").addEventListener("click", openDetail, { signal });
    $(".nks-full").addEventListener(
      "click",
      () => {
        const url = currentProduct().url;
        if (url) window.location.href = url;
      },
      { signal }
    );
    $(".nks-close").addEventListener("click", closeDetail, { signal });
    $(".nks-prev").addEventListener("click", () => stepBy(-1), { signal });
    $(".nks-next").addEventListener("click", () => stepBy(1), { signal });
    addButton.addEventListener("click", addToBag, { signal });

    function makeDrag(node, perIndex, onClick) {
      let sx = 0;
      let sp = 0;
      let moved = 0;
      let down = false;
      let hit = -1;
      node.addEventListener(
        "pointerdown",
        (e) => {
          if (e.button > 0) return;
          down = true;
          moved = 0;
          sx = e.clientX;
          sp = pos;
          lockActive = false;
          const s = e.target.closest ? e.target.closest(".nks-shoe") : null;
          hit = s ? shoeEls.indexOf(s) : -1;
          node.setPointerCapture(e.pointerId);
          stage.classList.add("nks-drag");
        },
        { signal }
      );
      node.addEventListener(
        "pointermove",
        (e) => {
          if (!down) return;
          const dx = e.clientX - sx;
          moved = Math.max(moved, Math.abs(dx));
          if (moved < 4) return;
          pos = sp - dx / perIndex();
          target = pos;
          render();
        },
        { signal }
      );
      function up() {
        if (!down) return;
        down = false;
        stage.classList.remove("nks-drag");
        if (moved < 6 && onClick) onClick(hit);
        else {
          target = Math.round(pos);
          kick();
        }
      }
      node.addEventListener("pointerup", up, { signal });
      node.addEventListener("pointercancel", up, { signal });
    }
    makeDrag(wheel, () => 90);
    makeDrag(stage, () => Math.max(140, stage.clientWidth * 0.22), (i) => {
      if (i === -1) return;
      if (i === active && Math.abs(pos - Math.round(pos)) < 0.05 && mod(Math.round(pos)) === i) openDetail();
      else goTo(i);
    });

    root.addEventListener(
      "wheel",
      (e) => {
        if (!CONFIG.wheelScroll || detail.classList.contains("nks-open")) return;
        const v = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        e.preventDefault();
        const now = Date.now();
        if (now - wheelLock < 420 || Math.abs(v) < 4) return;
        wheelLock = now;
        stepBy(v > 0 ? 1 : -1);
      },
      { passive: false, signal }
    );

    wheel.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "ArrowRight") {
          stepBy(1);
          e.preventDefault();
        }
        if (e.key === "ArrowLeft") {
          stepBy(-1);
          e.preventDefault();
        }
      },
      { signal }
    );
    document.addEventListener(
      "keydown",
      (e) => {
        const open = detail.classList.contains("nks-open");
        if (e.key === "Escape" && open) closeDetail();
        else if ((open || root.contains(document.activeElement)) && e.key === "ArrowRight") stepBy(1);
        else if ((open || root.contains(document.activeElement)) && e.key === "ArrowLeft") stepBy(-1);
      },
      { signal }
    );

    window.addEventListener("resize", render, { signal });
    render();
  }

  function initAll(scope = document) {
    scope.querySelectorAll("[data-nks-root]").forEach(initSlider);
  }

  if (!window.__nksBooted) {
    window.__nksBooted = true;
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => initAll());
    } else {
      initAll();
    }
    document.addEventListener("shopify:section:load", (event) => initAll(event.target));
    document.addEventListener("shopify:section:unload", (event) => {
      event.target.querySelectorAll("[data-nks-root]").forEach((section) => section._nksDestroy?.());
    });
  } else {
    initAll();
  }
})();
