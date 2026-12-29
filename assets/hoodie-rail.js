(() => {
  "use strict";

  const CFG = { first: 90, pitch: 111, push: 72, height: 470, endAt: 990, turn: 0.34 };
  const COLOR_MAP = {
    navy: "#151d36",
    black: "#17181d",
    grey: "#b9bab8",
    gray: "#b9bab8",
    cream: "#e8cf9c",
    olive: "#4a4a1c",
    white: "#f4f3f0",
    red: "#9d1c1c",
    blue: "#1d4e89",
    green: "#2f5d3a",
    brown: "#6b4a2b",
    beige: "#d8c3a5",
    pink: "#d48aa0",
    purple: "#5b3a78",
    yellow: "#d4b44a",
    orange: "#d06a2b",
  };

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ease = (t) => t * t * (3 - 2 * t);
  const isColorOption = (name) => /colou?r|shade|finish/i.test(name || "");
  const isSizeOption = (name) => /size/i.test(name || "");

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

  function swatchColor(value, swatch) {
    if (typeof swatch === "string" && swatch) return swatch;
    const key = String(value || "").trim().toLowerCase();
    if (COLOR_MAP[key]) return COLOR_MAP[key];
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(key)) return key;
    return "#cfcbc3";
  }

  function findVariant(product, selected) {
    return (
      product.variants.find((variant) =>
        variant.options.every((option, index) => option === selected[index])
      ) || null
    );
  }

  function firstAvailableSelection(product) {
    const variant = product.variants.find((item) => item.available) || product.variants[0];
    return variant ? [...variant.options] : [];
  }

  async function notifyCart(addButton, variantId, quantity, addResponse) {
    const cartUrl = (window.Theme && Theme.routes && Theme.routes.cart_url) || "/cart";
    const cart = await fetch(`${cartUrl}.js`, { credentials: "same-origin" }).then((res) => res.json());

    try {
      const { CartLinesUpdateEvent } = await import("@shopify/events");
      const deferred = CartLinesUpdateEvent.createPromise();
      addButton.dispatchEvent(
        new CartLinesUpdateEvent({
          action: "add",
          context: "product",
          lines: [{ merchandiseId: String(variantId), quantity }],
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

    return cart;
  }

  function initRail(root) {
    if (!root || root.dataset.hrlReady === "true") return;
    root.dataset.hrlReady = "true";

    const dataEl = root.querySelector("[data-hrl-products]");
    let products = [];
    try {
      products = JSON.parse(dataEl?.textContent || "[]");
    } catch (error) {
      products = [];
    }

    const stage = root.querySelector(".hrl-stage");
    const list = root.querySelector(".hrl-items");
    const rail = root.querySelector(".hrl-rail");
    const info = root.querySelector(".hrl-info");
    const modal = root.querySelector(".hrl-modal");
    if (!stage || !list || !rail || !info || !modal || !products.length) return;

    const hangerFront = root.dataset.hangerFront;
    const hangerSide = root.dataset.hangerSide;
    const moneyFormat = root.dataset.moneyFormat || "${{amount}}";
    const abort = new AbortController();
    const { signal } = abort;

    const hung = (view, src) => `<span class="hrl-art hrl-${view}">
    <img class="hrl-hanger" src="${view === "front" ? hangerFront : hangerSide}" alt="" draggable="false">
    <img class="hrl-cloth" src="${src}" alt="" draggable="false" crossorigin="anonymous"></span>`;

    const colorGap = (pixel, bg) => {
      const dr = pixel[0] - bg[0];
      const dg = pixel[1] - bg[1];
      const db = pixel[2] - bg[2];
      return dr * dr + dg * dg + db * db;
    };

    function hangCloth(img) {
      const src = img.getAttribute("src");
      const prepare = () => {
        if (img.dataset.hrlHung === "true" || !img.naturalWidth) return;
        try {
          const canvas = document.createElement("canvas");
          const w = img.naturalWidth;
          const h = img.naturalHeight;
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          ctx.drawImage(img, 0, 0);
          const frame = ctx.getImageData(0, 0, w, h);
          const px = frame.data;
          const sample = (x, y) => {
            const i = (y * w + x) * 4;
            return [px[i], px[i + 1], px[i + 2], px[i + 3]];
          };
          const corners = [sample(0, 0), sample(w - 1, 0), sample(0, h - 1), sample(w - 1, h - 1)];
          const bg = corners[0];
          const clearBg = corners.every((corner) => corner[3] < 16);
          const solidBg = corners.every((corner) => corner[3] > 240 && colorGap(corner, bg) < 1600);
          if (!clearBg && !solidBg) return;

          let minX = w;
          let minY = h;
          let maxX = 0;
          let maxY = 0;
          let found = false;
          for (let y = 0; y < h; y += 1) {
            for (let x = 0; x < w; x += 1) {
              const i = (y * w + x) * 4;
              const alpha = px[i + 3];
              const empty =
                alpha < 16 ||
                (solidBg && alpha > 240 && colorGap([px[i], px[i + 1], px[i + 2]], bg) < 1600);
              if (empty) {
                px[i + 3] = 0;
                continue;
              }
              found = true;
              if (x < minX) minX = x;
              if (y < minY) minY = y;
              if (x > maxX) maxX = x;
              if (y > maxY) maxY = y;
            }
          }
          if (!found) return;

          const pad = Math.max(2, Math.round(Math.max(w, h) * 0.012));
          minX = Math.max(0, minX - pad);
          minY = Math.max(0, minY - pad);
          maxX = Math.min(w - 1, maxX + pad);
          maxY = Math.min(h - 1, maxY + pad);
          const cw = maxX - minX + 1;
          const ch = maxY - minY + 1;
          const fill = (cw * ch) / (w * h);
          if (clearBg && fill > 0.9) {
            img.dataset.hrlHung = "true";
            return;
          }

          ctx.putImageData(frame, 0, 0);
          const cropped = document.createElement("canvas");
          cropped.width = cw;
          cropped.height = ch;
          cropped.getContext("2d").drawImage(canvas, minX, minY, cw, ch, 0, 0, cw, ch);
          img.dataset.hrlHung = "true";
          img.src = cropped.toDataURL("image/png");
        } catch (error) {
          img.dataset.hrlHung = "true";
        }
      };

      const onFail = () => {
        if (img.dataset.hrlPlain === "true") return;
        img.dataset.hrlPlain = "true";
        img.removeAttribute("crossorigin");
        img.src = src;
      };
      img.addEventListener("error", onFail);
      img.addEventListener("load", prepare);
      if (img.complete) {
        if (img.naturalWidth) prepare();
        else onFail();
      }
    }

    const items = products.map((product, i) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "hrl-item";
      el.setAttribute("aria-label", `${product.title}, ${product.priceTag || product.priceFormatted}${product.sale ? ", on sale" : ""}`);
      el.innerHTML =
        hung("side", product.side || product.front) +
        hung("front", product.front || product.side) +
        `<span class="hrl-tag">${product.priceTag || product.priceFormatted}</span>` +
        (product.sale ? '<span class="hrl-sale">SALE</span>' : "");
      list.append(el);
      return {
        el,
        product,
        i,
        p: 0,
        x: 0,
        angle: 0,
        spin: 0,
        sideEl: el.children[0],
        frontEl: el.children[1],
      };
    });

    list.querySelectorAll(".hrl-cloth").forEach(hangCloth);

    let scale = 1;
    let view = 1280;
    let max = 0;
    let scroll = 0;
    let target = 0;
    let fling = 0;
    let hover = null;
    let pinned = null;
    let shown;
    let drag = null;
    let raf = 0;
    let start = performance.now();
    let last = start;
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
        it.x = CFG.first + it.i * CFG.pitch - scroll + shift + CFG.push * e;
        shift += CFG.push * 2 * e;

        const goal = clamp(speed * 0.008, -9, 9) * (1 - e);
        it.spin += ((goal - it.angle) * 90 - it.spin * 9) * dt;
        it.angle += it.spin * dt;

        const intro = clamp((now - start - it.i * 70) / 450, 0, 1);
        it.el.style.opacity = intro;
        it.el.style.transform = `translate(${it.x}px,${railY(it.x) - (1 - ease(intro)) * 24}px) rotate(${it.angle}deg)`;
        it.el.style.zIndex = it === on ? 2 : 1;

        const a = clamp(it.p * 2, 0, 1);
        const b = clamp(it.p * 2 - 1, 0, 1);
        it.sideEl.style.transform = `scaleX(${1 - 0.88 * ease(a)})`;
        it.sideEl.style.opacity = 1 - clamp(b * 2, 0, 1);
        it.frontEl.style.transform = `scaleX(${0.4 + 0.6 * ease(b)})`;
        it.frontEl.style.opacity = clamp(b * 1.6, 0, 1);
      }

      if (on !== shown) {
        shown = on;
        info.classList.toggle("is-on", !!on);
        if (on) {
          root.querySelector(".hrl-name").textContent = on.product.sale
            ? `${on.product.title} · Sale`
            : on.product.title;
          root.querySelector(".hrl-price").textContent = on.product.priceFormatted;
        }
      }
      root.querySelector(".hrl-progress span").style.transform = `translateX(${max ? (scroll / max) * 72 : 0}px)`;
      raf = requestAnimationFrame(frame);
    }

    function hit(event) {
      const box = stage.getBoundingClientRect();
      const x = (event.clientX - box.left) / scale;
      const y = (event.clientY - box.top) / scale;
      const reach = (it) => (it === hover || it === pinned ? 108 : CFG.pitch / 2);
      return (
        items.find(
          (it) => Math.abs(x - it.x) <= reach(it) && y > railY(it.x) && y < railY(it.x) + 270
        ) || null
      );
    }

    stage.addEventListener(
      "pointerdown",
      (e) => {
        if (e.button) return;
        fling = 0;
        drag = { x: e.clientX, y: e.clientY, from: target, lastX: e.clientX, t: e.timeStamp, v: 0, moved: false };
        stage.setPointerCapture(e.pointerId);
      },
      { signal }
    );

    stage.addEventListener(
      "pointermove",
      (e) => {
        if (drag) {
          const dx = e.clientX - drag.x;
          if (!drag.moved && Math.abs(dx) > 6) {
            drag.moved = true;
            pinned = hover = null;
            stage.classList.add("is-drag");
          }
          if (!drag.moved) return;
          target = clamp(drag.from - dx / scale, 0, max);
          drag.v = ((drag.lastX - e.clientX) / scale / Math.max(e.timeStamp - drag.t, 8)) * 1000;
          drag.lastX = e.clientX;
          drag.t = e.timeStamp;
        } else if (e.pointerType === "mouse") {
          hover = hit(e);
          stage.classList.toggle("is-over", !!hover);
        }
      },
      { signal }
    );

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
    stage.addEventListener("pointerup", release, { signal });
    stage.addEventListener("pointercancel", release, { signal });
    stage.addEventListener(
      "pointerleave",
      () => {
        if (!drag) hover = null;
      },
      { signal }
    );

    stage.addEventListener(
      "wheel",
      (e) => {
        if (e.ctrlKey) return;
        const unit = e.deltaMode === 1 ? 32 : 1;
        const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * unit;
        const next = clamp(target + d / scale, 0, max);
        if (next === target) return;
        e.preventDefault();
        fling = 0;
        pinned = hover = null;
        target = next;
      },
      { passive: false, signal }
    );

    function reveal(it) {
      pinned = it;
      const x = CFG.first + it.i * CFG.pitch;
      target = clamp(target, x - view + 220, x - 100);
      target = clamp(target, 0, max);
    }

    items.forEach((it) =>
      it.el.addEventListener(
        "focus",
        () => {
          if (it.el.matches(":focus-visible")) reveal(it);
        },
        { signal }
      )
    );
    items.forEach((it) =>
      it.el.addEventListener(
        "click",
        (e) => {
          if (e.detail === 0) openModal(it);
        },
        { signal }
      )
    );

    document.addEventListener(
      "keydown",
      (e) => {
        const focusedInside = root.contains(document.activeElement) || modal.open;
        if (!focusedInside) return;
        const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (e.key === "Escape") pinned = hover = null;
        if (!step || modal.open) return;
        e.preventDefault();
        const next = items[clamp(pinned ? pinned.i + step : 0, 0, items.length - 1)];
        next.el.focus({ preventScroll: true });
        reveal(next);
        stage.scrollLeft = 0;
      },
      { signal }
    );

    let current;
    let choice;
    const optionWrap = modal.querySelector("[data-hrl-options]");
    const addButton = modal.querySelector(".hrl-m-add");
    const msg = modal.querySelector(".hrl-m-msg");

    function currentVariant() {
      return current ? findVariant(current.product, choice.selected) : null;
    }

    function galleryImages() {
      const product = current.product;
      const images = [...(product.images || [])].filter(Boolean);
      if (!images.length && product.front) images.push(product.front);
      if (product.side && !images.includes(product.side)) images.push(product.side);
      return images;
    }

    function renderOptions() {
      const product = current.product;
      optionWrap.innerHTML = "";
      if (!product.options.length || product.hasOnlyDefaultVariant) return;

      product.options.forEach((option, optionIndex) => {
        const label = document.createElement("p");
        if (isColorOption(option.name)) {
          label.innerHTML = `Color: <span class="hrl-m-color">${choice.selected[optionIndex] || ""}</span>`;
        } else if (isSizeOption(option.name)) {
          label.textContent = "Size";
        } else {
          label.innerHTML = `${option.name}: <span class="hrl-m-color">${choice.selected[optionIndex] || ""}</span>`;
        }

        const row = document.createElement("div");
        row.className = "hrl-m-row";
        option.values.forEach((value) => {
          const button = document.createElement("button");
          button.type = "button";
          button.dataset.optionIndex = String(optionIndex);
          button.dataset.optionValue = value.name;
          button.setAttribute("aria-label", value.name);
          if (isColorOption(option.name)) {
            button.className = "hrl-swatch";
            const key = String(value.name || "").trim().toLowerCase();
            if (COLOR_MAP[key]) button.classList.add(`hrl-swatch--${key === "gray" ? "grey" : key}`);
            else button.style.background = swatchColor(value.name, value.swatch);
          } else {
            button.dataset.size = value.name;
            button.textContent = value.name;
          }
          row.append(button);
        });
        optionWrap.append(label, row);
      });
    }

    function paint() {
      const product = current.product;
      const variant = currentVariant();
      const price = variant ? variant.price : product.price;
      const compare = variant ? variant.compareAt : product.compareAt;
      const available = variant ? variant.available : product.available;
      const formatted = variant ? variant.priceFormatted : product.priceFormatted;
      const images = galleryImages();
      const image = images[choice.imageIndex] || product.front || product.side || "";

      modal.querySelector(".hrl-m-img").src = image;
      modal.querySelector(".hrl-m-img").alt = product.title;
      modal.querySelector(".hrl-m-title").textContent = product.title;
      modal.querySelector(".hrl-m-price-value").textContent = `${formatted} `;
      modal.querySelector(".hrl-m-sale").hidden = !(compare && compare > price) && !product.sale;
      modal.querySelector(".hrl-m-desc").textContent = product.description || "";
      modal.querySelector(".hrl-m-qty").textContent = String(choice.qty);

      optionWrap.querySelectorAll("[data-option-value]").forEach((button) => {
        const index = Number(button.dataset.optionIndex);
        button.setAttribute("aria-pressed", String(choice.selected[index] === button.dataset.optionValue));
      });
      optionWrap.querySelectorAll(".hrl-m-color").forEach((el) => {
        const colorOption = product.options.findIndex((option) => isColorOption(option.name));
        if (colorOption >= 0) el.textContent = choice.selected[colorOption] || "";
      });

      addButton.disabled = !available || choice.adding;
      if (choice.adding) addButton.textContent = "Adding…";
      else if (!available) addButton.textContent = "Sold out";
      else addButton.textContent = `Add to cart · ${formatMoney(price * choice.qty, moneyFormat)}`;
    }

    function openModal(it) {
      current = it;
      choice = {
        selected: firstAvailableSelection(it.product),
        qty: 1,
        imageIndex: 0,
        adding: false,
      };
      msg.textContent = "";
      msg.classList.remove("is-error");
      renderOptions();
      paint();
      modal.showModal();
    }

    async function addToCart() {
      const variant = currentVariant();
      if (!variant || !variant.available || choice.adding) return;
      choice.adding = true;
      paint();
      msg.textContent = "";
      msg.classList.remove("is-error");

      const sectionIds = [...document.querySelectorAll("cart-items-component")]
        .map((item) => item.dataset.sectionId)
        .filter(Boolean);
      const addUrl = (window.Theme && Theme.routes && Theme.routes.cart_add_url) || "/cart/add.js";

      try {
        const response = await fetch(addUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            id: variant.id,
            quantity: choice.qty,
            sections: sectionIds.join(","),
          }),
        });
        const raw = await response.text();
        let data = null;
        try {
          data = JSON.parse(raw);
        } catch (error) {
          throw new Error("Could not add to cart");
        }
        if (!response.ok || data.status) {
          throw new Error(data.description || data.message || "Could not add to cart");
        }
        await notifyCart(addButton, variant.id, choice.qty, data);
        msg.textContent = `Added: ${choice.qty} × ${current.product.title}`;
      } catch (error) {
        msg.classList.add("is-error");
        msg.textContent = error.message || "Could not add to cart";
      } finally {
        choice.adding = false;
        paint();
      }
    }

    modal.addEventListener(
      "click",
      (e) => {
        if (e.target === modal) return modal.close();
        const button = e.target.closest("button");
        if (!button) return;
        if (button.classList.contains("hrl-m-close")) return modal.close();
        if (button.classList.contains("hrl-m-add")) return addToCart();
        if (button.dataset.nav) {
          const images = galleryImages();
          if (!images.length) return;
          choice.imageIndex =
            (choice.imageIndex + Number(button.dataset.nav) + images.length) % images.length;
        } else if (button.dataset.step) {
          choice.qty = clamp(choice.qty + Number(button.dataset.step), 1, 10);
        } else if (button.dataset.optionValue) {
          choice.selected[Number(button.dataset.optionIndex)] = button.dataset.optionValue;
        }
        msg.textContent = "";
        msg.classList.remove("is-error");
        paint();
      },
      { signal }
    );
    modal.addEventListener(
      "close",
      () => {
        pinned = hover = null;
      },
      { signal }
    );

    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    resize();
    raf = requestAnimationFrame(frame);

    root._hrlDestroy = () => {
      abort.abort();
      observer.disconnect();
      cancelAnimationFrame(raf);
      if (modal.open) modal.close();
      list.innerHTML = "";
      root.dataset.hrlReady = "false";
      delete root._hrlDestroy;
    };
  }

  function initAll(scope = document) {
    scope.querySelectorAll("[data-hrl-root]").forEach(initRail);
  }

  if (!window.__hrlBooted) {
    window.__hrlBooted = true;
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => initAll());
    } else {
      initAll();
    }

    document.addEventListener("shopify:section:load", (event) => {
      initAll(event.target);
    });
    document.addEventListener("shopify:section:unload", (event) => {
      event.target.querySelectorAll("[data-hrl-root]").forEach((root) => root._hrlDestroy?.());
    });
  } else {
    initAll();
  }
})();
