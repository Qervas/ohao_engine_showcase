/* Chapter 16's figures.
   16.1: sun on wavy water at one sample a pixel, with the roughness widened by the mips' variance (16.6), by the
         normal's screen-space differences (Tokuyoshi and Kaplanyan's less conservative filter, 16.13), by both, and
         a reference that averages many samples over each pixel.
   16.6: a step of the half vector's angle carried into slope space and into the projected plane.
   16.8: a rippled strip at one sample a pixel, frame by frame: unfiltered, widened isotropically and along the strip,
         accumulated with a clipped history, and the reference.
   16.9: an alpha-tested texture's mips, averaged and scaled to keep coverage (Castano 2010). */
(function () {
  "use strict";
  if (!window.Book) return;
  var B = window.Book;
  var SIGMA2 = 1 / (2 * Math.PI), KAPPA = 0.18;
  var reduceMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  var BASE = [28, 34, 48];   // the plate's colour, the black of every tone map below

  function press(buttons, on) {
    Array.prototype.forEach.call(buttons, function (b) { b.setAttribute("aria-pressed", b === on ? "true" : "false"); });
  }
  function whenVisible(el, fn) {
    if (!("IntersectionObserver" in window)) { fn(true); return; }
    new IntersectionObserver(function (es) { es.forEach(function (e) { fn(e.isIntersecting); }); }, { rootMargin: "100px" }).observe(el);
  }

  /* ---------------------------------------------------------------- figure 16.1: sun on wavy water ------------- */
  function hero() {
    var root = document.getElementById("fig-16-1");
    if (!root) return;
    var canvas = root.querySelector("canvas");
    var ctx = canvas && canvas.getContext ? canvas.getContext("2d") : null;
    if (!ctx) return;
    var W = canvas.width, H = canvas.height;
    var readout = root.querySelector(".readout");
    var modeButtons = root.querySelectorAll("button[data-mode]");
    var viewButtons = root.querySelectorAll("button[data-view]");
    var playButton = root.querySelector("button[data-play]");

    var N = 512, LOG = 9, T = 500, ALPHA = 0.03, F0 = 0.04, SKY = 0.25, SUN = 1.0, EXPOSURE = 1.4;
    var ANISO = 8, REF_MIN = 8, REF_MAX = 32, REF_PER_TEXEL = 3, CYCLE = 48;
    var BANDS = [[12, 8, 24, 0.10], [48, 90, 250, 0.11]];  // count, wavenumbers (cycles a tile), slope rms per axis
    var MODES = {
      none: { mip: false, deriv: false, text: "No filter: the normal map's mips average the normals, and the roughness stays 0.03." },
      mip: { mip: true, deriv: false, text: "Mips: each mip's roughness carries the variance of the slopes it averaged, (16.6)." },
      deriv: { mip: false, deriv: true, text: "Derivatives: the roughness widened by the shading normal's differences within each 2 × 2 quad, (16.13)." },
      both: { mip: true, deriv: true, text: "Both terms, added in α², (16.4)." },
      ref: { text: "Reference: the average of up to 1,024 samples over each pixel, at the normal map's finest level and roughness 0.03." }
    };

    var built = false, visible = false, playing = false, frame = 0, mode = "none", view = "image";
    Array.prototype.forEach.call(modeButtons, function (b) { if (b.getAttribute("aria-pressed") === "true") mode = b.getAttribute("data-mode"); });
    Array.prototype.forEach.call(viewButtons, function (b) { if (b.getAttribute("aria-pressed") === "true") view = b.getAttribute("data-view"); });
    var mx, mz, mv, fp, L, cr, sr, cp, sp, tanH, aspect;
    var img = new Float32Array(W * H), add = new Float32Array(W * H);
    var nrm = new Float32Array(W * H * 3), viewDir = new Float32Array(W * H * 3), slo = new Float32Array(W * H * 2), a2m = new Float32Array(W * H);
    var ref = new Float32Array(W * H), refRows = 0, refSum = 0;
    var stats = {}, pending = null;
    var data = ctx.createImageData(W, H);

    // The normal map: slopes of a sum of periodic waves, swells a few pixels long nearby and ripples far finer.
    function build() {
      var rnd = B.rng(7), waves = [];
      BANDS.forEach(function (bd) {
        for (var i = 0; i < bd[0]; i++) {
          var ang = rnd() * 2 * Math.PI, k = bd[1] * Math.pow(bd[2] / bd[1], rnd());
          var kx = Math.round(k * Math.cos(ang)), kz = Math.round(k * Math.sin(ang));
          if (!kx && !kz) kx = 1;
          waves.push([kx, kz, bd[3] / Math.sqrt(bd[0] / 4), rnd() * 2 * Math.PI]);
        }
      });
      var sx = new Float32Array(N * N), sz = new Float32Array(N * N);
      var cx = new Float32Array(N), snx = new Float32Array(N), cz = new Float32Array(N), snz = new Float32Array(N);
      waves.forEach(function (w) {
        var km = Math.sqrt(w[0] * w[0] + w[1] * w[1]), ux = w[2] * w[0] / km, uz = w[2] * w[1] / km;
        for (var i = 0; i < N; i++) {
          var a = 2 * Math.PI * w[0] * i / N + w[3], b = 2 * Math.PI * w[1] * i / N;
          cx[i] = Math.cos(a); snx[i] = Math.sin(a); cz[i] = Math.cos(b); snz[i] = Math.sin(b);
        }
        for (var z = 0; z < N; z++) {
          var c1 = cz[z], s1 = snz[z], row = z * N;
          for (var x = 0; x < N; x++) {
            var c = cx[x] * c1 - snx[x] * s1;
            sx[row + x] += c * ux; sz[row + x] += c * uz;
          }
        }
      });
      // The mips: mean slope and per-axis variance, by (16.6) applied level by level.
      mx = [sx]; mz = [sz]; mv = [new Float32Array(N * N)];
      for (var l = 1, n = N >> 1; l <= LOG; l++, n >>= 1) {
        var px = mx[l - 1], pz = mz[l - 1], pv = mv[l - 1], pn = 2 * n;
        var ox = new Float32Array(n * n), oz = new Float32Array(n * n), ov = new Float32Array(n * n);
        for (var z = 0; z < n; z++) for (var x = 0; x < n; x++) {
          var a = 2 * z * pn + 2 * x, b = a + 1, c = a + pn, d = c + 1;
          var ex = (px[a] + px[b] + px[c] + px[d]) / 4, ez = (pz[a] + pz[b] + pz[c] + pz[d]) / 4;
          var vx = (px[a] * px[a] + px[b] * px[b] + px[c] * px[c] + px[d] * px[d]) / 4 - ex * ex;
          var vz = (pz[a] * pz[a] + pz[b] * pz[b] + pz[c] * pz[c] + pz[d] * pz[d]) / 4 - ez * ez;
          ox[z * n + x] = ex; oz[z * n + x] = ez;
          ov[z * n + x] = (pv[a] + pv[b] + pv[c] + pv[d]) / 4 + 0.5 * (vx + vz);
        }
        mx.push(ox); mz.push(oz); mv.push(ov);
      }
      // The camera, one unit above the water, and the sun ahead of it.
      var pitch = 26 * Math.PI / 180, se = 17 * Math.PI / 180, rot = 23 * Math.PI / 180;
      cp = Math.cos(pitch); sp = Math.sin(pitch); tanH = Math.tan(16 * Math.PI / 180); aspect = W / H;
      cr = Math.cos(rot); sr = Math.sin(rot);
      L = [0, Math.sin(se), Math.cos(se)];
      // Each pixel's footprint in texels, from its neighbours' centres: the texture unit's anisotropic filtering.
      fp = new Float32Array(W * H * 4);
      var h0 = [0, 0, 0, 0, 0], h1 = [0, 0, 0, 0, 0], h2 = [0, 0, 0, 0, 0], t0 = [0, 0], t1 = [0, 0], t2 = [0, 0];
      for (var y = 0; y < H; y++) for (var x2 = 0; x2 < W; x2++) {
        hit(x2 + 0.5, y + 0.5, h0); tex(h0, t0); hit(x2 + 1.5, y + 0.5, h1); tex(h1, t1); hit(x2 + 0.5, y + 1.5, h2); tex(h2, t2);
        var k = 4 * (y * W + x2);
        fp[k] = t1[0] - t0[0]; fp[k + 1] = t1[1] - t0[1]; fp[k + 2] = t2[0] - t0[0]; fp[k + 3] = t2[1] - t0[1];
      }
      built = true;
    }
    function hit(px, py, o) {
      var sx = (2 * px / W - 1) * tanH * aspect, sy = (1 - 2 * py / H) * tanH;
      var dx = sx, dy = -sp + sy * cp, dz = cp + sy * sp, il = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
      dx *= il; dy *= il; dz *= il;
      var t = -1 / dy;
      o[0] = t * dx; o[1] = t * dz; o[2] = dx; o[3] = dy; o[4] = dz;
    }
    function tex(h, o) { o[0] = T * (cr * h[0] - sr * h[1]); o[1] = T * (sr * h[0] + cr * h[1]); }
    var bo = [0, 0, 0];
    function bil(l, u, v) {
      var n = N >> l, s = 1 / (1 << l), fu = u * s - 0.5, fv = v * s - 0.5;
      var iu = Math.floor(fu), iv = Math.floor(fv), tu = fu - iu, tv = fv - iv, m = n - 1;
      var u0 = iu & m, u1 = (iu + 1) & m, v0 = (iv & m) * n, v1 = ((iv + 1) & m) * n;
      var X = mx[l], Z = mz[l], V = mv[l];
      var w00 = (1 - tu) * (1 - tv), w10 = tu * (1 - tv), w01 = (1 - tu) * tv, w11 = tu * tv;
      bo[0] = w00 * X[v0 + u0] + w10 * X[v0 + u1] + w01 * X[v1 + u0] + w11 * X[v1 + u1];
      bo[1] = w00 * Z[v0 + u0] + w10 * Z[v0 + u1] + w01 * Z[v1 + u0] + w11 * Z[v1 + u1];
      bo[2] = w00 * V[v0 + u0] + w10 * V[v0 + u1] + w01 * V[v1 + u0] + w11 * V[v1 + u1];
    }
    function tri(lod, u, v, acc) {
      lod = Math.max(0, Math.min(LOG, lod));
      var l0 = Math.floor(lod), t = lod - l0, l1 = Math.min(l0 + 1, LOG);
      bil(l0, u, v); var a = bo[0], b = bo[1], c = bo[2];
      bil(l1, u, v);
      acc[0] += a + t * (bo[0] - a); acc[1] += b + t * (bo[1] - b); acc[2] += c + t * (bo[2] - c);
    }
    function lambda(c, a2) { var c2 = c * c; return 0.5 * (Math.sqrt(1 + a2 * (1 - c2) / c2) - 1); }
    // Radiance toward the eye from a facet of slopes (sx, sz) and roughness a2: the sky's Fresnel reflection plus the
    // sun's GGX highlight with height-correlated masking.
    function shade(sx, sz, a2, vx, vy, vz) {
      var il = 1 / Math.sqrt(sx * sx + 1 + sz * sz), nx = -sx * il, ny = il, nz = -sz * il;
      var hx = L[0] + vx, hy = L[1] + vy, hz = L[2] + vz, hl = 1 / Math.sqrt(hx * hx + hy * hy + hz * hz);
      hx *= hl; hy *= hl; hz *= hl;
      var nl = nx * L[0] + ny * L[1] + nz * L[2], nv = nx * vx + ny * vy + nz * vz, vh = vx * hx + vy * hy + vz * hz;
      var f = 1 - Math.max(nv, 0), f5 = f * f * f * f * f;
      var out = SKY * (F0 + (1 - F0) * f5);
      if (nl <= 0 || nv <= 0) return out;
      var nh = Math.max(nx * hx + ny * hy + nz * hz, 0), d = nh * nh * (a2 - 1) + 1;
      var g = 1 - vh, g5 = g * g * g * g * g;
      return out + SUN * (a2 / (Math.PI * d * d)) / (1 + lambda(nl, a2) + lambda(nv, a2)) * (F0 + (1 - F0) * g5) / (4 * nv);
    }
    // One frame at sub-pixel offset (jx, jy): every pixel shaded once, as a rasteriser would.
    function render(jx, jy, m) {
      var h = [0, 0, 0, 0, 0], t = [0, 0], acc = [0, 0, 0], a20 = ALPHA * ALPHA, x, y, p;
      for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
        p = y * W + x;
        var k = 4 * p;
        hit(x + 0.5 + jx, y + 0.5 + jy, h); tex(h, t);
        var ax = fp[k], az = fp[k + 1], bx = fp[k + 2], bz = fp[k + 3];
        var la = Math.sqrt(ax * ax + az * az), lb = Math.sqrt(bx * bx + bz * bz);
        var pmax = Math.max(la, lb), pmin = Math.max(Math.min(la, lb), 1e-6);
        var taps = Math.min(Math.ceil(pmax / pmin), ANISO), lod = Math.log2(Math.max(pmax / taps, 1e-6));
        var jxx = la >= lb ? ax : bx, jzz = la >= lb ? az : bz;
        acc[0] = acc[1] = acc[2] = 0;
        for (var s = 0; s < taps; s++) { var o = (s + 0.5) / taps - 0.5; tri(lod, t[0] + o * jxx, t[1] + o * jzz, acc); }
        var sx = acc[0] / taps, sz = acc[1] / taps, il = 1 / Math.sqrt(sx * sx + 1 + sz * sz);
        slo[2 * p] = sx; slo[2 * p + 1] = sz;
        nrm[3 * p] = -sx * il; nrm[3 * p + 1] = il; nrm[3 * p + 2] = -sz * il;
        viewDir[3 * p] = -h[2]; viewDir[3 * p + 1] = -h[3]; viewDir[3 * p + 2] = -h[4];
        a2m[p] = m.mip ? 2 * acc[2] / taps : 0;
      }
      for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
        p = y * W + x;
        var extra = a2m[p];
        if (m.deriv) {
          // fine derivatives: within each 2 x 2 quad, the difference along this pixel's row and along its column
          var qx = x & ~1, qy = y & ~1, pa = 3 * (y * W + qx), pb = 3 * (y * W + Math.min(qx + 1, W - 1));
          var pc = 3 * (qy * W + x), pd = 3 * (Math.min(qy + 1, H - 1) * W + x);
          var ux = nrm[pb] - nrm[pa], uy = nrm[pb + 1] - nrm[pa + 1], uz = nrm[pb + 2] - nrm[pa + 2];
          var vx = nrm[pd] - nrm[pc], vy = nrm[pd + 1] - nrm[pc + 1], vz = nrm[pd + 2] - nrm[pc + 2];
          extra += Math.min(SIGMA2 * (ux * ux + uy * uy + uz * uz + vx * vx + vy * vy + vz * vz), KAPPA);
        }
        var a2 = Math.min(a20 + extra, 1);
        add[p] = a2 - a20;
        img[p] = shade(slo[2 * p], slo[2 * p + 1], a2, viewDir[3 * p], viewDir[3 * p + 1], viewDir[3 * p + 2]);
      }
    }
    // The reference, a few rows at a time: the average over each pixel of stratified samples at the finest level,
    // more of them where the pixel covers more texels.
    function referenceRows(budget) {
      var h = [0, 0, 0, 0, 0], t = [0, 0], a2 = ALPHA * ALPHA, start = performance.now();
      while (refRows < H && performance.now() - start < budget) {
        var y = refRows;
        for (var x = 0; x < W; x++) {
          var k = 4 * (y * W + x), area = Math.abs(fp[k] * fp[k + 3] - fp[k + 1] * fp[k + 2]);
          var s = Math.max(REF_MIN, Math.min(REF_MAX, Math.ceil(Math.sqrt(area * REF_PER_TEXEL)))), sum = 0;
          for (var j = 0; j < s; j++) for (var i = 0; i < s; i++) {
            hit(x + (i + 0.5) / s, y + (j + 0.5) / s, h); tex(h, t); bil(0, t[0], t[1]);
            sum += shade(bo[0], bo[1], a2, -h[2], -h[3], -h[4]);
          }
          ref[y * W + x] = sum / (s * s); refSum += ref[y * W + x];
        }
        refRows++;
      }
    }
    function jitter(f) {
      return [0.45 * Math.sin(2 * Math.PI * f / CYCLE), 0.45 * Math.sin(4 * Math.PI * f / CYCLE + 1)];
    }
    // Brightness against the reference and flicker over one cycle of the drift, for one mode, a frame at a time.
    function statsStep(budget) {
      var start = performance.now();
      while (pending && performance.now() - start < budget) {
        var j = jitter(pending.f * 3);
        render(j[0], j[1], MODES[pending.mode]);
        for (var p = 0; p < W * H; p++) { pending.s[p] += img[p]; pending.q[p] += img[p] * img[p]; }
        if (++pending.f === 16) {
          var tot = 0, fl = 0;
          for (p = 0; p < W * H; p++) { var m = pending.s[p] / 16; tot += m; fl += Math.sqrt(Math.max(pending.q[p] / 16 - m * m, 0)); }
          stats[pending.mode] = { bright: tot / refSum, flicker: fl / tot };
          pending = null;
          show();
        }
      }
    }
    function queueStats() {
      if (mode === "ref" || stats[mode] || (pending && pending.mode === mode)) return;
      pending = { mode: mode, f: 0, s: new Float64Array(W * H), q: new Float64Array(W * H) };
    }
    function draw() {
      var d = data.data, p, i;
      if (view === "image") {
        var src = mode === "ref" ? ref : img;
        for (p = 0; p < W * H; p++) {
          i = 4 * p;
          if (mode === "ref" && p >= refRows * W) { d[i] = BASE[0]; d[i + 1] = BASE[1]; d[i + 2] = BASE[2]; d[i + 3] = 255; continue; }
          var v = src[p] * EXPOSURE, c0 = 1 - Math.exp(-v), c1 = 1 - Math.exp(-0.86 * v), c2 = 1 - Math.exp(-0.62 * v);
          d[i] = BASE[0] + (255 - BASE[0]) * c0; d[i + 1] = BASE[1] + (255 - BASE[1]) * c1; d[i + 2] = BASE[2] + (255 - BASE[2]) * c2; d[i + 3] = 255;
        }
      } else {
        for (p = 0; p < W * H; p++) {
          i = 4 * p;
          var tt = mode === "ref" ? 0 : Math.sqrt(Math.min(add[p] / 0.04, 1));
          d[i] = BASE[0] + (179 - BASE[0]) * tt; d[i + 1] = BASE[1] + (157 - BASE[1]) * tt; d[i + 2] = BASE[2] + (242 - BASE[2]) * tt; d[i + 3] = 255;
        }
      }
      ctx.putImageData(data, 0, 0);
    }
    function show() {
      if (!readout) return;
      var s = MODES[mode].text;
      if (mode === "ref") {
        if (refRows < H) s += " Computing it: " + Math.round(100 * refRows / H) + "%.";
        else if (view === "added") s += " It adds no roughness: it integrates the pixel instead.";
      } else if (view === "added" && mode === "none") {
        s += " Nothing is added.";
      } else if (view === "added") {
        var parts = [];
        if (MODES[mode].mip) parts.push("the mips add the ripples' variance wherever a pixel covers several ripples, here almost everywhere");
        if (MODES[mode].deriv) parts.push("the derivatives add the swells' turn from one pixel to the next, most in the middle distance");
        s += " Violet: the α² each pixel adds; " + parts.join(", and ") + ".";
      }
      if (mode !== "ref" && refRows < H) s += " Measuring against the reference: " + Math.round(100 * refRows / H) + "%.";
      else if (stats[mode]) s += " Brightness <b>" + stats[mode].bright.toFixed(2) + "</b> of the reference's; flicker as the sample drifts <b>" + stats[mode].flicker.toFixed(2) + "</b> of the mean.";
      readout.innerHTML = s;
    }
    function redraw() {
      if (!built) return;
      if (mode !== "ref") { var j = jitter(frame); render(j[0], j[1], MODES[mode]); }
      draw(); show();
    }
    var last = 0;
    function tick(now) {
      if (!visible) { running = false; return; }
      var changed = false;
      if (playing && now - last > 40) { last = now; frame = (frame + 1) % CYCLE; changed = mode !== "ref"; }
      if (refRows < H) { referenceRows(playing ? 6 : 12); if (mode === "ref") changed = true; if (refRows === H) { queueStats(); changed = true; } }
      else if (pending) statsStep(playing ? 6 : 12);
      if (changed) redraw();
      if (playing || refRows < H || pending) requestAnimationFrame(tick); else running = false;
    }
    var running = false;
    function kick() { if (built && visible && !running) { running = true; requestAnimationFrame(tick); } }
    function setPlaying(on) {
      playing = on;
      if (playButton) { playButton.textContent = on ? "Pause" : "Play"; playButton.setAttribute("aria-pressed", on ? "true" : "false"); }
      kick();
    }

    Array.prototype.forEach.call(modeButtons, function (b) {
      b.addEventListener("click", function () {
        mode = b.getAttribute("data-mode"); press(modeButtons, b);
        if (refRows === H) queueStats();
        redraw(); kick();
      });
    });
    Array.prototype.forEach.call(viewButtons, function (b) {
      b.addEventListener("click", function () { view = b.getAttribute("data-view"); press(viewButtons, b); redraw(); });
    });
    if (playButton) playButton.addEventListener("click", function () { setPlaying(!playing); });

    var building = false;
    whenVisible(root, function (on) {
      visible = on;
      if (on && !built && !building) {
        building = true;
        if (readout) readout.textContent = "Building the water…";
        setTimeout(function () { build(); redraw(); setPlaying(!reduceMotion); kick(); }, 30);
      } else kick();
    });
  }

  /* ---------------------------------------------------------------- figure 16.6: slope against projected ------ */
  function slopeFig() {
    var root = document.getElementById("fig-16-6");
    if (!root) return;
    var g = root.querySelector("g.dyn"), input = root.querySelector("input[type=range]");
    var output = root.querySelector("output"), readout = root.querySelector(".readout");
    if (!g || !input) return;
    var CX = 150, CY = 270, R = 150, PLANE = 120, STEP = 3 * Math.PI / 180, A = 0.1;
    function tip(t) { return [CX + R * Math.sin(t), CY - R * Math.cos(t)]; }
    function draw(deg) {
      B.clear(g);
      var t = deg * Math.PI / 180, t2 = t + STEP, p1 = tip(t), p2 = tip(t2);
      var s1 = CX + R * Math.tan(t), s2 = CX + R * Math.tan(t2), clip = 752;
      // central projections onto the slope plane
      [t, t2].forEach(function (a) {
        var x = CX + R * Math.tan(a), y = PLANE;
        if (x > clip) { y = CY - (CY - PLANE) * (clip - CX) / (x - CX); x = clip; }
        B.svg("path", { d: "M" + CX + " " + CY + "L" + x.toFixed(1) + " " + y.toFixed(1), "class": "s-o", "stroke-width": 0.9, opacity: 0.55 }, g);
      });
      B.svg("path", { d: "M" + Math.min(s1, clip).toFixed(1) + " " + PLANE + "H" + Math.min(s2, clip).toFixed(1), "class": "s-o", "stroke-width": 5, "stroke-linecap": "round" }, g);
      if (s2 > clip) B.svg("path", { d: "M" + (clip - 14) + " " + (PLANE - 10) + "L" + clip + " " + PLANE + "L" + (clip - 14) + " " + (PLANE + 10), "class": "s-o nf", "stroke-width": 1.6 }, g);
      // orthographic drops onto the base
      B.svg("path", { d: "M" + p1[0].toFixed(1) + " " + p1[1].toFixed(1) + "V" + CY + "M" + p2[0].toFixed(1) + " " + p2[1].toFixed(1) + "V" + CY, "class": "s-w", "stroke-width": 0.9, "stroke-dasharray": "3 4", opacity: 0.7 }, g);
      B.svg("path", { d: "M" + p1[0].toFixed(1) + " " + CY + "H" + p2[0].toFixed(1), "class": "s-w", "stroke-width": 5, "stroke-linecap": "round" }, g);
      // the half vector, its step on the circle, and its angle from the normal
      B.svg("path", { d: "M" + CX + " " + CY + "L" + (CX + (R - 4) * Math.sin(t)).toFixed(1) + " " + (CY - (R - 4) * Math.cos(t)).toFixed(1), "class": "s-r", "stroke-width": 2, "marker-end": "url(#a166r)" }, g);
      B.svg("path", { d: "M" + p1[0].toFixed(1) + " " + p1[1].toFixed(1) + "A" + R + " " + R + " 0 0 1 " + p2[0].toFixed(1) + " " + p2[1].toFixed(1), "class": "s-r nf", "stroke-width": 4.5 }, g);
      if (deg >= 6) {
        var r = 46, q = [CX + r * Math.sin(t), CY - r * Math.cos(t)];
        B.svg("path", { d: "M" + CX + " " + (CY - r) + "A" + r + " " + r + " 0 0 1 " + q[0].toFixed(1) + " " + q[1].toFixed(1), "class": "s-m nf", "stroke-width": 1.2 }, g);
        var lt = B.svg("text", { x: (CX + 60 * Math.sin(t / 2)).toFixed(1), y: (CY - 60 * Math.cos(t / 2) + 4).toFixed(1), "class": "m t-m", "font-size": 14, "text-anchor": "middle" }, g);
        lt.textContent = "θ";
      }
      B.svg("text", { x: (p1[0] + 8).toFixed(1), y: (p1[1] - 6).toFixed(1), "class": "t-r", "font-size": 16, "font-weight": "bold" }, g).textContent = "h";
      if (readout) {
        var c = Math.cos(t), tn = Math.tan(t), lobe = Math.pow(A, 4) / (Math.pow(c, 4) * Math.pow(A * A + tn * tn, 2));
        readout.innerHTML = "At θ = " + deg + "°, a step of the half vector's angle is stretched <b>×" + (1 / (c * c)).toFixed(2) +
          "</b> in slope space (<b>×" + (1 / (c * c * c)).toFixed(2) + "</b> in area) and shrunk to <b>×" + c.toFixed(2) +
          "</b> in the projected plane (the same in area). A GGX lobe of α = 0.1 has fallen there to <b>" +
          (lobe >= 0.01 ? lobe.toFixed(2) : String(Number(lobe.toPrecision(1)))) + "</b> of its peak.";
      }
    }
    B.range(input, output, function (v) { return v.toFixed(0) + "°"; }, draw);
  }

  /* ---------------------------------------------------------------- figure 16.8: the strip, frame by frame ----- */
  function strip() {
    var root = document.getElementById("fig-16-8");
    if (!root) return;
    var svg = root.querySelector("svg");
    var readout = root.querySelector(".readout");
    var inputs = root.querySelectorAll("input[type=range]"), outs = root.querySelectorAll("output");
    var playButton = root.querySelector("button[data-play]");
    var X0 = 12, X1 = 748, W = X1 - X0, F = 32, REF = 64, ROWS = 5;
    var TOP = 30, BOTTOM = 116, KY = 156, KH = 48, PITCH = 74;
    // The sample's offset in its pixel, frame by frame: a base-2 radical inverse, as TAA's jitter would be.
    var SHIFTS = [];
    for (var f = 0; f < F; f++) { var r = 0, b = 0.5, i = f; while (i) { if (i & 1) r += b; i >>= 1; b *= 0.5; } SHIFTS.push(r - 0.5 + 0.5 / F); }

    // The angle between the surface normal and the half vector along the strip: broad bumps on a slight curve, and a
    // finer ripple.
    function theta(u) {
      return 0.55 * Math.sin(2 * Math.PI * 11 * u) + 0.12 * Math.sin(2 * Math.PI * 37 * u + 1.3) + 0.3 * (u - 0.5);
    }
    function ggx(th, a2) { var c = Math.cos(th), t = Math.tan(th), d = a2 + t * t; return a2 / (Math.PI * c * c * c * c * d * d); }
    // GGX with roughness au along the strip and av across it, the half vector in the strip's plane
    function ggxAniso(th, au2, av2) { var c = Math.cos(th), t = Math.tan(th), q = 1 + t * t / au2; return 1 / (Math.PI * Math.sqrt(au2 * av2) * c * c * c * c * q * q); }

    var plot = B.svg("g", {}, svg), marks = B.svg("g", {}, svg), labels = B.svg("g", { "font-size": 15, "class": "lab" }, svg);
    var images = [];
    var LABELS = ["The highlight along the strip, and where each pixel samples it this frame",
      "One sample a pixel", "Widened by (16.13), the same in every direction", "Widened along the strip only, by (16.10)",
      "One sample a frame, accumulated, history clipped", "Reference: the average over each pixel"];
    LABELS.forEach(function (text, k) {
      var t = B.svg("text", { x: X0, y: k ? KY - 7 + (k - 1) * PITCH : 20 }, labels);
      t.textContent = text;
      if (k) {
        var im = B.svg("image", { x: X0, y: KY + (k - 1) * PITCH, width: W, height: KH, preserveAspectRatio: "none", style: "image-rendering:pixelated;image-rendering:crisp-edges" }, svg);
        images.push(im);
      }
    });

    var size = 10, alpha = 0.04, frame = 0, n = 0, rows = null, refRow = null, mref = 1;
    function compute() {
      var a2 = alpha * alpha;
      n = Math.max(8, Math.round(W / size));
      var one = [], iso = [], ani = [], taa = [];
      for (var f = 0; f < F; f++) {
        var o = [], s = [], a = [];
        for (var j = 0; j < n; j++) {
          var u = (j + 0.5 + SHIFTS[f]) / n, th = theta(u);
          // the normal's change to the neighbouring pixel's sample: what a screen-space difference measures
          var dn = 2 * Math.sin(Math.abs(theta(u + 1 / n) - th) / 2);
          o.push(ggx(th, a2));
          s.push(ggx(th, Math.min(a2 + Math.min(SIGMA2 * dn * dn, KAPPA), 1)));
          a.push(ggxAniso(th, Math.min(a2 + Math.min(2 * SIGMA2 * dn * dn, KAPPA), 1), a2));
        }
        one.push(o); iso.push(s); ani.push(a);
      }
      // TAA: an exponential average of one sample a frame, its history clipped to the mean plus or minus one standard
      // deviation of the current frame's three neighbouring samples; run for two cycles, the second one shown.
      var hist = one[0].slice();
      for (var t = 0; t < 2 * F; t++) {
        var cur = one[t % F], out = [];
        for (j = 0; j < n; j++) {
          var p = cur[Math.max(j - 1, 0)], q = cur[j], w = cur[Math.min(j + 1, n - 1)];
          var mu = (p + q + w) / 3, sd = Math.sqrt(Math.max((p * p + q * q + w * w) / 3 - mu * mu, 0));
          var hc = Math.min(Math.max(hist[j], mu - sd), mu + sd);
          out.push(hc + 0.1 * (q - hc));
        }
        hist = out;
        if (t >= F) taa.push(out);
      }
      refRow = [];
      for (j = 0; j < n; j++) {
        var sum = 0;
        for (var k = 0; k < REF; k++) sum += ggx(theta((j + (k + 0.5) / REF) / n), a2);
        refRow.push(sum / REF);
      }
      mref = refRow.reduce(function (x, y) { return x + y; }, 0) / n;
      var refs = []; for (f = 0; f < F; f++) refs.push(refRow);
      // the tone: the reference's brightest pixel at about 90% white, so a row dimmer than the reference looks dimmer
      var tone = 0.45 * Math.max.apply(null, refRow);
      rows = [one, iso, ani, taa, refs];
      // the kymographs: one line a frame
      var cv = document.createElement("canvas");
      cv.width = n; cv.height = F;
      var c2 = cv.getContext("2d"), id = c2.createImageData(n, F);
      rows.forEach(function (rr, ri) {
        for (var f2 = 0; f2 < F; f2++) for (var j2 = 0; j2 < n; j2++) {
          var g = 1 - Math.exp(-rr[f2][j2] / tone), e = 4 * (f2 * n + j2);
          id.data[e] = BASE[0] + (242 - BASE[0]) * g; id.data[e + 1] = BASE[1] + (247 - BASE[1]) * g; id.data[e + 2] = BASE[2] + (255 - BASE[2]) * g; id.data[e + 3] = 255;
        }
        c2.putImageData(id, 0, 0);
        var url = cv.toDataURL();
        images[ri].setAttribute("href", url);
        images[ri].setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", url);
      });
      if (readout) readout.innerHTML = n + " pixels across. Brightness against the reference, error once scaled to its brightness, flicker:<br>" +
        ["one sample", "the same in every direction", "along the strip", "clipped history"].map(function (name, ri) {
          var st = measure(rows[ri]);
          return name + " <b>" + st[0].toFixed(2) + "</b>, <b>" + st[1].toFixed(2) + "</b>, <b>" + st[2].toFixed(2) + "</b>";
        }).join("; ") + ".";
    }
    function measure(rr) {
      var tot = 0, f, j;
      for (f = 0; f < F; f++) for (j = 0; j < n; j++) tot += rr[f][j];
      var mean = tot / (F * n), ratio = mean / mref, err = 0, fl = 0;
      for (j = 0; j < n; j++) {
        var m = 0, q = 0;
        for (f = 0; f < F; f++) { var v = rr[f][j]; m += v; q += v * v; err += Math.abs(v / ratio - refRow[j]); }
        m /= F; fl += Math.sqrt(Math.max(q / F - m * m, 0));
      }
      return [ratio, err / (F * n * mref), fl / (n * mean)];
    }
    function draw() {
      var a2 = alpha * alpha, j;
      B.clear(plot); B.clear(marks);
      if (n <= 160) {
        for (j = 0; j <= n; j++) {
          var x = X0 + W * j / n;
          B.svg("path", { d: "M" + x.toFixed(1) + " " + TOP + "V" + BOTTOM, "class": "grid", "stroke-width": 0.7 }, plot);
        }
      }
      var pts = [], d0 = ggx(0, a2);
      for (var i = 0; i <= 2000; i++) {
        var u = i / 2000;
        pts.push([X0 + W * u, BOTTOM - (BOTTOM - TOP) * Math.min(ggx(theta(u), a2) / d0, 1)]);
      }
      B.svg("path", { d: B.path(pts), "class": "s-y nf", "stroke-width": 1.3 }, plot);
      B.svg("path", { d: "M" + X0 + " " + BOTTOM + "H" + X1, "class": "ax", "stroke-width": 1 }, plot);
      for (j = 0; j < n; j++) {
        B.svg("circle", { cx: (X0 + W * (j + 0.5 + SHIFTS[frame]) / n).toFixed(1), cy: BOTTOM + 7, r: n > 200 ? 1.2 : 2, "class": "f-v" }, marks);
      }
      // the current frame's line in each kymograph
      for (var k = 0; k < ROWS; k++) {
        var y = KY + k * PITCH + (frame + 0.5) * KH / F;
        B.svg("path", { d: "M2 " + (y - 4).toFixed(1) + "L9 " + y.toFixed(1) + "L2 " + (y + 4).toFixed(1) + "Z", "class": "f-v" }, marks);
        B.svg("path", { d: "M758 " + (y - 4).toFixed(1) + "L751 " + y.toFixed(1) + "L758 " + (y + 4).toFixed(1) + "Z", "class": "f-v" }, marks);
      }
    }

    var playing = false, last = 0, visible = true;
    function tick(now) {
      if (!playing) return;
      if (visible && now - last > 160) {
        last = now;
        inputs[0].value = (frame + 1) % F;
        inputs[0].dispatchEvent(new Event("input"));
      }
      requestAnimationFrame(tick);
    }
    function setPlaying(on) {
      playing = on;
      if (playButton) { playButton.textContent = on ? "Pause" : "Play"; playButton.setAttribute("aria-pressed", on ? "true" : "false"); }
      if (on) requestAnimationFrame(tick);
    }
    if (playButton) playButton.addEventListener("click", function () { setPlaying(!playing); });
    whenVisible(root, function (on) { visible = on; });

    B.range(inputs[0], outs[0], function (v) { return (v + 1).toFixed(0) + " of " + F; }, function (v) { frame = v; if (rows) draw(); });
    B.range(inputs[1], outs[1], function (v) { return v.toFixed(0) + " units"; }, function (v) { size = v; compute(); draw(); });
    B.range(inputs[2], outs[2], function (v) { return "α = " + v.toFixed(2); }, function (v) { alpha = v; compute(); draw(); });
  }

  /* ---------------------------------------------------------------- figure 16.9: coverage in alpha mips -------- */
  function alphaFig() {
    var root = document.getElementById("fig-16-9");
    if (!root) return;
    var svg = root.querySelector("svg");
    var N = 32, CUT = 0.5, S = 5;
    // Grass blades: quadratic curves from the bottom edge to their tips, tapering, with alpha from 5 x 5 subsamples.
    var BLADES = [[3, 2, 9, 6], [7, 9, 4, 12], [11, 14, 18, 3], [15, 17, 13, 9], [19, 22, 27, 5], [23, 25, 21, 14], [27, 29, 31, 8], [9, 12, 15, 18], [21, 18, 24, 20]];
    var a0 = new Float32Array(N * N);
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      var hits = 0;
      for (var sy = 0; sy < S; sy++) for (var sx = 0; sx < S; sx++) {
        var px = x + (sx + 0.5) / S, py = y + (sy + 0.5) / S;
        for (var b = 0; b < BLADES.length; b++) {
          var bl = BLADES[b], best = 1e9, bt = 0;
          for (var k = 0; k <= 40; k++) {
            var t = k / 40, it = 1 - t;
            var cx = it * it * bl[0] + 2 * it * t * bl[1] + t * t * bl[2], cy = it * it * 32 + it * t * (bl[3] + 32) + t * t * bl[3];
            var d = (px - cx) * (px - cx) + (py - cy) * (py - cy);
            if (d < best) { best = d; bt = t; }
          }
          var hw = 0.62 * (1 - bt) + 0.16 * bt;
          if (best < hw * hw) { hits++; break; }
        }
      }
      a0[y * N + x] = hits / (S * S);
    }
    function down(a, n) {
      var m = n >> 1, o = new Float32Array(m * m);
      for (var yy = 0; yy < m; yy++) for (var xx = 0; xx < m; xx++) {
        var i = 2 * yy * n + 2 * xx;
        o[yy * m + xx] = (a[i] + a[i + 1] + a[i + n] + a[i + n + 1]) / 4;
      }
      return o;
    }
    function coverage(a, c) { var k = 0; for (var i = 0; i < a.length; i++) if (a[i] > c) k++; return k / a.length; }
    var levels = [a0];
    for (var n = N; n > 4; n >>= 1) levels.push(down(levels[levels.length - 1], n));
    var c0 = coverage(a0, CUT);
    // Castano: the alpha threshold that the full-resolution fraction of texels passes, then a scale that moves it onto
    // the cutoff. A mip has few texels, so the threshold is taken between the two alphas that pass the nearest count.
    var kept = levels.map(function (a, i) {
      if (!i) return a;
      var sorted = Array.prototype.slice.call(a).sort(function (p, q) { return q - p; });
      var k = Math.max(1, Math.round(c0 * a.length)), thr = (sorted[k - 1] + (k < sorted.length ? sorted[k] : 0)) / 2;
      var sc = CUT / Math.max(thr, 1e-3);
      return a.map(function (v) { return Math.min(1, v * sc); });
    });
    var SQ = 150, CX = [100, 280, 460, 640], ROWY = [34, 238];
    [["Alpha averaged", levels], ["Each mip's alpha scaled to keep the coverage (Castaño 2010)", kept]].forEach(function (row, ri) {
      B.svg("text", { x: 40, y: ROWY[ri] - 10, "font-size": 14, "class": "lab" }, svg).textContent = row[0];
      row[1].forEach(function (a, li) {
        var m = Math.round(Math.sqrt(a.length)), cell = SQ / m, x0 = CX[li] - SQ / 2, g = B.svg("g", {}, svg);
        B.svg("rect", { x: x0, y: ROWY[ri], width: SQ, height: SQ, "class": "f-plate s-m", "stroke-width": 1 }, g);
        for (var yy = 0; yy < m; yy++) for (var xx = 0; xx < m; xx++) {
          var v = a[yy * m + xx];
          if (v <= 0.02) continue;
          var pass = v > CUT;
          B.svg("rect", { x: (x0 + xx * cell).toFixed(2), y: (ROWY[ri] + yy * cell).toFixed(2), width: (cell + 0.2).toFixed(2), height: (cell + 0.2).toFixed(2),
            "class": pass ? "f-w" : "f-m", "fill-opacity": pass ? 1 : (0.12 + 0.3 * v).toFixed(2) }, g);
        }
        B.svg("text", { x: CX[li], y: ROWY[ri] + SQ + 18, "font-size": 13, "text-anchor": "middle" }, svg).textContent =
          "mip " + li + ": " + Math.round(100 * coverage(a, CUT)) + "% pass";
      });
    });
  }

  hero();
  slopeFig();
  strip();
  alphaFig();
})();
