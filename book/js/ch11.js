/* Chapter 11's interactive figures.
   11.4  A jittered lookup in piecewise-constant cells, averaged, is the straight line between the cells' centres.
   11.5  The cache learns one bounce a frame; blending into a history slows it to a half-life.
   11.6  A flatland radiance cache, fed by its own rays, against the exact (radiosity) solution of the same room.
   11.7  A heavy-tailed estimate on a wall: clamped per sample, clamped through its history, or split. */
(function () {
  "use strict";
  var B = window.Book;
  if (!B) return;

  function el(id) { return document.getElementById(id); }
  function text(parent, x, y, s, attrs) {
    var a = attrs || {};
    a.x = x;
    a.y = y;
    var t = B.svg("text", a, parent);
    t.textContent = s;
    return t;
  }
  function setPressed(btn, on) { if (btn) btn.setAttribute("aria-pressed", on ? "true" : "false"); }
  var reduceMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  /* ---- Figure 11.4: jitter is interpolation ------------------------------------------------------------------- */
  (function () {
    var svg = el("jit-fig");
    var nIn = el("jit-n");
    if (!svg || !nIn) return;
    var NC = 6, X0 = 60, X1 = 730, YT = 40, YB = 222, VMAX = 1.1, Q = 134;
    function px(u) { return X0 + (X1 - X0) * u / NC; }
    function py(v) { return YB - (YB - YT) * v / VMAX; }
    function g(u) { return 0.55 + 0.28 * Math.sin(1.05 * u + 0.4) + 0.12 * Math.sin(2.6 * u + 1.0); }
    var C = [];
    for (var i = 0; i < NC; i++) C.push(g(i + 0.5));
    function cellOf(u) { return Math.max(0, Math.min(NC - 1, Math.floor(u))); }
    // The expectation of (11.8): the line through the cells' centres, flat beyond the end centres (edges clamp).
    function lerp(u) {
      var c = u - 0.5;
      if (c <= 0) return C[0];
      if (c >= NC - 1) return C[NC - 1];
      var i0 = Math.floor(c), t = c - i0;
      return (1 - t) * C[i0] + t * C[i0 + 1];
    }

    var g0 = B.svg("g", {}, svg);
    B.svg("path", { d: "M" + X0 + " " + YB + "H" + X1, "class": "ax", "stroke-width": 1.2 }, g0);
    for (i = 0; i <= NC; i++) B.svg("path", { d: "M" + px(i) + " " + YT + "V" + YB, "class": "grid", "stroke-width": 1 }, g0);
    var lp = [];
    for (var k = 0; k <= 240; k++) { var uu = NC * k / 240; lp.push([px(uu), py(lerp(uu))]); }
    B.svg("path", { d: B.path(lp), "class": "s-w nf", "stroke-width": 1.6, "stroke-dasharray": "6 5" }, g0);
    for (i = 0; i < NC; i++) {
      B.svg("path", { d: "M" + px(i) + " " + py(C[i]) + "H" + px(i + 1), "class": "s-b", "stroke-width": 3.4 }, g0);
      B.svg("circle", { cx: px(i + 0.5), cy: py(C[i]), r: 3.6, "class": "f-b" }, g0);
    }
    // One point, 0.8 of the way across cell 2, and its one-cell jitter window.
    var us = 2.8, yb = 250;
    B.svg("path", { d: "M" + px(us - 0.5) + " " + (yb - 7) + "V" + yb + "H" + px(us + 0.5) + "V" + (yb - 7), "class": "s-v nf", "stroke-width": 1.5 }, g0);
    B.svg("path", { d: "M" + px(3) + " " + (yb - 10) + "V" + (yb + 4), "class": "s-w", "stroke-width": 1.4 }, g0);
    B.svg("circle", { cx: px(us), cy: yb, r: 3.6, "class": "f-w" }, g0);
    text(g0, px(3) - 8, yb + 20, "3/2 − u = 0.7", { "font-size": 13, "text-anchor": "end", "class": "t-v" });
    text(g0, px(3) + 8, yb + 20, "u − 1/2 = 0.3", { "font-size": 13, "class": "t-v" });
    text(g0, (X0 + X1) / 2, 292, "position along a surface, in cells", { "font-size": 14, "text-anchor": "middle", "class": "t-m" });
    var lg = B.svg("g", { "font-size": 13 }, g0);
    B.svg("path", { d: "M60 20h22", "class": "s-b", "stroke-width": 3.4 }, lg);
    text(lg, 88, 25, "cell means", { "class": "t-m" });
    B.svg("path", { d: "M176 20h22", "class": "s-w", "stroke-width": 1.6, "stroke-dasharray": "6 5" }, lg);
    text(lg, 204, 25, "line through the centres", { "class": "t-m" });
    B.svg("circle", { cx: 372, cy: 20, r: 2.6, "class": "f-v" }, lg);
    text(lg, 380, 25, "one jittered lookup", { "class": "t-m" });
    B.svg("path", { d: "M520 20h22", "class": "s-v", "stroke-width": 2.4 }, lg);
    text(lg, 548, 25, "mean of the lookups", { "class": "t-m" });

    var gd = B.svg("g", {}, svg);
    var seed = 5;
    var out = el("jit-n-out"), ro = el("jit-readout");
    function draw() {
      var N = Math.pow(2, parseInt(nIn.value, 10));
      if (out) out.textContent = String(N);
      var r = B.rng(seed * 7919 + 3);
      B.clear(gd);
      var pts = [], maxDev = 0, sq = 0;
      for (var j = 0; j < Q; j++) {
        var u = NC * (j + 0.5) / Q, s = 0, first = 0;
        for (var m = 0; m < N; m++) {
          var v = C[cellOf(u + r() - 0.5)];
          s += v;
          if (m === 0) first = v;
        }
        var mean = s / N, ref = lerp(u);
        pts.push([px(u), py(mean)]);
        B.svg("circle", { cx: px(u).toFixed(1), cy: py(first).toFixed(1), r: 2.3, "class": "f-v", "fill-opacity": 0.55 }, gd);
        maxDev = Math.max(maxDev, Math.abs(mean - ref));
        sq += (first - ref) * (first - ref);
      }
      B.svg("path", { d: B.path(pts), "class": "s-v nf", "stroke-width": 2.4, "stroke-linejoin": "round" }, gd);
      if (ro) {
        ro.innerHTML = "With <b>" + N + "</b> lookup" + (N > 1 ? "s" : "") + " averaged, the mean lies within <b>" +
          maxDev.toFixed(3) + "</b> of the line through the centres; a single lookup is off by <b>" +
          Math.sqrt(sq / Q).toFixed(3) + "</b> (root mean square), noise a denoiser removes. Under the third cell, a point" +
          " 0.8 of the way across has its jitter window split 0.7 and 0.3 between two cells, the weights of (11.8).";
      }
    }
    B.range(nIn, null, function (v) { return v; }, draw);
    var nb = el("jit-new");
    if (nb) nb.addEventListener("click", function () { seed += 1; draw(); });
  })();

  /* ---- Figure 11.5: one bounce a frame, and the half-life of a blended cache -------------------------------- */
  (function () {
    var svg = el("bounce-fig");
    var rhoIn = el("bounce-rho"), aIn = el("bounce-alpha");
    if (!svg || !rhoIn || !aIn) return;
    var YT = 60, YB = 262, LX0 = 50, RX0 = 430, RX1 = 736;
    var g = B.svg("g", {}, svg);
    var ro = el("bounce-readout");
    function yv(f) { return YB - (YB - YT) * f; }

    function draw() {
      var rho = parseFloat(rhoIn.value), a = parseFloat(aIn.value);
      el("bounce-rho-out").textContent = rho.toFixed(2);
      el("bounce-alpha-out").textContent = a.toFixed(2);
      var lim = 1 / (1 - rho);
      B.clear(g);

      // Left: the instant iteration, frame t holding bounces 0..t.
      B.svg("path", { d: "M" + LX0 + " " + YB + "H360", "class": "ax", "stroke-width": 1.2 }, g);
      B.svg("path", { d: "M" + LX0 + " " + YT + "H360", "class": "s-b", "stroke-width": 1.4, "stroke-dasharray": "7 5" }, g);
      var limText = text(g, 360, YT - 10, "", { "font-size": 14, "text-anchor": "end", "class": "t-b" });
      limText.innerHTML = "<tspan class=\"m\">L</tspan><tspan font-size=\"10\" dy=\"3\">e</tspan><tspan dy=\"-3\"> / (1 − </tspan>" +
        "<tspan class=\"m\">ρ</tspan><tspan>) = " + lim.toFixed(2) + " </tspan><tspan class=\"m\">L</tspan><tspan font-size=\"10\" dy=\"3\">e</tspan>";
      for (var t = 0; t <= 8; t++) {
        var x = LX0 + 8 + t * 34, top = 0;
        for (var k = 0; k <= t; k++) {
          var h = Math.pow(rho, k) / lim;
          B.svg("rect", { x: x, y: yv(top + h).toFixed(2), width: 24, height: Math.max(0, (YB - YT) * h).toFixed(2),
            "class": k === 0 ? "f-y" : "f-b", "fill-opacity": k === 0 ? 0.9 : Math.max(0.22, 0.92 - 0.1 * k) }, g);
          top += h;
        }
        text(g, x + 12, YB + 18, String(t), { "font-size": 13, "text-anchor": "middle" });
        text(g, x + 12, YB + 36, ((1 - Math.pow(rho, t + 1)) / (1 - rho)).toFixed(2), { "font-size": 11.5, "text-anchor": "middle", "class": "t-m" });
      }
      text(g, LX0 - 6, YB + 18, "frame", { "font-size": 12, "text-anchor": "end", "class": "t-m" });
      text(g, LX0 - 6, YB + 36, "sum", { "font-size": 12, "text-anchor": "end", "class": "t-m" });
      text(g, LX0, 22, "updated in full each frame", { "font-size": 14, "class": "t-m" });
      B.svg("rect", { x: LX0, y: 314, width: 11, height: 11, "class": "f-y" }, g);
      text(g, LX0 + 16, 324, "emitted", { "font-size": 12.5, "class": "t-m" });
      B.svg("rect", { x: LX0 + 82, y: 314, width: 11, height: 11, "class": "f-b" }, g);
      text(g, LX0 + 98, 324, "one more bounce each frame", { "font-size": 12.5, "class": "t-m" });

      // Right: the blended iteration over many frames.
      var dec = 1 - a * (1 - rho);
      var tHalf = Math.log(2) / -Math.log(dec);
      var t95 = Math.ceil(Math.log(0.05) / Math.log(dec)) - 1;
      var tI95 = Math.max(0, Math.ceil(Math.log(0.05) / Math.log(rho)) - 1);
      var T = Math.min(800, Math.max(20, Math.ceil(Math.max(t95 * 1.15, 10) / 10) * 10));
      function rx(tt) { return RX0 + (RX1 - RX0) * tt / T; }
      B.svg("path", { d: "M" + RX0 + " " + YT + "V" + YB + "H" + RX1, "class": "ax", "stroke-width": 1.2 }, g);
      B.svg("path", { d: "M" + RX0 + " " + YT + "H" + RX1, "class": "s-b", "stroke-width": 1.4, "stroke-dasharray": "7 5" }, g);
      B.svg("path", { d: "M" + RX0 + " " + yv(0.5) + "H" + RX1, "class": "grid", "stroke-width": 1 }, g);
      text(g, RX0 - 6, YT + 4, "1", { "font-size": 12, "text-anchor": "end", "class": "t-m" });
      text(g, RX0 - 6, yv(0.5) + 4, "½", { "font-size": 12, "text-anchor": "end", "class": "t-m" });
      text(g, RX0 - 6, YB + 4, "0", { "font-size": 12, "text-anchor": "end", "class": "t-m" });
      text(g, RX0, 22, "blended with weight α, as a share of the limit", { "font-size": 14, "class": "t-m" });
      var inst = [], blend = [], C = 0;
      for (t = 0; t <= T; t++) {
        inst.push([rx(t), yv(1 - Math.pow(rho, t + 1))]);
        C = (1 - a) * C + a * (1 + rho * C);
        blend.push([rx(t), yv(C / lim)]);
      }
      B.svg("path", { d: B.path(inst), "class": "s-w nf", "stroke-width": 1.4, "stroke-dasharray": "3 4" }, g);
      B.svg("path", { d: B.path(blend), "class": "s-b nf", "stroke-width": 2.6 }, g);
      var th = tHalf - 1;
      if (th <= T) {
        B.svg("path", { d: "M" + rx(th).toFixed(1) + " " + YB + "V" + yv(0.5), "class": "s-v", "stroke-width": 1.2, "stroke-dasharray": "4 4" }, g);
        B.svg("circle", { cx: rx(th).toFixed(1), cy: yv(0.5), r: 4, "class": "f-v" }, g);
        var lab = text(g, rx(th) + 8, yv(0.5) + 20, "", { "font-size": 13, "class": "t-v" });
        lab.innerHTML = "<tspan class=\"m\">t</tspan><tspan font-size=\"9\" dy=\"3\">1/2</tspan><tspan dy=\"-3\"> = " + tHalf.toFixed(1) + " frames</tspan>";
      }
      var steps = [5, 10, 20, 25, 50, 100, 200], step = steps[steps.length - 1];
      for (var si = 0; si < steps.length; si++) { if (T / steps[si] <= 5) { step = steps[si]; break; } }
      for (var tv = 0; tv <= T; tv += step) text(g, rx(tv), YB + 18, String(tv), { "font-size": 12, "text-anchor": "middle", "class": "t-m" });
      text(g, RX1, YB + 36, "frames", { "font-size": 12, "text-anchor": "end", "class": "t-m" });
      B.svg("path", { d: "M" + RX0 + " 320h22", "class": "s-b", "stroke-width": 2.6 }, g);
      text(g, RX0 + 28, 324, "blended", { "font-size": 12.5, "class": "t-m" });
      B.svg("path", { d: "M" + (RX0 + 96) + " 320h22", "class": "s-w", "stroke-width": 1.4, "stroke-dasharray": "3 4" }, g);
      text(g, RX0 + 124, 324, "updated in full", { "font-size": 12.5, "class": "t-m" });

      if (ro) {
        ro.innerHTML = "The limit is <b>" + lim.toFixed(2) + " L<sub>e</sub></b>. Updated in full each frame, the cache is within 5% of it from frame <b>" +
          tI95 + "</b>. Blended with α = " + a.toFixed(2) + ", half the remaining gap closes every <b>" + tHalf.toFixed(1) +
          " frames</b> (ln 2/(α(1 − ρ)) = " + (Math.log(2) / (a * (1 - rho))).toFixed(1) + "), and it is within 5% from frame <b>" + t95 + "</b>.";
      }
    }
    rhoIn.addEventListener("input", draw);
    aIn.addEventListener("input", draw);
    draw();
  })();

  /* ---- Figure 11.6: a flatland radiance cache against the exact solution ------------------------------------- */
  (function () {
    var svg = el("flat-fig");
    if (!svg) return;
    // The exact solution's form factors take a moment to compute, so the figure is built when it nears the screen.
    var built = false;
    function build() { if (!built) { built = true; flatland(); } }
    if ("IntersectionObserver" in window) {
      var near = new IntersectionObserver(function (es) {
        if (es.some(function (e) { return e.isIntersecting; })) { near.disconnect(); build(); }
      }, { rootMargin: "800px 0px" });
      near.observe(svg);
    } else build();

    function flatland() {
      var aIn = el("flat-alpha"), rhoIn = el("flat-rho");
      var bFacing = el("flat-facing"), bLevels = el("flat-levels"), bExact = el("flat-exact");
      var bMove = el("flat-move"), bClear = el("flat-clear"), bRun = el("flat-run"), ro = el("flat-readout");

      // The room, in metres: 10 by 6, a thin wall 4 cm thick standing 4.2 m high a little right of the middle.
      var W = 10, H = 6, XL = 5.08, XR = 5.12, YP = 4.2;
      var SX = 47, OX = 26, OY = 312;
      function sx(x) { return OX + SX * x; }
      function sy(y) { return OY - SX * y; }
      var CAM = [8.6, 2.6], S0 = 0.2, D0 = 1.5, POWER = 6, M = 1500;
      var LAMP_A = [2.3, 3.0], LAMP_B = [3.9, 5.3];
      var walls = [
        { a: [0, 0], b: [XL, 0], n: [0, 1] },
        { a: [XR, 0], b: [W, 0], n: [0, 1] },
        { a: [W, 0], b: [W, YP], n: [-1, 0] },
        { a: [W, YP], b: [W, H], n: [-1, 0] },
        { a: [W, H], b: [XR, H], n: [0, -1] },
        { a: [XR, H], b: [XL, H], n: [0, -1] },
        { a: [XL, H], b: [0, H], n: [0, -1] },
        { a: [0, H], b: [0, YP], n: [1, 0] },
        { a: [0, YP], b: [0, 0], n: [1, 0] },
        { a: [XL, 0], b: [XL, YP], n: [-1, 0] },
        { a: [XL, YP], b: [XR, YP], n: [0, 1] },
        { a: [XR, YP], b: [XR, 0], n: [1, 0], face: true }
      ];
      // Segments of about 10 cm for the exact solution and the drawing.
      var segs = [], cum = [], total = 0;
      walls.forEach(function (w, wi) {
        var dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1], len = Math.hypot(dx, dy);
        var n = Math.max(1, Math.round(len / 0.1));
        w.first = segs.length;
        w.count = n;
        w.len = len;
        for (var k = 0; k < n; k++) {
          var a = [w.a[0] + dx * k / n, w.a[1] + dy * k / n], b = [w.a[0] + dx * (k + 1) / n, w.a[1] + dy * (k + 1) / n];
          segs.push({ a: a, b: b, n: w.n, len: len / n, wall: wi, face: !!w.face, m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] });
          total += len / n;
          cum.push(total);
        }
      });
      var NS = segs.length;

      // Does the open segment p-q pass through the thin wall's interior?
      function blocked(p, q) {
        var x0 = XL + 1e-7, x1 = XR - 1e-7, y0 = 1e-7, y1 = YP - 1e-7;
        var dx = q[0] - p[0], dy = q[1] - p[1], t0 = 1e-7, t1 = 1 - 1e-7, ta, tb, tt;
        if (Math.abs(dx) < 1e-12) { if (p[0] <= x0 || p[0] >= x1) return false; }
        else {
          ta = (x0 - p[0]) / dx; tb = (x1 - p[0]) / dx;
          if (ta > tb) { tt = ta; ta = tb; tb = tt; }
          t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
          if (t0 >= t1) return false;
        }
        if (Math.abs(dy) < 1e-12) { if (p[1] <= y0 || p[1] >= y1) return false; }
        else {
          ta = (y0 - p[1]) / dy; tb = (y1 - p[1]) / dy;
          if (ta > tb) { tt = ta; ta = tb; tb = tt; }
          t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
        }
        return t0 < t1;
      }
      function front(s, p) { return (p[0] - s.a[0]) * s.n[0] + (p[1] - s.a[1]) * s.n[1]; }
      function dist(p, q) { return Math.hypot(p[0] - q[0], p[1] - q[1]); }
      function lerp2(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }

      // The exchange between segments, E_i = sum_j G_ij L_j (flatland: irradiance from radiance), by Hottel's crossed
      // strings, exact for segments that see each other whole, times the share of sample lines the thin wall leaves open.
      var Gidx = [], Gval = [];
      (function () {
        var rows = [];
        for (var i = 0; i < NS; i++) rows.push([]);
        var e = 1e-9, fr = [1 / 6, 0.5, 5 / 6];
        for (i = 0; i < NS; i++) {
          var si = segs[i];
          for (var j = i + 1; j < NS; j++) {
            var sj = segs[j];
            var f1 = front(si, sj.a), f2 = front(si, sj.b), f3 = front(sj, si.a), f4 = front(sj, si.b);
            if (!(f1 >= -e && f2 >= -e && (f1 > e || f2 > e) && f3 >= -e && f4 >= -e && (f3 > e || f4 > e))) continue;
            var s1 = dist(si.a, sj.a) + dist(si.b, sj.b), s2 = dist(si.a, sj.b) + dist(si.b, sj.a);
            var K = Math.abs(s1 - s2);
            if (K <= 0) continue;
            var open = 0;
            for (var u = 0; u < 3; u++) for (var v = 0; v < 3; v++) {
              if (!blocked(lerp2(si.a, si.b, fr[u]), lerp2(sj.a, sj.b, fr[v]))) open++;
            }
            if (!open) continue;
            K *= open / 9;
            rows[i].push([j, K / si.len]);
            rows[j].push([i, K / sj.len]);
          }
        }
        for (i = 0; i < NS; i++) {
          var r = rows[i], idx = new Int32Array(r.length), val = new Float64Array(r.length);
          for (var k = 0; k < r.length; k++) { idx[k] = r[k][0]; val[k] = r[k][1]; }
          Gidx.push(idx);
          Gval.push(val);
        }
      })();

      var lamp = LAMP_A.slice(), rho = 0.7, alpha = 0.1, facingOn = true, levelsOn = true, showExact = false;
      var Ed = new Float64Array(NS), ref = new Float64Array(NS);
      function edirAt(p, n) {
        var dx = lamp[0] - p[0], dy = lamp[1] - p[1], c = n[0] * dx + n[1] * dy;
        if (c <= 0) return 0;
        if (blocked(p, lamp)) return 0;
        return POWER * c / (dx * dx + dy * dy);
      }
      // Flatland radiosity: L_i = (rho/2) (E_direct,i + sum_j G_ij L_j), solved by Gauss-Seidel.
      function solveExact() {
        for (var i = 0; i < NS; i++) {
          var s = 0;
          for (var k = 0; k < 8; k++) s += edirAt(lerp2(segs[i].a, segs[i].b, (k + 0.5) / 8), segs[i].n);
          Ed[i] = s / 8;
        }
        for (var it = 0; it < 600; it++) {
          var dmax = 0, lmax = 1e-12;
          for (i = 0; i < NS; i++) {
            var acc = Ed[i], idx = Gidx[i], val = Gval[i];
            for (var j = 0; j < idx.length; j++) acc += val[j] * ref[idx[j]];
            var v = 0.5 * rho * acc;
            dmax = Math.max(dmax, Math.abs(v - ref[i]));
            lmax = Math.max(lmax, v);
            ref[i] = v;
          }
          if (dmax < 1e-6 * lmax) break;
        }
      }

      // The cache: cells keyed by level, cell coordinates and facing (the signs of the normal), as in SHaRC.
      var cache = new Map();
      function key(p, n) {
        var l = 0;
        if (levelsOn) l = Math.max(0, Math.floor(Math.log2(dist(p, CAM) / D0)));
        var s = S0 * Math.pow(2, l), x = p[0] - n[0] * 1e-4, y = p[1] - n[1] * 1e-4;
        var f = facingOn ? (n[0] + 1e-3 >= 0 ? 0 : 1) + (n[1] + 1e-3 >= 0 ? 0 : 2) : 0;
        return l + "|" + Math.floor(x / s) + "|" + Math.floor(y / s) + "|" + f;
      }
      function lookup(p, n) { var c = cache.get(key(p, n)); return c === undefined ? 0 : c; }
      // The nearest wall a ray from p meets.
      function cast(p, d) {
        var best = Infinity, hit = -1;
        for (var w = 0; w < walls.length; w++) {
          var A = walls[w].a, Bp = walls[w].b, ex = Bp[0] - A[0], ey = Bp[1] - A[1];
          var den = d[0] * ey - d[1] * ex;
          if (Math.abs(den) < 1e-12) continue;
          var ax = A[0] - p[0], ay = A[1] - p[1];
          var t = (ax * ey - ay * ex) / den, s = (ax * d[1] - ay * d[0]) / den;
          if (t > 1e-6 && s >= 0 && s <= 1 && t < best) {
            // only a wall's front face is a surface
            if (d[0] * walls[w].n[0] + d[1] * walls[w].n[1] < 0) { best = t; hit = w; }
          }
        }
        if (hit < 0) return null;
        return { p: [p[0] + d[0] * best, p[1] + d[1] * best], n: walls[hit].n };
      }
      var rng = B.rng(20251);
      function pickSeg(u) {
        var lo = 0, hi = NS - 1;
        while (lo < hi) { var mid = (lo + hi) >> 1; if (cum[mid] < u) lo = mid + 1; else hi = mid; }
        return lo;
      }
      // One frame: M rays land uniformly over the walls; each computes (11.6) in flatland and adds it to its cell.
      var frame = 0;
      function step() {
        var acc = new Map();
        for (var m = 0; m < M; m++) {
          var s = segs[pickSeg(rng() * total)];
          var y = lerp2(s.a, s.b, rng()), n = s.n;
          var sn = 2 * rng() - 1, cs = Math.sqrt(1 - sn * sn);
          var d = [n[0] * cs - n[1] * sn, n[1] * cs + n[0] * sn];
          var z = cast(y, d);
          var val = 0.5 * rho * edirAt(y, n) + (z ? rho * lookup(z.p, z.n) : 0);
          var k = key(y, n), o = acc.get(k);
          if (!o) { o = { s: 0, c: 0 }; acc.set(k, o); }
          o.s += val;
          o.c += 1;
        }
        acc.forEach(function (o, k) {
          var mean = o.s / o.c, c = cache.get(k);
          cache.set(k, c === undefined ? mean : (1 - alpha) * c + alpha * mean);
        });
        frame++;
      }

      // Drawing.
      var gRoom = B.svg("g", {}, svg);
      var gStrip = B.svg("g", {}, svg);
      var gTicks = B.svg("g", {}, svg);
      var gTop = B.svg("g", {}, svg);
      var gPlot = B.svg("g", {}, svg);
      B.svg("rect", { x: sx(0), y: sy(H), width: SX * W, height: SX * H, "class": "f-w", "fill-opacity": 0.025 }, gRoom);
      B.svg("path", { d: "M" + sx(0) + " " + sy(0) + "H" + sx(W) + "V" + sy(H) + "H" + sx(0) + "Z", "class": "surf", "stroke-width": 1.4 }, gRoom);
      B.svg("rect", { x: sx(XL), y: sy(YP), width: SX * (XR - XL), height: SX * YP, "class": "f-w", "fill-opacity": 0.9 }, gRoom);
      var strips = segs.map(function (s) {
        var o = 4.2 / SX, tx = (s.b[0] - s.a[0]) / s.len, ty = (s.b[1] - s.a[1]) / s.len, ex = 0.7 / SX;
        var a = [s.a[0] + s.n[0] * o - tx * ex, s.a[1] + s.n[1] * o - ty * ex], b = [s.b[0] + s.n[0] * o + tx * ex, s.b[1] + s.n[1] * o + ty * ex];
        return B.svg("path", { d: "M" + sx(a[0]).toFixed(1) + " " + sy(a[1]).toFixed(1) + "L" + sx(b[0]).toFixed(1) + " " + sy(b[1]).toFixed(1), "stroke-width": 7, fill: "none" }, gStrip);
      });
      // the eye
      var gEye = B.svg("g", { transform: "translate(" + sx(CAM[0]) + " " + sy(CAM[1]) + ")" }, gTop);
      B.svg("path", { d: "M-10 0Q0 -7 10 0Q0 7 -10 0Z", "class": "s-g nf", "stroke-width": 1.8 }, gEye);
      B.svg("circle", { r: 3, "class": "f-g" }, gEye);
      text(gEye, 0, 22, "eye", { "font-size": 13, "text-anchor": "middle", "class": "t-g" });
      // the lamp, which the reader drags
      var gLamp = B.svg("g", { tabindex: 0, role: "button", "aria-label": "The lamp: drag it, or move it with the arrow keys", style: "cursor:grab;touch-action:none;outline:none" }, gTop);
      B.svg("circle", { r: 20, fill: "#f2cd5c", "fill-opacity": 0.14 }, gLamp);
      B.svg("circle", { r: 8, "class": "f-y" }, gLamp);
      var lampRing = B.svg("circle", { r: 13, "class": "s-y nf", "stroke-width": 1.2, "stroke-dasharray": "3 3", opacity: 0 }, gLamp);
      text(gTop, sx(XR) + 8, sy(YP) - 6, "thin wall", { "font-size": 12.5, "class": "t-m" });

      function colour(v, m) {
        var t = v / (v + 1.6 * m);
        var c0 = [38, 45, 61], c1 = [108, 195, 238], c2 = [238, 248, 255], a, b, f;
        if (t < 0.62) { a = c0; b = c1; f = t / 0.62; } else { a = c1; b = c2; f = Math.min(1, (t - 0.62) / 0.38); }
        return "rgb(" + Math.round(a[0] + (b[0] - a[0]) * f) + "," + Math.round(a[1] + (b[1] - a[1]) * f) + "," + Math.round(a[2] + (b[2] - a[2]) * f) + ")";
      }
      var keys = [];
      function rekey() {
        keys = segs.map(function (s) { return key(s.m, s.n); });
        B.clear(gTicks);
        for (var w = 0; w < walls.length; w++) {
          var wl = walls[w];
          for (var k = wl.first + 1; k < wl.first + wl.count; k++) {
            if (keys[k] === keys[k - 1]) continue;
            var p = segs[k].a, n = segs[k].n, o1 = 0.5 / SX, o2 = 8 / SX;
            B.svg("path", { d: "M" + sx(p[0] + n[0] * o1).toFixed(1) + " " + sy(p[1] + n[1] * o1).toFixed(1) + "L" + sx(p[0] + n[0] * o2).toFixed(1) + " " + sy(p[1] + n[1] * o2).toFixed(1),
              stroke: "#1c2230", "stroke-width": 1.4 }, gTicks);
          }
        }
      }
      function exactMeans() {
        var room = 0, face = 0, fl = 0;
        for (var i = 0; i < NS; i++) { room += ref[i] * segs[i].len; if (segs[i].face) { face += ref[i] * segs[i].len; fl += segs[i].len; } }
        return { room: room / total, face: face / fl };
      }
      function cacheMeans() {
        var room = 0, face = 0, fl = 0;
        for (var i = 0; i < NS; i++) {
          var c = cache.get(keys[i]), v = c === undefined ? 0 : c;
          room += v * segs[i].len;
          if (segs[i].face) { face += v * segs[i].len; fl += segs[i].len; }
        }
        return { room: room / total, face: face / fl };
      }

      // The plot: the cache's mean light against the exact, over the last frames.
      var PX0 = 556, PX1 = 742, PY0 = 54, PY1 = 266, VMAX = 1.6, WIN = 240;
      var hist = [];
      function ply(v) { return PY1 - (PY1 - PY0) * Math.min(v, VMAX) / VMAX; }
      function drawPlot() {
        B.clear(gPlot);
        B.svg("path", { d: "M" + PX0 + " " + PY0 + "V" + PY1 + "H" + PX1, "class": "ax", "stroke-width": 1.1 }, gPlot);
        [0.5, 1, 1.5].forEach(function (v) {
          B.svg("path", { d: "M" + PX0 + " " + ply(v) + "H" + PX1, "class": "grid", "stroke-width": 1 }, gPlot);
          text(gPlot, PX0 - 5, ply(v) + 4, v === 1 ? "1" : v.toFixed(1), { "font-size": 11, "text-anchor": "end", "class": "t-m" });
        });
        text(gPlot, PX0 - 5, PY1 + 4, "0", { "font-size": 11, "text-anchor": "end", "class": "t-m" });
        text(gPlot, PX0, 20, "light, relative to the", { "font-size": 12.5, "class": "t-m" });
        text(gPlot, PX0, 36, "room's exact mean; dashed: exact", { "font-size": 12.5, "class": "t-m" });
        text(gPlot, PX1, PY1 + 18, "the last " + WIN + " frames", { "font-size": 11.5, "text-anchor": "end", "class": "t-m" });
        function series(fn, cls, dash, w) {
          if (hist.length < 2) return;
          var pts = hist.map(function (h, i) { return [PX0 + (PX1 - PX0) * (i + WIN - hist.length) / (WIN - 1), ply(fn(h))]; });
          var at = { d: B.path(pts), "class": cls + " nf", "stroke-width": w };
          if (dash) at["stroke-dasharray"] = dash;
          B.svg("path", at, gPlot);
        }
        series(function (h) { return h.eRoom; }, "s-w", "5 4", 1.3);
        series(function (h) { return h.eFace; }, "s-r", "5 4", 1.3);
        series(function (h) { return h.cRoom; }, "s-b", null, 2.2);
        series(function (h) { return h.cFace; }, "s-r", null, 2.2);
        hist.forEach(function (h, i) {
          if (!h.mark) return;
          var x = PX0 + (PX1 - PX0) * (i + WIN - hist.length) / (WIN - 1);
          B.svg("path", { d: "M" + x.toFixed(1) + " " + PY0 + "V" + PY1, "class": "s-y", "stroke-width": 1, "stroke-dasharray": "2 3", opacity: 0.8 }, gPlot);
        });
        var ly = PY1 + 42;
        B.svg("path", { d: "M" + PX0 + " " + (ly - 4) + "h16", "class": "s-b", "stroke-width": 2.2 }, gPlot);
        text(gPlot, PX0 + 20, ly, "cache, all walls", { "font-size": 11.5, "class": "t-m" });
        B.svg("path", { d: "M" + PX0 + " " + (ly + 12) + "h16", "class": "s-r", "stroke-width": 2.2 }, gPlot);
        text(gPlot, PX0 + 20, ly + 16, "thin wall, right face", { "font-size": 11.5, "class": "t-m" });
      }

      var pendingMark = false;
      function record() {
        var e = exactMeans(), c = cacheMeans();
        hist.push({ eRoom: 1, eFace: e.face / e.room, cRoom: c.room / e.room, cFace: c.face / e.room, mark: pendingMark });
        pendingMark = false;
        if (hist.length > WIN) hist.shift();
      }
      function render() {
        var e = exactMeans();
        for (var i = 0; i < NS; i++) {
          var v;
          if (showExact) v = ref[i];
          else { var c = cache.get(keys[i]); v = c; }
          strips[i].setAttribute("stroke", v === undefined ? "#2a3142" : colour(v, e.room));
        }
        gLamp.setAttribute("transform", "translate(" + sx(lamp[0]).toFixed(1) + " " + sy(lamp[1]).toFixed(1) + ")");
        drawPlot();
        if (ro) {
          var c = cacheMeans();
          var th = Math.log(2) / -Math.log(1 - alpha * (1 - rho));
          ro.innerHTML = "Frame <b>" + frame + "</b>. On all the walls the cache holds <b>" + (c.room / e.room).toFixed(2) +
            "</b> of the exact light; on the thin wall's right face, <b>" + (c.face / e.room).toFixed(2) + "</b> against an exact <b>" +
            (e.face / e.room).toFixed(2) + "</b> (both relative to the room's mean). At this α and ρ, half of any error is gone after <b>" +
            th.toFixed(1) + "</b> frames, (11.12)." + (showExact ? " The walls show the exact solution." : "");
        }
      }

      function clampLamp(p) {
        var x = Math.min(XL - 0.3, Math.max(0.3, p[0])), y = Math.min(H - 0.3, Math.max(0.3, p[1]));
        return [x, y];
      }
      var dirty = false;
      function setLamp(p) {
        lamp = clampLamp(p);
        dirty = true;
        pendingMark = true;
        if (!running) refresh();
      }
      function refresh() {
        if (dirty) { solveExact(); dirty = false; }
        render();
      }
      function emptyCache() {
        cache.clear();
        frame = 0;
        hist = [];
        render();
      }

      function toWorld(ev) {
        var pt = svg.createSVGPoint();
        pt.x = ev.clientX;
        pt.y = ev.clientY;
        var m = svg.getScreenCTM();
        if (!m) return lamp;
        var q = pt.matrixTransform(m.inverse());
        return [(q.x - OX) / SX, (OY - q.y) / SX];
      }
      var dragging = false;
      gLamp.addEventListener("pointerdown", function (ev) {
        dragging = true;
        if (gLamp.setPointerCapture) gLamp.setPointerCapture(ev.pointerId);
        gLamp.style.cursor = "grabbing";
        ev.preventDefault();
      });
      gLamp.addEventListener("pointermove", function (ev) { if (dragging) setLamp(toWorld(ev)); });
      function endDrag() { dragging = false; gLamp.style.cursor = "grab"; }
      gLamp.addEventListener("pointerup", endDrag);
      gLamp.addEventListener("pointercancel", endDrag);
      gLamp.addEventListener("focus", function () { lampRing.setAttribute("opacity", 1); });
      gLamp.addEventListener("blur", function () { lampRing.setAttribute("opacity", 0); });
      gLamp.addEventListener("keydown", function (ev) {
        var d = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, 0.2], ArrowDown: [0, -0.2] }[ev.key];
        if (!d) return;
        ev.preventDefault();
        setLamp([lamp[0] + d[0], lamp[1] + d[1]]);
      });

      var running = !reduceMotion, visible = true;
      setPressed(bRun, running);
      if (bRun) bRun.textContent = running ? "Running" : "Paused";
      function setRunning(on) {
        running = on;
        setPressed(bRun, on);
        if (bRun) bRun.textContent = on ? "Running" : "Paused";
      }
      if (bRun) bRun.addEventListener("click", function () { setRunning(!running); });
      if (bFacing) bFacing.addEventListener("click", function () { facingOn = !facingOn; setPressed(bFacing, facingOn); rekey(); emptyCache(); });
      if (bLevels) bLevels.addEventListener("click", function () { levelsOn = !levelsOn; setPressed(bLevels, levelsOn); rekey(); emptyCache(); });
      if (bExact) bExact.addEventListener("click", function () { showExact = !showExact; setPressed(bExact, showExact); render(); });
      if (bClear) bClear.addEventListener("click", emptyCache);
      if (bMove) bMove.addEventListener("click", function () {
        var atA = dist(lamp, LAMP_A) < dist(lamp, LAMP_B);
        setLamp(atA ? LAMP_B : LAMP_A);
      });
      if (aIn) B.range(aIn, el("flat-alpha-out"), function (v) { return v.toFixed(2); }, function (v) { alpha = v; if (!running) render(); });
      if (rhoIn) B.range(rhoIn, el("flat-rho-out"), function (v) { return v.toFixed(2); }, function (v) {
        if (v === rho && ref[0] !== 0) return;
        rho = v;
        dirty = true;
        pendingMark = true;
        if (!running) refresh();
      });

      rekey();
      solveExact();
      dirty = false;
      pendingMark = false;
      render();

      if ("IntersectionObserver" in window) {
        new IntersectionObserver(function (es) { es.forEach(function (e) { visible = e.isIntersecting; }); }).observe(svg);
      }
      var last = 0;
      function tick(ts) {
        if (running && visible && ts - last >= 50) {
          last = ts;
          if (dirty) { solveExact(); dirty = false; }
          step();
          record();
          render();
        }
        window.requestAnimationFrame(tick);
      }
      window.requestAnimationFrame(tick);
    }
  })();

  /* ---- Figure 11.7: clamp or split a heavy-tailed estimate ----------------------------------------------------- */
  (function () {
    var svg = el("split-fig");
    if (!svg) return;
    var kIn = el("split-k"), cIn = el("split-c"), qIn = el("split-q"), fIn = el("split-f");
    var bS = el("split-mode-sample"), bH = el("split-mode-history"), ro = el("split-readout");

    var P = 64, F_SAMPLE = 96, F_ALL = 240, RAYS = 2, TS = 3, NB = 2, ALPHA_L = 0.05;
    var X0 = 60, X1 = 730, YB = 452, YT = 200, VMAX = 2.0;
    var HX0 = 60, HX1 = 730, HB = 128, HT = 34, LMIN = Math.log(0.02), LMAX = Math.log(60), NBIN = 54;
    function wall(i) {
      var t = i / (P - 1);
      return 0.62 + 0.28 * Math.sin(2 * Math.PI * (1.2 * t) + 0.5) - 0.3 * Math.exp(-Math.pow((i - 42) / 3.2, 2));
    }
    var truth = [];
    for (var i = 0; i < P; i++) truth.push(wall(i));
    function px(i) { return X0 + (X1 - X0) * i / (P - 1); }
    function py(v) { return YB - (YB - YT) * Math.min(v, VMAX) / VMAX; }
    function hx(v) { return HX0 + (HX1 - HX0) * (Math.log(Math.max(v, 0.02)) - LMIN) / (LMAX - LMIN); }

    var g0 = B.svg("g", {}, svg);
    B.svg("path", { d: "M" + X0 + " " + YB + "H" + X1, "class": "ax", "stroke-width": 1.2 }, g0);
    B.svg("path", { d: "M" + X0 + " " + YT + "V" + YB, "class": "ax", "stroke-width": 1.2 }, g0);
    text(g0, X0 - 8, YT + 5, VMAX.toFixed(0), { "font-size": 12, "text-anchor": "end", "class": "t-m" });
    text(g0, X0 - 8, YB + 4, "0", { "font-size": 12, "text-anchor": "end", "class": "t-m" });
    text(g0, (X0 + X1) / 2, YB + 24, "pixels along a wall", { "font-size": 13.5, "text-anchor": "middle", "class": "t-m" });
    B.svg("path", { d: "M" + HX0 + " " + HB + "H" + HX1, "class": "ax", "stroke-width": 1.1 }, g0);
    [0.1, 1, 10].forEach(function (v) {
      B.svg("path", { d: "M" + hx(v) + " " + HB + "v5", "class": "ax", "stroke-width": 1 }, g0);
      text(g0, hx(v), HB + 18, v === 1 ? "the mean" : (v < 1 ? "0.1×" : "10×"), { "font-size": 12, "text-anchor": "middle", "class": "t-m" });
    });
    text(g0, HX0, 20, "where the light is: each bar is the share of the light carried by frames of that value (log scale)", { "font-size": 13, "class": "t-m" });

    var gH = B.svg("g", {}, svg);
    var gPlot = B.svg("g", {}, svg);
    var gLeg = B.svg("g", { "font-size": 12.5 }, svg);
    var seed = 3, frames = null, brightF = null, mode = "sample";

    function makeFrames() {
      var q = parseFloat(qIn.value), phi = parseFloat(fIn.value);
      var Bv = phi / q, D = (1 - phi) / (1 - q);
      var r = B.rng(seed * 40503 + 11);
      frames = [];
      brightF = [];
      for (var f = 0; f < F_ALL; f++) {
        var row = new Float64Array(P), br = new Uint8Array(P);
        for (var i = 0; i < P; i++) {
          var s = 0;
          for (var k = 0; k < RAYS; k++) {
            if (r() < q) { s += wall(i) * Bv; br[i] = 1; } else s += wall(i) * 2 * D * r();
          }
          row[i] = s / RAYS;
        }
        frames.push(row);
        brightF.push(br);
      }
    }
    function median5(row, i) {
      var v = [];
      for (var j = i - 2; j <= i + 2; j++) v.push(row[Math.max(0, Math.min(P - 1, j))]);
      v.sort(function (a, b) { return a - b; });
      return v[2];
    }
    // A normalised filter: each pixel's weights sum to one, so a flat signal stays flat.
    function blur(a, sigma) {
      var out = new Float64Array(P), rad = Math.ceil(3 * sigma);
      for (var i = 0; i < P; i++) {
        var s = 0, w = 0;
        for (var j = i - rad; j <= i + rad; j++) {
          if (j < 0 || j >= P) continue;
          var ww = Math.exp(-0.5 * (j - i) * (j - i) / (sigma * sigma));
          s += ww * a[j];
          w += ww;
        }
        out[i] = s / w;
      }
      return out;
    }
    function mean(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s / a.length; }
    function rms(a) { var s = 0; for (var i = 0; i < P; i++) s += (a[i] - truth[i]) * (a[i] - truth[i]); return Math.sqrt(s / P) / mean(truth); }
    function pts(a) { var o = []; for (var k = 0; k < P; k++) o.push([px(k), py(a[k])]); return o; }

    function histogram(nf, tau) {
      B.clear(gH);
      var eo = new Float64Array(NBIN), eb = new Float64Array(NBIN), tot = 0, nbF = 0, ebT = 0, meds = [];
      for (var f = 0; f < nf; f++) {
        for (var i = 0; i < P; i++) {
          var v = frames[f][i] / wall(i);
          var bin = Math.max(0, Math.min(NBIN - 1, Math.floor(NBIN * (Math.log(Math.max(v, 1e-9)) - LMIN) / (LMAX - LMIN))));
          if (brightF[f][i]) { eb[bin] += v; ebT += v; nbF++; } else eo[bin] += v;
          tot += v;
          if (f < 24) meds.push(median5(frames[f], i) / wall(i));
        }
      }
      var mx = 1e-12;
      for (var b = 0; b < NBIN; b++) mx = Math.max(mx, (eo[b] + eb[b]) / tot);
      var bw = (HX1 - HX0) / NBIN;
      for (b = 0; b < NBIN; b++) {
        var ho = (HB - HT) * eo[b] / tot / mx, hb = (HB - HT) * eb[b] / tot / mx, x = HX0 + b * bw;
        if (ho > 0.2) B.svg("rect", { x: (x + 0.6).toFixed(1), y: (HB - ho).toFixed(1), width: (bw - 1.2).toFixed(1), height: ho.toFixed(1), "class": "f-b", "fill-opacity": 0.85 }, gH);
        if (hb > 0.2) B.svg("rect", { x: (x + 0.6).toFixed(1), y: (HB - ho - hb).toFixed(1), width: (bw - 1.2).toFixed(1), height: hb.toFixed(1), "class": "f-y", "fill-opacity": 0.9 }, gH);
      }
      var share = ebT / tot, frac = nbF / (nf * P);
      B.svg("rect", { x: HX0, y: 36, width: 10, height: 10, "class": "f-y" }, gH);
      text(gH, HX0 + 16, 45, "frames that saw the bright patch: " + Math.round(frac * 100) + "% of them,", { "font-size": 12.5, "class": "t-y" });
      text(gH, HX0 + 16, 61, Math.round(share * 100) + "% of the light", { "font-size": 12.5, "class": "t-y" });
      B.svg("rect", { x: HX0, y: 70, width: 10, height: 10, "class": "f-b" }, gH);
      text(gH, HX0 + 16, 79, "the others", { "font-size": 12.5, "class": "t-b" });
      if (tau) {
        meds.sort(function (a, b) { return a - b; });
        var cut = tau * meds[meds.length >> 1];
        B.svg("path", { d: "M" + hx(cut).toFixed(1) + " " + (HT - 6) + "V" + (HB + 2), "class": "s-w", "stroke-width": 1.5, "stroke-dasharray": "4 3" }, gH);
        var t = text(gH, hx(cut) - 6, HT + 2, "", { "font-size": 13, "text-anchor": "end" });
        t.innerHTML = "<tspan class=\"m\">τ</tspan>ℓ̄, typically";
      }
    }

    function legend(items) {
      B.clear(gLeg);
      var x = 60, y = 176;
      items.forEach(function (it) {
        if (it.dot) B.svg("circle", { cx: x + 6, cy: y - 4, r: 3.6, "class": "f-v" }, gLeg);
        else {
          var at = { d: "M" + x + " " + (y - 4) + "h22", "class": it.cls, "stroke-width": it.w || 2.6 };
          if (it.dash) at["stroke-dasharray"] = it.dash;
          B.svg("path", at, gLeg);
        }
        var t = text(gLeg, x + (it.dot ? 16 : 28), y, it.label, { "class": "t-m" });
        x += (it.dot ? 16 : 28) + it.label.length * 6.4 + 18;
      });
    }

    function drawFrame0(nf) {
      var row0 = frames[0];
      for (var i = 0; i < P; i++) {
        var v = row0[i];
        if (v > VMAX) B.svg("path", { d: "M" + (px(i) - 4) + " " + (YT - 2) + "L" + px(i) + " " + (YT - 10) + "L" + (px(i) + 4) + " " + (YT - 2) + "Z", "class": "f-v" }, gPlot);
        else B.svg("circle", { cx: px(i).toFixed(1), cy: py(v).toFixed(1), r: 3, "class": "f-v", "fill-opacity": 0.8 }, gPlot);
      }
      text(gPlot, X1, YB + 42, "triangles: one frame's estimates above the chart", { "font-size": 11.5, "text-anchor": "end", "class": "t-v" });
      B.svg("path", { d: B.path(pts(truth)), "class": "s-w nf", "stroke-width": 2, "stroke-dasharray": "6 5" }, gPlot);
    }

    function drawSample() {
      var tau = parseFloat(kIn.value), F = F_SAMPLE;
      var clampAcc = new Float64Array(P), excessAcc = new Float64Array(P), rawAcc = new Float64Array(P);
      for (var f = 0; f < F; f++) {
        var row = frames[f];
        for (var i = 0; i < P; i++) {
          var b = Math.min(row[i], tau * median5(row, i));
          clampAcc[i] += b / F;
          excessAcc[i] += (row[i] - b) / F;
          rawAcc[i] += row[i] / F;
        }
      }
      var raw = blur(rawAcc, 1.0), clamped = blur(clampAcc, 1.0), base = clamped;
      var baseWide = blur(clampAcc, 8.0), excessWide = blur(excessAcc, 8.0), split = new Float64Array(P);
      for (i = 0; i < P; i++) split[i] = base[i] * (1 + excessWide[i] / Math.max(baseWide[i], 1e-6));
      histogram(F, tau);
      B.clear(gPlot);
      drawFrame0(F);
      B.svg("path", { d: B.path(pts(raw)), "class": "s-m nf", "stroke-width": 1.6 }, gPlot);
      B.svg("path", { d: B.path(pts(clamped)), "class": "s-r nf", "stroke-width": 2.6, "stroke-linejoin": "round" }, gPlot);
      B.svg("path", { d: B.path(pts(split)), "class": "s-b nf", "stroke-width": 2.6, "stroke-linejoin": "round" }, gPlot);
      legend([{ dot: true, label: "one frame" }, { cls: "s-w", w: 2, dash: "6 5", label: "the true light" },
        { cls: "s-m", w: 1.6, label: "no clamp" }, { cls: "s-r", label: "each sample clamped at τℓ̄" }, { cls: "s-b", label: "split" }]);
      if (ro) {
        var mt = mean(truth);
        ro.innerHTML = "Averaged along the wall over " + F + " frames, relative to the true light (root-mean-square error in brackets):" +
          " no clamp <b>" + (mean(raw) / mt).toFixed(2) + "</b> (" + rms(raw).toFixed(2) + "), clamped <b>" + (mean(clamped) / mt).toFixed(2) +
          "</b> (" + rms(clamped).toFixed(2) + "), split <b>" + (mean(split) / mt).toFixed(2) + "</b> (" + rms(split).toFixed(2) +
          "). At this threshold the excess holds " + Math.round(100 * mean(excessAcc) / mean(rawAcc)) + "% of the light.";
      }
    }

    function drawHistory() {
      var c = parseFloat(cIn.value), q = parseFloat(qIn.value), phi = parseFloat(fIn.value);
      var h = new Float64Array(P), hu = new Float64Array(P), hAcc = new Float64Array(P), huAcc = new Float64Array(P);
      var n0 = 0, nAll = 0, kSum = 0, from = F_ALL / 2;
      for (var f = 0; f < F_ALL; f++) {
        var x = frames[f], f0 = Math.max(0, f - TS + 1), nfr = f - f0 + 1;
        var sh = new Float64Array(P), sb = new Uint8Array(P);
        for (var i = 0; i < P; i++) {
          var s = 0;
          for (var t = f0; t <= f; t++) { s += frames[t][i]; sb[i] |= brightF[t][i]; }
          sh[i] = s / nfr;
        }
        for (i = 0; i < P; i++) {
          var mx = -Infinity, any = 0;
          for (var j = i - NB; j <= i + NB; j++) {
            var jj = Math.max(0, Math.min(P - 1, j));
            mx = Math.max(mx, sh[jj]);
            any |= sb[jj];
          }
          if (f === 0) { h[i] = x[i]; hu[i] = x[i]; }
          else {
            var hc = Math.min(h[i], c * mx);
            h[i] = (1 - ALPHA_L) * hc + ALPHA_L * x[i];
            hu[i] = (1 - ALPHA_L) * hu[i] + ALPHA_L * x[i];
          }
          if (f >= TS - 1) {
            nAll++;
            if (!any) { n0++; kSum += mx / wall(i); }
          }
          if (f >= from) { hAcc[i] += h[i] / (F_ALL - from); huAcc[i] += hu[i] / (F_ALL - from); }
        }
      }
      var P0 = n0 / Math.max(1, nAll), kappa = n0 ? kSum / n0 : 1;
      var Mr = RAYS * (2 * NB + 1) * TS, P0t = Math.pow(1 - q, Mr);
      var sigH = (phi - q) / Math.sqrt(RAYS * q * (1 - q)) * Math.sqrt(ALPHA_L / (2 - ALPHA_L));
      var cClear = (1 + 2 * sigH) / kappa;
      var loss = Math.max(0, 1 - c * kappa) * (1 - ALPHA_L) * P0 / (ALPHA_L + (1 - ALPHA_L) * P0);
      var clamped = blur(hAcc, 1.0), free = blur(huAcc, 1.0), pred = truth.map(function (v) { return v * (1 - loss); });
      histogram(F_ALL, 0);
      B.clear(gPlot);
      drawFrame0(F_ALL);
      B.svg("path", { d: B.path(pts(free)), "class": "s-m nf", "stroke-width": 1.6 }, gPlot);
      B.svg("path", { d: B.path(pts(pred)), "class": "s-r nf", "stroke-width": 1.6, "stroke-dasharray": "7 5" }, gPlot);
      B.svg("path", { d: B.path(pts(clamped)), "class": "s-r nf", "stroke-width": 2.6, "stroke-linejoin": "round" }, gPlot);
      legend([{ dot: true, label: "one frame" }, { cls: "s-w", w: 2, dash: "6 5", label: "true light" },
        { cls: "s-m", w: 1.6, label: "history, no clamp" }, { cls: "s-r", label: "history, clamped" }, { cls: "s-r", w: 1.6, dash: "7 5", label: "(11.17), first order" }]);
      if (ro) {
        var mt = mean(truth);
        ro.innerHTML = "The long history (α = " + ALPHA_L + "), clamped to a box whose top is " + c.toFixed(1) + " times the largest of its five neighbours' three-frame short histories, holds <b>" +
          (mean(clamped) / mt).toFixed(2) + "</b> of the true light; unclamped, <b>" + (mean(free) / mt).toFixed(2) + "</b>. The box holds M = " + Mr +
          " rays and misses the bright patch P<sub>0</sub> = <b>" + P0.toFixed(2) + "</b> of the time ((1 − q)<sup>M</sup> = " + P0t.toFixed(2) +
          "), when its top sits at " + kappa.toFixed(2) + " of the mean; to first order, (11.17) then predicts <b>" + (1 - loss).toFixed(2) + "</b>. The clamp also cuts the history's own noise, a spread of " +
          sigH.toFixed(2) + " of the mean, and clears it, leaving the history alone, from about <b>c = " + cClear.toFixed(1) + "</b>.";
      }
    }

    function draw() {
      var hist = mode === "history";
      kIn.disabled = hist;
      cIn.disabled = !hist;
      if (kIn.parentNode) kIn.parentNode.style.opacity = hist ? 0.5 : 1;
      if (cIn.parentNode) cIn.parentNode.style.opacity = hist ? 1 : 0.5;
      setPressed(bS, !hist);
      setPressed(bH, hist);
      if (hist) drawHistory(); else drawSample();
    }

    makeFrames();
    B.range(kIn, el("split-k-out"), function (v) { return v.toFixed(1); }, function () { if (frames) draw(); });
    B.range(cIn, el("split-c-out"), function (v) { return v.toFixed(1); }, function () { if (frames) draw(); });
    B.range(qIn, el("split-q-out"), function (v) { return (100 * v).toFixed(1) + "%"; }, function () { makeFrames(); draw(); });
    B.range(fIn, el("split-f-out"), function (v) { return Math.round(100 * v) + "%"; }, function () { makeFrames(); draw(); });
    if (bS) bS.addEventListener("click", function () { mode = "sample"; draw(); });
    if (bH) bH.addEventListener("click", function () { mode = "history"; draw(); });
    var nb = el("split-new");
    if (nb) nb.addEventListener("click", function () { seed += 1; makeFrames(); draw(); });
  })();
})();
