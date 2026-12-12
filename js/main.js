/* =========================================================
   ICE BUBBLE GUMWAH
   Intro bubble gum loader, automatic looping full-viewport
   canvas image sequence, subtle parallax, direct WhatsApp.
   ========================================================= */
(function () {
  "use strict";

  var WA_NUMBER = "6289526146851";
  var UNIT_PRICE = 7000;
  var MAX_QTY = 99;

  var FIRST_FRAME = 3; // frames 001 and 002 are blank pink fade-ins
  var LAST_FRAME = 240;
  var FRAME_COUNT = LAST_FRAME - FIRST_FRAME + 1;
  var PLAY_FPS = 24;
  var CROSSFADE_FRAMES = 8;

  var root = document.documentElement;
  var body = document.body;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  if (reduceMotion) root.classList.add("reduced-motion");

  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };

  function rupiah(n) {
    return "Rp" + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  var yearEl = $("#year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* =======================================================
     Intro Loader + Progressive Frame Preloader
     ======================================================= */
  var loaderEl = $("#loader");
  var loaderFill = $("#loader-fill");
  var loaderPct = $("#loader-pct");
  var hero = $("#hero");
  var canvas = $("#hero-canvas");
  var ctx = canvas ? canvas.getContext("2d") : null;
  var progressBar = $("#hero-progress-bar");
  var header = $("#site-header");
  var layers = {
    back: $('[data-layer="back"]'),
    front: $('[data-layer="front"]'),
    bubbles: $('[data-layer="bubbles"]')
  };

  var frames = new Array(FRAME_COUNT);
  var frameOk = new Array(FRAME_COUNT);
  var sequenceReady = false;
  var loaderDone = false;
  var loadStartTime = performance.now();
  var targetPct = 0;
  var shownPct = 0;

  function framePath(i) {
    return "sequence/ezgif-frame-" + String(i + FIRST_FRAME).padStart(3, "0") + ".jpg";
  }

  function loadFrame(i) {
    return new Promise(function (resolve) {
      if (frames[i]) return resolve(Boolean(frameOk[i]));
      var img = new Image();
      img.decoding = "async";
      frames[i] = img;
      img.onload = function () { frameOk[i] = true; resolve(true); };
      img.onerror = function () { frameOk[i] = false; resolve(false); };
      img.src = framePath(i);
    });
  }

  function loadQueue(list, concurrency, onEach) {
    var idx = 0;
    var done = 0;
    return new Promise(function (resolve) {
      if (!list.length) return resolve();
      function next() {
        if (idx >= list.length) return;
        var i = list[idx++];
        loadFrame(i).then(function (ok) {
          done++;
          if (onEach) onEach(ok, i, done, list.length);
          if (done === list.length) resolve();
          else next();
        });
      }
      for (var c = 0; c < concurrency; c++) next();
    });
  }

  function updateLoaderVisual(pct) {
    var rounded = Math.round(clamp(pct, 0, 100));
    loaderPct.textContent = rounded;
    loaderFill.style.transform = "translateY(" + (100 - rounded) + "%)";
  }

  function dismissLoader() {
    if (loaderDone) return;
    loaderDone = true;
    updateLoaderVisual(100);
    setTimeout(function () {
      loaderEl.classList.add("is-done");
      loaderEl.setAttribute("aria-hidden", "true");
      body.classList.remove("is-loading");
      startAutoLoop();
    }, 220);
  }

  // Smoothly animate loader percentage so the bubble gum fills visibly on first visit
  function animateLoader() {
    if (loaderDone) return;
    var elapsed = performance.now() - loadStartTime;
    var timeCap = clamp((elapsed / 750) * 100, 0, 100);
    var desired = Math.min(targetPct, timeCap);
    shownPct = lerp(shownPct, desired, 0.22);
    if (targetPct >= 100 && elapsed >= 720 && shownPct > 98.5) {
      dismissLoader();
      return;
    }
    updateLoaderVisual(shownPct);
    requestAnimationFrame(animateLoader);
  }

  /* =======================================================
     Full-Viewport Canvas Renderer
     ======================================================= */
  function resizeCanvas() {
    if (!canvas) return;
    var rect = canvas.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, Math.round(rect.width * dpr));
    var h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function nearestLoaded(i) {
    if (frameOk[i]) return i;
    for (var d = 1; d < FRAME_COUNT; d++) {
      if (i - d >= 0 && frameOk[i - d]) return i - d;
      if (i + d < FRAME_COUNT && frameOk[i + d]) return i + d;
    }
    return -1;
  }

  function computeLayout(cw, ch, iw, ih) {
    var aspect = cw / ch;
    var dx, dy, dw, dh;
    var featherX = false;
    var featherBottom = false;

    if (aspect <= 0.78) {
      var scale = cw / iw;
      dw = iw * scale;
      dh = ih * scale;
      dx = 0;
      dy = -ch * 0.095;
      featherBottom = (dy + dh) < ch;
    } else {
      var targetScale = (ch * 1.12) / ih;
      dw = iw * targetScale;
      dh = ih * targetScale;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var focalX = cw >= 900 * dpr ? 0.62 : 0.54;
      dx = cw * focalX - dw * 0.5;
      dy = ch - dh + ch * 0.05;
      featherX = dw < cw;
    }
    return { dx: dx, dy: dy, dw: dw, dh: dh, featherX: featherX, featherBottom: featherBottom };
  }

  function drawFrame(frameIndex) {
    var idx = nearestLoaded(frameIndex);
    if (idx < 0 || !ctx) return;
    var img = frames[idx];
    var cw = canvas.width;
    var ch = canvas.height;
    var iw = img.naturalWidth;
    var ih = img.naturalHeight;
    if (!iw || !ih) return;

    var box = computeLayout(cw, ch, iw, ih);

    ctx.clearRect(0, 0, cw, ch);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.drawImage(img, box.dx, box.dy, box.dw, box.dh);

    // Smooth crossfade on final frames back into frame 0 for seamless looping
    var remaining = FRAME_COUNT - 1 - frameIndex;
    if (remaining < CROSSFADE_FRAMES && frameOk[0]) {
      var blend = 1 - (remaining / CROSSFADE_FRAMES);
      ctx.globalAlpha = clamp(blend, 0, 1);
      ctx.drawImage(frames[0], box.dx, box.dy, box.dw, box.dh);
      ctx.globalAlpha = 1;
    }

    if (box.featherX) {
      ctx.globalCompositeOperation = "destination-in";
      var gradX = ctx.createLinearGradient(box.dx, 0, box.dx + box.dw, 0);
      gradX.addColorStop(0, "rgba(0,0,0,0)");
      gradX.addColorStop(0.16, "rgba(0,0,0,1)");
      gradX.addColorStop(0.84, "rgba(0,0,0,1)");
      gradX.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = gradX;
      ctx.fillRect(box.dx, 0, box.dw, ch);
      ctx.globalCompositeOperation = "source-over";
    }

    if (box.featherBottom) {
      ctx.globalCompositeOperation = "destination-in";
      var gradY = ctx.createLinearGradient(0, box.dy, 0, box.dy + box.dh);
      gradY.addColorStop(0, "rgba(0,0,0,1)");
      gradY.addColorStop(0.88, "rgba(0,0,0,1)");
      gradY.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = gradY;
      ctx.fillRect(0, box.dy, cw, box.dh);
      ctx.globalCompositeOperation = "source-over";
    }
  }

  /* =======================================================
     Automatic Sequence Playback + Subtle Parallax Loop
     ======================================================= */
  var heroInView = true;
  var playhead = 0;
  var lastDrawn = -1;
  var lastTs = 0;
  var loopRunning = false;
  var mouse = { tx: 0, ty: 0, x: 0, y: 0 };

  function renderParallax() {
    if (reduceMotion) return;
    var scrollP = clamp(window.scrollY / Math.max(1, window.innerHeight), 0, 1);
    var vh = window.innerHeight / 100;
    mouse.x = lerp(mouse.x, mouse.tx, 0.08);
    mouse.y = lerp(mouse.y, mouse.ty, 0.08);
    var mx = mouse.x;
    var my = mouse.y;

    layers.back.style.transform =
      "translate3d(" + (mx * -10) + "px," + (scrollP * 4 * vh + my * -4) + "px,0)";
    layers.front.style.transform =
      "translate3d(" + (mx * -20) + "px," + (scrollP * 8 * vh + my * -8) + "px,0)";
    layers.bubbles.style.transform =
      "translate3d(" + (mx * -34) + "px," + (-scrollP * 18 * vh + my * -14) + "px,0)";
  }

  function loop(ts) {
    if (!loopRunning) return;
    if (!lastTs) lastTs = ts;
    var dt = Math.min((ts - lastTs) / 1000, 0.1);
    lastTs = ts;

    if (heroInView && !document.hidden) {
      if (sequenceReady) {
        playhead = (playhead + dt * PLAY_FPS) % FRAME_COUNT;
        var idx = Math.floor(playhead);
        if (idx !== lastDrawn) {
          drawFrame(idx);
          lastDrawn = idx;
        }
        progressBar.style.transform = "scaleX(" + (playhead / (FRAME_COUNT - 1)) + ")";
      }
      renderParallax();
    }

    requestAnimationFrame(loop);
  }

  function startAutoLoop() {
    if (loopRunning) return;
    loopRunning = true;
    lastTs = 0;
    requestAnimationFrame(loop);
  }

  function bootSequence() {
    if (!ctx) {
      hero.classList.add("use-fallback");
      targetPct = 100;
      return;
    }
    resizeCanvas();

    var priority = [];
    var rest = [];
    for (var i = 0; i < FRAME_COUNT; i++) {
      if (i % 4 === 0 || i === FRAME_COUNT - 1) priority.push(i);
      else rest.push(i);
    }

    var okCount = 0;
    var safety = setTimeout(function () {
      targetPct = 100;
      dismissLoader();
    }, 9000);

    loadQueue(priority, 8, function (ok, idx, done, total) {
      if (ok) {
        okCount++;
        if (!sequenceReady && idx === 0) {
          sequenceReady = true;
          drawFrame(0);
          lastDrawn = 0;
        }
      }
      targetPct = (done / total) * 100;
    }).then(function () {
      clearTimeout(safety);
      if (okCount === 0) {
        hero.classList.add("use-fallback");
      } else {
        sequenceReady = true;
        if (lastDrawn < 0) {
          drawFrame(0);
          lastDrawn = 0;
        }
      }
      targetPct = 100;
      // Stream remaining frames in the background for full 24fps smoothness
      loadQueue(rest, 4);
    });
  }

  window.addEventListener("scroll", function () {
    var y = window.scrollY;
    header.classList.toggle("is-scrolled", y > 12);
    hero.classList.toggle("is-scrolled", y > 24);
  }, { passive: true });

  window.addEventListener("resize", function () {
    resizeCanvas();
    if (sequenceReady) drawFrame(Math.max(0, lastDrawn));
  });

  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) lastTs = 0;
  });

  if (finePointer && !reduceMotion) {
    window.addEventListener("pointermove", function (e) {
      if (!heroInView) return;
      mouse.tx = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.ty = (e.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });
  }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      heroInView = entries[0].isIntersecting;
      if (heroInView) lastTs = 0;
    }).observe(hero);
  }

  /* =======================================================
     Reveal on scroll
     ======================================================= */
  var reveals = $$(".reveal");
  if (reduceMotion || !("IntersectionObserver" in window)) {
    reveals.forEach(function (el) { el.classList.add("in"); });
  } else {
    var revealIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          revealIO.unobserve(entry.target);
        }
      });
    }, { threshold: 0.14, rootMargin: "0px 0px -32px 0px" });
    reveals.forEach(function (el) { revealIO.observe(el); });
  }

  /* =======================================================
     Mobile menu overlay
     ======================================================= */
  var menuToggle = $("#menu-toggle");
  var mobileMenu = $("#mobile-menu");

  function setMenu(open) {
    mobileMenu.hidden = !open;
    menuToggle.setAttribute("aria-expanded", String(open));
    menuToggle.setAttribute("aria-label", open ? "Tutup menu navigasi" : "Buka menu navigasi");
    body.classList.toggle("no-scroll", open);
    if (open) {
      var first = $("a", mobileMenu);
      if (first) first.focus();
    }
  }
  menuToggle.addEventListener("click", function () {
    setMenu(menuToggle.getAttribute("aria-expanded") !== "true");
  });
  $$("a", mobileMenu).forEach(function (a) {
    a.addEventListener("click", function () { setMenu(false); });
  });
  window.matchMedia("(min-width: 900px)").addEventListener("change", function (e) {
    if (e.matches) setMenu(false);
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !mobileMenu.hidden) {
      setMenu(false);
      menuToggle.focus();
    }
    if (e.key === "Tab" && !mobileMenu.hidden) {
      var nodes = [menuToggle].concat($$("a[href]", mobileMenu)).filter(function (n) {
        return n.offsetParent !== null;
      });
      if (!nodes.length) return;
      var first = nodes[0], last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* =======================================================
     Single menu stepper -> live WhatsApp URL
     ======================================================= */
  var qty = 1;
  var qtyVal = $("#qty-val");
  var qtyMinus = $("#qty-minus");
  var qtyPlus = $("#qty-plus");
  var totalPrice = $("#total-price");
  var nameInput = $("#buyer-name");
  var noteInput = $("#buyer-note");
  var orderBtn = $("#order-btn");

  function buildMessage() {
    var total = qty * UNIT_PRICE;
    var lines = ["Halo, saya mau pesan ICE BUBBLE GUMWAH x" + qty + " = " + rupiah(total) + "."];
    var name = nameInput.value.trim();
    var note = noteInput.value.trim();
    if (name) lines.push("Nama: " + name);
    if (note) lines.push("Catatan: " + note);
    return lines.join("\n");
  }

  function syncOrder() {
    qtyVal.textContent = qty;
    totalPrice.textContent = rupiah(qty * UNIT_PRICE);
    qtyMinus.disabled = qty <= 1;
    qtyPlus.disabled = qty >= MAX_QTY;
    orderBtn.href = "https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(buildMessage());
  }

  qtyMinus.addEventListener("click", function () {
    qty = clamp(qty - 1, 1, MAX_QTY);
    syncOrder();
  });
  qtyPlus.addEventListener("click", function () {
    qty = clamp(qty + 1, 1, MAX_QTY);
    syncOrder();
  });
  nameInput.addEventListener("input", syncOrder);
  noteInput.addEventListener("input", syncOrder);

  /* =======================================================
     Boot
     ======================================================= */
  syncOrder();
  requestAnimationFrame(animateLoader);
  bootSequence();
})();
