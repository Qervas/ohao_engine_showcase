/* Chapter 8: the figures' scripts. */

/* Figure 8.2: multiple importance sampling between a light sampler and a BSDF sampler, on a one-dimensional slice of
   directions. The densities, the weights and every estimator's variance are integrated by quadrature on a fine
   grid. A second light, small and bright, can be added in the lobe's tail; lights are chosen by power. */
(function () {
  "use strict";
  var B = window.Book;
  var root = document.getElementById("mis-fig");
  if (!B || !root) return;
  var dyn = document.getElementById("mis-dyn");
  var size = document.getElementById("mis-size");
  var pos = document.getElementById("mis-pos");
  var rough = document.getElementById("mis-rough");
  var bBal = document.getElementById("mis-balance");
  var bPow = document.getElementById("mis-power");
  var bTwo = document.getElementById("mis-two");
  var readout = document.getElementById("mis-readout");
  var heuristic = "power", two = false;
  var DEG = Math.PI / 180, MIRROR = 25 * DEG;
  var LAMP2 = { c: -40 * DEG, s: 4 * DEG, R: 160 };        // the second light: small, bright, in the tail

  function grid(n) {
    var th = new Float64Array(n), d = Math.PI / (n - 1);
    for (var i = 0; i < n; i++) th[i] = -Math.PI / 2 + i * d;
    return { th: th, d: d, n: n };
  }
  var G = grid(1201), GH = grid(401);                      // the plot's grid, and the maps' coarser one

  function compute(g, c, s, a) {
    var n = g.n, th = g.th, dth = g.d;
    var pB = new Float64Array(n), pL = new Float64Array(n), f = new Float64Array(n);
    var sb = 0, sl = 0, i;
    for (i = 0; i < n; i++) {
      var t = (th[i] - MIRROR) / a;
      pB[i] = 1 / ((1 + t * t) * (1 + t * t));
      sb += pB[i] * dth;
      var le = Math.abs(th[i] - c) <= s ? 1 : 0;
      if (two && Math.abs(th[i] - LAMP2.c) <= LAMP2.s) le = Math.max(le, LAMP2.R);
      pL[i] = le;                                          // the emitted radiance, for now
      sl += le * dth;
    }
    var mu = 0;
    for (i = 0; i < n; i++) {
      pB[i] /= sb;
      f[i] = pB[i] * pL[i];                                // the integrand: the lobe times the radiance
      pL[i] = sl > 0 ? pL[i] / sl : 0;                     // the light sampler's density, by power
      mu += f[i] * dth;
    }
    return { pB: pB, pL: pL, f: f, mu: mu, g: g };
  }

  function weightL(pl, pb, h) {
    if (pl <= 0) return 0;
    if (h === "balance") return pl / (pl + pb);
    return (pl * pl) / (pl * pl + pb * pb);
  }

  // Relative errors: two samples of either technique alone, or one of each combined by MIS.
  function errors(d) {
    var n = d.g.n, dth = d.g.d, mu = d.mu, i;
    var eL2 = 0, eB2 = 0;
    for (i = 0; i < n; i++) {
      if (d.pL[i] > 0) eL2 += d.f[i] * d.f[i] / d.pL[i] * dth;
      if (d.pB[i] > 0) eB2 += d.f[i] * d.f[i] / d.pB[i] * dth;
    }
    var vL = Math.max(eL2 - mu * mu, 0), vB = Math.max(eB2 - mu * mu, 0);
    function mis(h) {
      var m1 = 0, m2 = 0, n1 = 0, n2 = 0;
      for (var i = 0; i < n; i++) {
        if (d.f[i] <= 0) continue;
        var wl = weightL(d.pL[i], d.pB[i], h), wb = 1 - wl;
        if (d.pL[i] > 0) { m1 += (wl * d.f[i]) * (wl * d.f[i]) / d.pL[i] * dth; n1 += wl * d.f[i] * dth; }
        m2 += (wb * d.f[i]) * (wb * d.f[i]) / d.pB[i] * dth;
        n2 += wb * d.f[i] * dth;
      }
      return Math.max(m1 - n1 * n1, 0) + Math.max(m2 - n2 * n2, 0);
    }
    return {
      light: Math.sqrt(vL / 2) / mu,
      bsdf: Math.sqrt(vB / 2) / mu,
      balance: Math.sqrt(mis("balance")) / mu,
      power: Math.sqrt(mis("power")) / mu
    };
  }

  function fmt(e) {
    if (!isFinite(e)) return "∞";
    if (e >= 10) return e.toFixed(0);
    if (e >= 1) return e.toFixed(1);
    if (e >= 0.01) return e.toFixed(2);
    return e.toPrecision(1);
  }
  function text(x, y, cls, size, s, anchor) {
    var t = B.svg("text", { x: String(x), y: String(y), "class": cls, "font-size": String(size) }, dyn);
    if (anchor) t.setAttribute("text-anchor", anchor);
    t.textContent = s;
    return t;
  }

  var X0 = 70, X1 = 470;
  function xOf(t) { return X0 + (t + Math.PI / 2) / Math.PI * (X1 - X0); }
  // the shared log scale of the densities: 1e-3 at the bottom, 1e2 at the top
  var DTOP = 38, DBASE = 166;
  function yLog(v) {
    var t = (Math.log(Math.max(v, 1e-3)) / Math.LN10 + 3) / 5;
    return DBASE - (DBASE - DTOP) * Math.max(0, Math.min(1, t));
  }

  // The error maps over light half-width (1 to 60 degrees) and roughness (0.02 to 0.8), both on log scales.
  var MS = 12, MR = 10, MAPW = 150, MAPH = 100, MAPY = 470, MAPX = [70, 240, 410, 580];
  function sOf(k) { return Math.exp(Math.log(1) + (Math.log(60) - Math.log(1)) * k / (MS - 1)) * DEG; }
  function aOf(k) { return Math.exp(Math.log(0.02) + (Math.log(0.8) - Math.log(0.02)) * k / (MR - 1)); }
  var mapCache = null;
  function maps(c) {
    var key = c + "|" + two;
    if (mapCache && mapCache.key === key) return mapCache.v;
    var v = [];
    for (var kr = 0; kr < MR; kr++) for (var ks = 0; ks < MS; ks++) v.push(errors(compute(GH, c, sOf(ks), aOf(kr))));
    mapCache = { key: key, v: v };
    return v;
  }

  function draw() {
    var c = parseFloat(pos.value) * DEG, s = parseFloat(size.value) * DEG, a = parseFloat(rough.value);
    var d = compute(G, c, s, a), th = G.th, N = G.n, i;
    B.clear(dyn);

    // ---- the densities, on one logarithmic scale
    [[1e-2, "0.01"], [1, "1"], [100, "100"]].forEach(function (g) {
      B.svg("path", { d: "M" + X0 + " " + yLog(g[0]) + "H" + X1, "class": "grid", "stroke-width": "1" }, dyn);
      text(X0 - 6, yLog(g[0]) + 4, "t-m", 12, g[1], "end");
    });
    var mx = xOf(MIRROR);
    B.svg("path", { d: "M" + mx + " " + (DBASE + 4) + "V" + (DBASE - 4), "class": "s-p", "stroke-width": "2" }, dyn);
    text(mx, DBASE + 30, "t-p", 12, "mirror", "middle");
    var pb = [], pl = [];
    for (i = 0; i < N; i += 2) pb.push([xOf(th[i]), yLog(d.pB[i])]);
    B.svg("path", { d: B.path(pb), "class": "s-p nf", "stroke-width": "2.2" }, dyn);
    var run = null;
    for (i = 0; i < N; i++) {
      if (d.pL[i] > 0) { (run = run || []).push([xOf(th[i]), yLog(d.pL[i])]); }
      else if (run) { pl.push(run); run = null; }
    }
    if (run) pl.push(run);
    pl.forEach(function (r) {
      if (r.length < 2) return;
      var x0 = r[0][0], x1 = r[r.length - 1][0];
      var dd = "M" + x0.toFixed(1) + " " + DBASE + B.path(r).replace(/^M/, "L") + "L" + x1.toFixed(1) + " " + DBASE;
      B.svg("path", { d: dd, "class": "s-y nf", "stroke-width": "2.2" }, dyn);
    });
    // where the weights swap: the light's density crosses the BSDF's
    var swaps = 0;
    for (i = 1; i < N; i++) {
      if (d.pL[i] <= 0 || d.pL[i - 1] <= 0) continue;
      if ((d.pL[i] - d.pB[i]) * (d.pL[i - 1] - d.pB[i - 1]) < 0) {
        var xs = xOf(th[i]);
        B.svg("path", { d: "M" + xs + " " + DTOP + "V" + DBASE, "class": "s-v", "stroke-width": "1.2", "stroke-dasharray": "4 4" }, dyn);
        if (!swaps) text(xs + 4, DTOP + 10, "t-v", 12, "weights swap");
        swaps++;
      }
    }
    [[-90, "−90°"], [-45, "−45°"], [0, "0°"], [45, "45°"], [90, "90°"]].forEach(function (l) {
      text(xOf(l[0] * DEG), DBASE + 16, "t-m", 12, l[1], "middle");
    });

    // ---- the integrand over the lit directions, split by the weights
    var a0 = Infinity, a1 = -Infinity;
    for (i = 0; i < N; i++) if (d.f[i] > 0) { a0 = Math.min(a0, th[i]); a1 = Math.max(a1, th[i]); }
    if (!(a1 > a0)) { a0 = c - s; a1 = c + s; }
    var zx = function (t) { return X0 + (t - a0) / (a1 - a0) * (X1 - X0); };
    var ITOP = 222, IBASE = 292, maxF = 0, wl = new Float64Array(N);
    for (i = 0; i < N; i++) { maxF = Math.max(maxF, d.f[i]); wl[i] = weightL(d.pL[i], d.pB[i], heuristic); }
    var lo = [], hi = [];
    for (i = 0; i < N; i++) {
      if (th[i] < a0 || th[i] > a1) continue;
      var x = zx(th[i]);
      lo.push([x, IBASE - (IBASE - ITOP) * wl[i] * d.f[i] / maxF]);
      hi.push([x, IBASE - (IBASE - ITOP) * d.f[i] / maxF]);
    }
    if (lo.length > 1) {
      var base = [[lo[lo.length - 1][0], IBASE], [lo[0][0], IBASE]];
      B.svg("path", { d: B.path(lo.concat(base)) + "Z", "class": "f-y", "fill-opacity": "0.6" }, dyn);
      B.svg("path", { d: B.path(hi.concat(lo.slice().reverse())) + "Z", "class": "f-p", "fill-opacity": "0.6" }, dyn);
      B.svg("path", { d: B.path(hi), "class": "s-b nf", "stroke-width": "1.6" }, dyn);
    }
    B.svg("path", { d: "M" + X0 + " " + IBASE + "H" + X1, "class": "ax", "stroke-width": "1" }, dyn);
    text(X0, 212, "t-m", 14, "the integrand, split: the light's share below, the BSDF's above");

    // ---- the weights across the same span
    var WTOP = 340, WBASE = 400, lw = [], bw = [];
    for (i = 0; i < N; i++) {
      if (th[i] < a0 || th[i] > a1 || d.f[i] <= 0) { if (lw.length) { draww(); } continue; }
      lw.push([zx(th[i]), WBASE - (WBASE - WTOP) * wl[i]]);
      bw.push([zx(th[i]), WBASE - (WBASE - WTOP) * (1 - wl[i])]);
    }
    if (lw.length) draww();
    function draww() {
      if (lw.length > 1) {
        B.svg("path", { d: B.path(bw), "class": "s-p nf", "stroke-width": "2.4" }, dyn);
        B.svg("path", { d: B.path(lw), "class": "s-y nf", "stroke-width": "2.4" }, dyn);
      }
      lw = []; bw = [];
    }
    B.svg("path", { d: "M" + X0 + " " + WTOP + "H" + X1, "class": "grid", "stroke-width": "1" }, dyn);
    B.svg("path", { d: "M" + X0 + " " + WBASE + "H" + X1, "class": "ax", "stroke-width": "1" }, dyn);
    text(X0 - 6, WTOP + 4, "t-m", 12, "1", "end");
    text(X0 - 6, WBASE + 4, "t-m", 12, "0", "end");
    text(X0, 330, "t-m", 14, "MIS weights: the light's (yellow), the BSDF's (pink)");
    text(X0, WBASE + 16, "t-m", 12, (a0 / DEG).toFixed(0) + "°", "start");
    text(X1, WBASE + 16, "t-m", 12, (a1 / DEG).toFixed(0) + "°", "end");
    text((X0 + X1) / 2, WBASE + 16, "t-m", 12, "across the lit directions", "middle");

    // ---- the error bars, log scale 0.01 to 100
    var e = errors(d);
    var BX = 545, BW = 190, rows = [
      ["light sampling", e.light, "f-y"], ["BSDF sampling", e.bsdf, "f-p"],
      ["MIS, balance", e.balance, "f-b"], ["MIS, power", e.power, "f-b"]];
    function lx(v) {
      var t = (Math.log(Math.max(v, 1e-3)) / Math.LN10 + 2) / 4;
      return BX + BW * Math.max(0, Math.min(1, t));
    }
    [0.01, 0.1, 1, 10, 100].forEach(function (v) {
      var x = lx(v);
      B.svg("path", { d: "M" + x + " 44V" + 262, "class": "grid", "stroke-width": "1" }, dyn);
      text(x, 278, "t-m", 12, String(v), "middle");
    });
    rows.forEach(function (r, k) {
      var y = 58 + k * 54;
      text(BX, y, "t-m", 14, r[0]);
      var bold = (heuristic === "balance" && k === 2) || (heuristic === "power" && k === 3);
      B.svg("rect", { x: String(BX), y: String(y + 8), width: String(Math.max(2, lx(r[1]) - BX)), height: "16",
        "class": r[2], "fill-opacity": (k < 2 || bold) ? "0.9" : "0.45" }, dyn);
      var inside = lx(r[1]) + 6 > 725;
      text(inside ? 725 : lx(r[1]) + 6, y + 21, "", 13, fmt(r[1]), inside ? "end" : "start");
    });
    text(BX, 22, "t-m", 14, "relative error, two samples");
    // the legend of the curves
    [["s-y", "light sampler's density"], ["s-p", "BSDF sampler's density"], ["s-b", "integrand"]].forEach(function (l, k) {
      var y = 318 + k * 22;
      B.svg("path", { d: "M" + BX + " " + (y - 4) + "h22", "class": l[0], "stroke-width": "2.4" }, dyn);
      text(BX + 30, y, "t-m", 13, l[1]);
    });

    // ---- the maps: each estimator's error over light size and roughness, at this direction
    var mv = maps(c);
    text(X0, 452, "t-m", 14, "relative error over light half-width (1° to 60°, across) and roughness (0.02 to 0.8, up), at this direction");
    ["light", "BSDF", "MIS, balance", "MIS, power"].forEach(function (name, k) {
      var x0 = MAPX[k], cw = MAPW / MS, ch = MAPH / MR, key = ["light", "bsdf", "balance", "power"][k];
      for (var kr = 0; kr < MR; kr++) for (var ks = 0; ks < MS; ks++) {
        var v = mv[kr * MS + ks][key];
        var t = Math.max(0, Math.min(1, (Math.log(Math.max(v, 1e-4)) / Math.LN10 + 2) / 4));
        B.svg("rect", { x: (x0 + ks * cw).toFixed(1), y: (MAPY + MAPH - (kr + 1) * ch).toFixed(1),
          width: (cw + 0.3).toFixed(1), height: (ch + 0.3).toFixed(1), "class": "f-w",
          "fill-opacity": (0.04 + 0.96 * t).toFixed(3) }, dyn);
      }
      // where the sliders are
      var ux = Math.log(Math.max(1, Math.min(60, s / DEG))) / Math.log(60);
      var uy = (Math.log(a) - Math.log(0.02)) / (Math.log(0.8) - Math.log(0.02));
      B.svg("circle", { cx: (x0 + ux * MAPW).toFixed(1), cy: (MAPY + MAPH - uy * MAPH).toFixed(1), r: "4.5",
        "class": "s-b nf", "stroke-width": "2" }, dyn);
      B.svg("rect", { x: String(x0), y: String(MAPY), width: String(MAPW), height: String(MAPH), "class": "ax nf", "stroke-width": "1" }, dyn);
      text(x0, MAPY + MAPH + 18, k === 0 ? "t-y" : (k === 1 ? "t-p" : "t-b"), 13, name);
    });
    text(X0, MAPY + MAPH + 40, "t-m", 12, "each map's shade: dark for a relative error below 0.01, white above 100; the ring marks the sliders");

    var best = Math.min(e.light, e.bsdf), worst = Math.max(e.light, e.bsdf);
    var m = heuristic === "balance" ? e.balance : e.power;
    var verdict;
    if (m < best * 0.95) verdict = "better than either technique alone, by " + (best / m).toFixed(1) + " times.";
    else if (m <= best * 1.05) verdict = "as good as the better technique.";
    else verdict = (m / best).toFixed(1) + " times the better technique's error, and " + (worst / m).toFixed(1) +
      " times below the worse one's.";
    readout.innerHTML = "Relative error with two samples: light sampling <b>" + fmt(e.light) +
      "</b>, BSDF sampling <b>" + fmt(e.bsdf) + "</b>, MIS (" + heuristic + ") <b>" + fmt(m) + "</b>: " + verdict;
  }

  function setHeuristic(h) {
    heuristic = h;
    bBal.setAttribute("aria-pressed", h === "balance" ? "true" : "false");
    bPow.setAttribute("aria-pressed", h === "power" ? "true" : "false");
    draw();
  }
  bBal.addEventListener("click", function () { setHeuristic("balance"); });
  bPow.addEventListener("click", function () { setHeuristic("power"); });
  bTwo.addEventListener("click", function () {
    two = !two;
    bTwo.setAttribute("aria-pressed", two ? "true" : "false");
    draw();
  });
  B.range(size, document.getElementById("mis-size-o"), function (v) { return "±" + v.toFixed(0) + "°"; }, draw);
  B.range(pos, document.getElementById("mis-pos-o"), function (v) { return v.toFixed(0) + "°"; }, draw);
  B.range(rough, document.getElementById("mis-rough-o"), function (v) { return v.toFixed(2); }, draw);
})();

/* Figure 8.3: a path tracer in a flat world. A room with a lamp, an opening for the sun and a glass ball; the
   estimators of sections 8.2 to 8.6 and the light tracer of section 8.10, rendered progressively against a
   reference. */
(function () {
  "use strict";
  /* ---- the flatland path tracer's core (also run by the reference build, unchanged) ---------------------------- */
  var FLAT = (function () {
    var WALL = 0, FLOOR = 1, LAMP = 2, SKY = 3, GLASS = 4;
    var ETA = 1.5, RHO_WALL = 0.6, RHO_FLOOR = 0.7, E_SUN = 2.2, LAMP_POWER = 10;
    var SUN_HALF = 2 * Math.PI / 180;                       // the disc sun's half-width
    var SX = 0.33, SY = 1, SL = Math.sqrt(SX * SX + SY * SY);
    SX /= SL; SY /= SL;                                      // toward the sun
    var SUN_ANG = Math.atan2(SY, SX);
    var LAMP_C = 4.4, OPEN_L = 6.0, OPEN_R = 8.8;
    var BALL_X = 6.15, BALL_Y = 1.2, BALL_R = 0.8;
    var CAM_X = 0.45, CAM_Y = 5.5;
    var NPIX = 120;
    var VX = 0.48238, VY = -0.87596, VL = Math.sqrt(VX * VX + VY * VY);
    VX /= VL; VY /= VL;                                      // the view direction
    var TX = -VY, TY = VX;                                   // the image line's direction
    var U = Math.tan(17.031 * Math.PI / 180), DU = 2 * U / NPIX;

    function Scene(lampW, rough, disc) {
      var l0 = LAMP_C - lampW / 2, l1 = LAMP_C + lampW / 2;
      this.lampW = lampW;
      this.lampL = l0;
      this.lampLe = LAMP_POWER / lampW;
      this.rough = rough;                                    // 1 = matte (Lambertian)
      this.c = 1 - rough;                                    // the wrapped Cauchy lobe's concentration
      this.disc = disc;
      this.segs = [
        [0, 0, 10, 0, 0, 1, FLOOR],
        [0, 0, 0, 6, 1, 0, WALL],
        [10, 0, 10, 6, -1, 0, WALL],
        [0, 6, l0, 6, 0, -1, WALL],
        [l0, 6, l1, 6, 0, -1, LAMP],
        [l1, 6, OPEN_L, 6, 0, -1, WALL],
        [OPEN_L, 6, OPEN_R, 6, 0, -1, SKY],
        [OPEN_R, 6, 10, 6, 0, -1, WALL]
      ];
    }

    // The nearest hit of the ray o + t d (|d| = 1) with t in (eps, tmax): fills h, returns false on a miss.
    var h = { t: 0, x: 0, y: 0, nx: 0, ny: 0, m: 0 };
    Scene.prototype.hit = function (ox, oy, dx, dy, tmax) {
      var best = tmax, m = -1, nx = 0, ny = 0, s, i;
      for (i = 0; i < this.segs.length; i++) {
        s = this.segs[i];
        var ex = s[2] - s[0], ey = s[3] - s[1];
        var den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-12) continue;
        var wx = s[0] - ox, wy = s[1] - oy;
        var t = (wx * ey - wy * ex) / den;
        var u = (wx * dy - wy * dx) / den;
        if (t > 1e-6 && t < best && u >= 0 && u <= 1) { best = t; m = s[6]; nx = s[4]; ny = s[5]; }
      }
      var cx = ox - BALL_X, cy = oy - BALL_Y;
      var b = cx * dx + cy * dy, c = cx * cx + cy * cy - BALL_R * BALL_R, disc = b * b - c;
      if (disc > 0) {
        var sq = Math.sqrt(disc), t0 = -b - sq, t1 = -b + sq;
        var tt = t0 > 1e-6 ? t0 : (t1 > 1e-6 ? t1 : -1);
        if (tt > 0 && tt < best) {
          best = tt; m = GLASS;
          nx = (ox + tt * dx - BALL_X) / BALL_R; ny = (oy + tt * dy - BALL_Y) / BALL_R;
        }
      }
      if (m < 0) return false;
      h.t = best; h.x = ox + best * dx; h.y = oy + best * dy; h.nx = nx; h.ny = ny; h.m = m;
      return true;
    };

    // Does the ray from (ox, oy) along d leave through the opening, unblocked? (A shadow ray toward the sun.)
    Scene.prototype.seesSky = function (ox, oy, dx, dy) {
      return this.hit(ox, oy, dx, dy, 1e9) && h.m === SKY;
    };

    // The wrapped Cauchy lobe around the angle mu, concentration c, and its sampling.
    function cauchy(th, mu, c) {
      return (1 - c * c) / (2 * Math.PI * (1 + c * c - 2 * c * Math.cos(th - mu)));
    }

    // At a rough vertex: f |cos| for incident angle ti (radians from the normal), outgoing to, and the BSDF
    // sampler's density for ti. The floor's lobe is defined so that f |cos ti| = rho g(ti), sampled exactly.
    function fcos(sc, mat, ti, to) {
      if (Math.abs(ti) >= Math.PI / 2) return 0;
      if (mat === FLOOR && sc.rough < 1) return RHO_FLOOR * cauchy(ti, -to, sc.c);
      return (mat === FLOOR ? RHO_FLOOR : RHO_WALL) * 0.5 * Math.cos(ti);
    }
    function pdf(sc, mat, ti, to) {
      if (mat === FLOOR && sc.rough < 1) return cauchy(ti, -to, sc.c);
      return Math.abs(ti) < Math.PI / 2 ? 0.5 * Math.cos(ti) : 0;
    }
    function sampleAngle(sc, mat, to, u) {
      if (mat === FLOOR && sc.rough < 1) {
        var k = (1 - sc.c) / (1 + sc.c);
        return -to + 2 * Math.atan(k * Math.tan(Math.PI * (u - 0.5)));
      }
      return Math.asin(2 * u - 1);
    }
    function wrap(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }

    // The angle of direction (dx, dy) from the normal (nx, ny), signed by the tangent (ny, -nx).
    function angleOf(nx, ny, dx, dy) { return Math.atan2(dx * ny - dy * nx, dx * nx + dy * ny); }
    var dv = { x: 0, y: 0 };
    function dirOf(nx, ny, a) {
      var c = Math.cos(a), s = Math.sin(a);
      dv.x = nx * c + ny * s; dv.y = ny * c - nx * s;
    }

    function fresnel(ci, eta) {               // unpolarised, ci = cos of incidence, eta = n_t / n_i
      var s2 = (1 - ci * ci) / (eta * eta);
      if (s2 >= 1) return 1;
      var ct = Math.sqrt(1 - s2);
      var rs = (ci - eta * ct) / (ci + eta * ct), rp = (eta * ci - ct) / (eta * ci + ct);
      return 0.5 * (rs * rs + rp * rp);
    }
    // Scatters (dx, dy) at the glass surface point with outward normal (nx, ny); returns the new direction in dv.
    function glass(dx, dy, nx, ny, u) {
      var cos = -(dx * nx + dy * ny), eta = ETA;
      if (cos < 0) { nx = -nx; ny = -ny; cos = -cos; eta = 1 / ETA; }
      var F = fresnel(cos, eta);
      if (u < F) { dv.x = dx + 2 * cos * nx; dv.y = dy + 2 * cos * ny; return; }
      var r = 1 / eta, k = 1 - r * r * (1 - cos * cos), ct = Math.sqrt(k);
      dv.x = r * dx + (r * cos - ct) * nx; dv.y = r * dy + (r * cos - ct) * ny;
    }

    function pow2(a, b) { return a * a / (a * a + b * b); }
    var prevN = [0, 0];

    // One camera path through pixel j. mode: "bsdf", "nee", "mis", "both", "lt" (MIS, the light tracer owning
    // L S+ D E), "full" (MIS, the reference's light tracer owning every L S ... D E). rec, if given, records the
    // path's segments for drawing.
    Scene.prototype.cameraPath = function (j, rng, mode, rec) {
      var u = -U + (j + rng()) * DU;
      var dx = VX + u * TX, dy = VY + u * TY, dl = Math.sqrt(dx * dx + dy * dy);
      dx /= dl; dy /= dl;
      var ox = CAM_X, oy = CAM_Y, beta = 1, L = 0;
      var prevRough = false, prevMat = -1, prevTo = 0, firstRough = false, nRough = 0;
      var useNee = mode !== "bsdf", useHit = mode !== "nee";
      var mis = mode === "mis" || mode === "lt" || mode === "full";
      for (var depth = 0; depth < 64; depth++) {
        var ok = this.hit(ox, oy, dx, dy, 1e9);
        if (!ok) break;
        var hx = h.x, hy = h.y, nx = h.nx, ny = h.ny, m = h.m;
        if (rec) rec.push([ox, oy, hx, hy, depth === 0 ? "cam" : "bsdf", 1, beta]);
        if (m === LAMP || m === SKY) {
          var Le = 0, pLight = 0;
          if (m === LAMP && dy > 0) {
            Le = this.lampLe;
            var cosY = dy;                                    // the lamp faces down
            pLight = (1 / this.lampW) * h.t / cosY;
          } else if (m === SKY && this.disc) {
            var a = wrap(Math.atan2(dy, dx) - SUN_ANG);
            if (Math.abs(a) <= SUN_HALF) { Le = E_SUN / (2 * SUN_HALF); pLight = 1 / (2 * SUN_HALF); }
          }
          if (Le > 0) {
            var w = 1;
            if (prevRough) {
              if (!useHit) w = 0;
              else if (mis) w = pow2(pdf(this, prevMat, angleOf(prevN[0], prevN[1], dx, dy), prevTo), pLight);
            } else if (m === SKY && depth > 0 && firstRough &&
                ((mode === "lt" && nRough === 1) || mode === "full")) {
              w = 0;                                         // the light tracer owns this path
            }
            L += beta * Le * w;
            if (rec && w > 0) rec[rec.length - 1][5] = w;
          }
          break;
        }
        if (m === GLASS) {
          glass(dx, dy, nx, ny, rng());
          dx = dv.x; dy = dv.y;
          ox = hx; oy = hy; prevRough = false;
          prevMat = GLASS;
          continue;
        }
        // a rough vertex
        if (depth === 0) firstRough = true;
        nRough++;
        var to = angleOf(nx, ny, -dx, -dy);
        if (useNee) {
          // the lamp: a uniform point on it
          var lx = this.lampL + rng() * this.lampW, ly = 6;
          var ex = lx - hx, ey = ly - hy, d2 = ex * ex + ey * ey, d = Math.sqrt(d2);
          ex /= d; ey /= d;
          if (ey > 0) {
            var ti = angleOf(nx, ny, ex, ey), fc = fcos(this, m, ti, to);
            if (fc > 0 && this.hit(hx, hy, ex, ey, d + 1e-4) && h.m === LAMP) {
              var pL = (1 / this.lampW) * d / ey;            // in angle at the vertex: p_A r / |cos|
              var wl = mis ? pow2(pL, pdf(this, m, ti, to)) : 1;
              L += beta * fc * this.lampLe / pL * wl;
              if (rec) rec.push([hx, hy, lx, ly, "shadowLamp", wl, beta]);
            } else if (rec) rec.push([hx, hy, h.x, h.y, "blocked", 0, beta]);
          }
          // the sun: its one direction, or a direction in its disc
          var sa = this.disc ? SUN_ANG + (2 * rng() - 1) * SUN_HALF : SUN_ANG;
          var sx = Math.cos(sa), sy = Math.sin(sa);
          var tis = angleOf(nx, ny, sx, sy), fcs = fcos(this, m, tis, to);
          if (fcs > 0) {
            var vis = this.seesSky(hx, hy, sx, sy);
            if (vis) {
              var ws = 1, contrib;
              if (this.disc) {
                var pS = 1 / (2 * SUN_HALF);
                ws = mis ? pow2(pS, pdf(this, m, tis, to)) : 1;
                contrib = fcs * (E_SUN / (2 * SUN_HALF)) / pS;
              } else contrib = fcs * E_SUN;
              L += beta * contrib * ws;
              if (rec) rec.push([hx, hy, h.x, h.y, "shadowSun", ws, beta]);
            } else if (rec) rec.push([hx, hy, h.x, h.y, "blocked", 0, beta]);
          }
        }
        // grow the path
        var tn = sampleAngle(this, m, to, rng());
        if (Math.abs(tn) >= Math.PI / 2) break;               // below the horizon: absorbed
        var fcN = fcos(this, m, tn, to), pN = pdf(this, m, tn, to);
        if (pN <= 0) break;
        beta *= fcN / pN;
        if (depth >= 2) {
          var q = Math.min(1, beta);
          if (rng() >= q) break;
          beta /= q;
        }
        dirOf(nx, ny, tn);
        prevN[0] = nx; prevN[1] = ny; prevTo = to; prevMat = m; prevRough = true;
        ox = hx; oy = hy; dx = dv.x; dy = dv.y;
      }
      return L;
    };

    // One light path from the sun, entering through the opening. Adds its contributions to img (per pixel, before
    // the division by the number of light paths). full: connect every rough vertex after a smooth first one (the
    // reference); otherwise only the first rough vertex after one or more smooth ones (L S+ D E).
    Scene.prototype.lightPath = function (rng, img, full, rec) {
      var ox = OPEN_L + rng() * (OPEN_R - OPEN_L), oy = 6 - 1e-6;
      var sa = this.disc ? SUN_ANG + (2 * rng() - 1) * SUN_HALF : SUN_ANG;
      var dx = -Math.cos(sa), dy = -Math.sin(sa);
      var alpha = E_SUN * (OPEN_R - OPEN_L) * (-dy);       // flux through the opening per path
      var spec = 0, rough = 0, first = true;
      for (var depth = 0; depth < 64; depth++) {
        if (!this.hit(ox, oy, dx, dy, 1e9)) return;
        var hx = h.x, hy = h.y, nx = h.nx, ny = h.ny, m = h.m;
        if (rec) rec.push([ox, oy, hx, hy, "light", 1, alpha]);
        if (m === LAMP || m === SKY) return;
        if (m === GLASS) {
          if (first) spec = 1;
          glass(dx, dy, nx, ny, rng());
          ox = hx; oy = hy; dx = dv.x; dy = dv.y; first = false;
          continue;
        }
        if (first) return;                                   // L D ...: the camera's paths
        first = false;
        rough++;
        // connect to the camera
        var cx = CAM_X - hx, cy = CAM_Y - hy, d = Math.sqrt(cx * cx + cy * cy);
        cx /= d; cy /= d;
        var cosO = cx * nx + cy * ny;
        var ti = angleOf(nx, ny, -dx, -dy), to = angleOf(nx, ny, cx, cy);
        if (cosO > 0) {
          var ux = -cx, uy = -cy, along = ux * VX + uy * VY;
          if (along > 0) {
            var uu = (ux * TX + uy * TY) / along, j = Math.floor((uu + U) / DU);
            if (j >= 0 && j < NPIX && !(this.hit(hx, hy, cx, cy, d - 1e-4))) {
              var f = fcos(this, m, ti, to) / Math.max(Math.cos(ti), 1e-6);
              // W_e = 1 / (DU cos^3), G = cos_y cos_c / d, and cos_c = along
              img[j] += alpha * f * cosO / (d * DU * along * along);
              if (rec) rec.push([hx, hy, CAM_X, CAM_Y, "conn", 1, alpha]);
            }
          }
        }
        if (!full) return;
        // continue the light path (the reference only): sample the outgoing direction
        var tn, wgt;
        if (m === FLOOR && this.rough < 1) {
          var k = (1 - this.c) / (1 + this.c);
          tn = -ti + 2 * Math.atan(k * Math.tan(Math.PI * (rng() - 0.5)));
          if (Math.abs(tn) >= Math.PI / 2) return;
          wgt = RHO_FLOOR * Math.cos(tn) / Math.max(Math.cos(ti), 1e-6);
        } else {
          tn = Math.asin(2 * rng() - 1);
          wgt = m === FLOOR ? RHO_FLOOR : RHO_WALL;
        }
        var q = Math.min(0.95, wgt);
        if (rng() >= q) return;
        alpha *= wgt / q;
        dirOf(nx, ny, tn);
        ox = hx; oy = hy; dx = dv.x; dy = dv.y;
      }
    };

    return {
      Scene: Scene, NPIX: NPIX,
      geom: { lampC: LAMP_C, openL: OPEN_L, openR: OPEN_R, ballX: BALL_X, ballY: BALL_Y, ballR: BALL_R,
        camX: CAM_X, camY: CAM_Y, vx: VX, vy: VY, tx: TX, ty: TY, U: U, sx: SX, sy: SY }
    };
  })();

  // The references: camera paths with MIS and a light tracer that owns every path whose first vertex after the
  // sun is smooth, 65,536 samples a pixel; keyed by sun (0 point, 1 disc), lamp width and roughness.
  var FLAT_REF = {
    "000": [0.6509,0.6687,0.6713,0.6866,0.684,0.6954,0.7348,0.7597,0.7907,0.8145,0.8625,0.9278,1.015,1.105,1.226,1.378,1.572,1.84,2.178,2.672,3.343,4.307,5.713,7.458,9.348,10.58,10.41,8.916,6.968,5.256,4.005,3.075,2.455,2.011,1.667,1.423,1.224,1.08,0.9633,0.8821,0.7952,0.7411,0.6764,0.6178,0.5779,0.533,0.4849,0.4435,0.3968,0.3557,0.3094,0.2692,0.2382,0.2128,0.1902,0.1796,0.1659,0.1573,0.1476,0.1351,0.131,0.1207,0.1203,0.113,0.1112,0.1048,0.09993,0.0969,0.09716,0.09476,0.0966,0.09128,0.09094,0.09652,0.2788,0.3133,0.315,0.3207,0.3331,0.3698,0.4459,0.617,0.7661,0.7879,0.7405,0.6958,0.6746,0.6904,0.6254,0.5715,0.5259,0.5349,0.4954,0.4827,0.4666,0.3649,0.3213,0.3036,0.2962,0.2756,0.2688,0.2846,0.2877,0.3221,0.3457,0.4315,0.5022,0.5065,0.5763,1.776,15.27,8.499,1.752,0.2865,0.09993,0.1067,0.1611,0.4218,0.9398,0.6523],
    "001": [0.9186,0.9351,0.9772,1.006,1.052,1.107,1.175,1.215,1.289,1.356,1.453,1.538,1.638,1.77,1.881,2.024,2.18,2.333,2.504,2.687,2.853,3.041,3.194,3.311,3.415,3.453,3.451,3.396,3.306,3.168,3.008,2.841,2.637,2.464,2.275,2.103,1.939,1.791,1.645,1.52,1.411,1.304,1.215,1.125,1.04,0.9758,0.9093,0.8471,0.7935,0.746,0.693,0.6578,0.6167,0.5803,0.5399,0.5202,0.4869,0.462,0.4399,0.4197,0.4005,0.3928,0.3667,0.3569,0.3421,0.3305,0.3198,0.3131,0.3074,0.3012,0.2921,0.2908,0.2883,0.2918,0.8268,0.942,0.9287,0.9239,0.924,0.9271,0.9315,0.951,0.9656,0.9916,1.012,1.024,1.028,1.054,0.974,0.9108,0.8756,0.8364,0.8185,0.799,0.7902,0.5042,0.3877,0.377,0.3915,0.3764,0.3805,0.3959,0.4174,0.4656,0.5287,0.6029,0.7484,0.9563,1.416,2.944,6.706,7.754,4.952,0.8761,0.2554,0.2193,0.2378,0.3509,0.4587,0.5224],
    "002": [0.8776,0.8894,0.9047,0.9238,0.9298,0.9576,0.9637,0.979,0.9963,1.011,1.025,1.041,1.063,1.066,1.084,1.093,1.102,1.118,1.131,1.133,1.146,1.156,1.162,1.167,1.168,1.181,1.175,1.177,1.174,1.173,1.171,1.151,1.156,1.153,1.144,1.136,1.109,1.087,1.091,1.082,1.057,1.049,1.036,1.007,0.9882,0.9713,0.9563,0.9339,0.9274,0.9017,0.8788,0.8658,0.8512,0.8374,0.8178,0.7937,0.7772,0.7714,0.7457,0.7411,0.7109,0.7096,0.696,0.6737,0.6645,0.6446,0.6337,0.6346,0.6211,0.6154,0.6015,0.5943,0.5911,0.5684,1.305,1.464,1.461,1.422,1.407,1.397,1.386,1.376,1.369,1.353,1.359,1.347,1.354,1.327,1.311,1.292,1.281,1.264,1.241,1.235,1.232,0.7099,0.5301,0.5327,0.5327,0.5533,0.5669,0.5846,0.6239,0.6722,0.737,0.8277,0.9321,1.101,1.291,1.609,2.258,3.443,6.702,2.203,0.552,0.3551,0.2931,0.282,0.2859,0.306],
    "003": [0.7679,0.7757,0.7708,0.7783,0.7873,0.7884,0.7832,0.7926,0.7843,0.7845,0.79,0.8005,0.7983,0.8001,0.801,0.7994,0.8044,0.811,0.814,0.8078,0.8084,0.8035,0.8098,0.8193,0.823,0.8141,0.8189,0.8196,0.8297,0.8184,0.8396,0.8432,0.8263,0.8337,0.8295,0.8369,0.8398,0.8581,0.8498,0.8558,0.8557,0.8589,0.8537,0.8614,0.8497,0.8595,0.8764,0.8653,0.8697,0.8689,0.8743,0.871,0.8701,0.867,0.878,0.8747,0.8802,0.8939,0.8867,0.8869,0.8825,0.9008,0.8898,0.8897,0.8961,0.898,0.8893,0.8992,0.8986,0.8974,0.915,0.9017,0.9046,0.9176,1.491,1.639,1.647,1.648,1.645,1.642,1.66,1.652,1.66,1.661,1.662,1.668,1.675,1.684,1.682,1.682,1.682,1.697,1.695,1.699,1.707,1.164,0.9697,0.9888,0.9985,0.998,1.009,1.038,1.044,1.069,1.081,1.12,1.177,1.202,1.216,0.9248,1.071,1.718,5.975,4.873,1.76,1.133,0.8401,0.6627,0.5568,0.4758],
    "010": [0.6655,0.6658,0.6702,0.6776,0.6914,0.6992,0.7276,0.7583,0.7869,0.8372,0.8874,0.9637,1.048,1.149,1.3,1.47,1.696,2.05,2.489,3.135,3.975,5.027,6.16,7.111,7.731,8.023,7.949,7.573,6.846,5.797,4.665,3.634,2.82,2.256,1.833,1.535,1.314,1.13,0.9958,0.894,0.8169,0.7351,0.6813,0.6186,0.5747,0.5285,0.481,0.438,0.3929,0.3435,0.3079,0.2669,0.2375,0.2107,0.1886,0.175,0.1644,0.1531,0.1441,0.136,0.1313,0.1209,0.115,0.1102,0.1087,0.1014,0.09898,0.09758,0.09592,0.09326,0.09065,0.0898,0.09312,0.096,0.2763,0.3128,0.32,0.3183,0.3326,0.3625,0.4627,0.6422,0.8522,0.9534,0.8922,0.7465,0.6697,0.622,0.583,0.5541,0.5218,0.5128,0.5024,0.4751,0.4533,0.3505,0.3095,0.3046,0.285,0.2894,0.2644,0.2767,0.2936,0.3225,0.3436,0.4285,0.5101,0.4862,0.5759,1.768,15.23,8.471,1.749,0.2825,0.1012,0.1076,0.1601,0.4054,0.9429,0.6651],
    "011": [0.8871,0.919,0.9573,1.003,1.051,1.095,1.155,1.218,1.287,1.362,1.451,1.53,1.643,1.759,1.88,2.014,2.162,2.316,2.473,2.634,2.792,2.932,3.065,3.16,3.241,3.273,3.278,3.231,3.152,3.047,2.913,2.756,2.587,2.412,2.242,2.086,1.922,1.782,1.636,1.513,1.396,1.303,1.202,1.116,1.04,0.9666,0.8978,0.8492,0.7904,0.7374,0.6864,0.6458,0.6096,0.5705,0.5385,0.5086,0.4817,0.4592,0.4306,0.4126,0.3921,0.3783,0.3612,0.3498,0.339,0.3231,0.3164,0.3107,0.3008,0.294,0.2909,0.2893,0.2869,0.2884,0.82,0.9369,0.9282,0.9203,0.9192,0.9169,0.9323,0.965,0.982,1.026,1.036,1.023,1.008,0.9788,0.9486,0.9213,0.8664,0.8468,0.821,0.8005,0.7736,0.4896,0.389,0.3844,0.3767,0.3753,0.3839,0.3938,0.4224,0.4565,0.5188,0.6064,0.7377,0.9427,1.408,2.956,6.746,7.736,4.955,0.8759,0.253,0.2098,0.2606,0.3611,0.4732,0.5184],
    "012": [0.8649,0.8732,0.8851,0.9038,0.9219,0.9298,0.9482,0.9627,0.9742,0.9963,1.006,1.018,1.035,1.048,1.056,1.071,1.086,1.103,1.106,1.116,1.129,1.135,1.14,1.145,1.144,1.152,1.151,1.146,1.152,1.153,1.143,1.14,1.13,1.123,1.116,1.102,1.093,1.082,1.069,1.054,1.045,1.029,1.012,0.993,0.9736,0.9635,0.9396,0.9209,0.9008,0.8848,0.8723,0.8531,0.8317,0.8166,0.7966,0.7836,0.7672,0.7472,0.7333,0.7151,0.7059,0.689,0.6747,0.6678,0.6525,0.6425,0.6285,0.613,0.614,0.5944,0.5859,0.5746,0.5732,0.564,1.288,1.46,1.44,1.422,1.402,1.386,1.374,1.367,1.356,1.36,1.34,1.337,1.325,1.318,1.302,1.296,1.273,1.253,1.244,1.23,1.217,0.7184,0.5239,0.5259,0.5345,0.5505,0.5683,0.5848,0.6226,0.6596,0.7217,0.812,0.929,1.086,1.272,1.617,2.262,3.431,6.721,2.194,0.5568,0.3646,0.2881,0.2772,0.2873,0.3181],
    "013": [0.7516,0.758,0.7596,0.7591,0.7644,0.7641,0.7622,0.7648,0.7686,0.7718,0.7791,0.7752,0.7811,0.7786,0.7804,0.7855,0.7853,0.7914,0.7902,0.7923,0.7892,0.7954,0.7946,0.8001,0.7974,0.8044,0.8053,0.8026,0.8133,0.8157,0.8168,0.8153,0.8217,0.8172,0.8173,0.8238,0.8218,0.8271,0.8271,0.8336,0.8292,0.8411,0.8364,0.8405,0.8399,0.8414,0.843,0.8482,0.8488,0.8487,0.8513,0.8514,0.8536,0.8486,0.8647,0.8598,0.8578,0.8593,0.8636,0.8628,0.8676,0.8713,0.8691,0.8698,0.8736,0.8729,0.876,0.879,0.8795,0.8819,0.8836,0.8831,0.8886,0.8928,1.476,1.618,1.621,1.63,1.625,1.623,1.628,1.646,1.639,1.649,1.648,1.652,1.657,1.666,1.669,1.67,1.668,1.672,1.678,1.679,1.692,1.156,0.9569,0.9629,0.9708,0.9887,0.996,1.019,1.025,1.055,1.07,1.101,1.145,1.164,1.102,0.9968,1.079,1.722,5.958,4.874,1.77,1.127,0.8349,0.6549,0.5495,0.4714],
    "020": [0.6553,0.671,0.6742,0.7055,0.7194,0.739,0.7758,0.8329,0.8859,0.9564,1.064,1.189,1.378,1.645,1.994,2.448,2.946,3.416,3.823,4.099,4.326,4.464,4.565,4.607,4.669,4.676,4.662,4.645,4.592,4.478,4.376,4.174,3.916,3.544,3.072,2.542,2.065,1.658,1.356,1.145,0.9817,0.8568,0.7622,0.682,0.6167,0.556,0.5064,0.4545,0.4043,0.3575,0.31,0.2709,0.2395,0.2161,0.1981,0.1808,0.1666,0.1536,0.1451,0.1347,0.1249,0.1216,0.115,0.1114,0.1077,0.1009,0.09888,0.09516,0.09346,0.0935,0.0898,0.08983,0.09294,0.09336,0.2738,0.3133,0.3201,0.3221,0.3446,0.3851,0.4915,0.6974,0.8749,0.9038,0.8029,0.718,0.6423,0.5961,0.5605,0.5311,0.51,0.4959,0.4869,0.4686,0.447,0.3524,0.2981,0.2963,0.2823,0.2763,0.267,0.2659,0.2868,0.3036,0.3383,0.4154,0.4858,0.4764,0.5673,1.763,15.2,8.476,1.746,0.2834,0.1009,0.1078,0.164,0.4326,0.9512,0.6289],
    "021": [0.904,0.9374,0.9863,1.028,1.08,1.138,1.202,1.263,1.341,1.427,1.509,1.61,1.713,1.815,1.933,2.046,2.155,2.267,2.373,2.473,2.549,2.63,2.685,2.734,2.753,2.768,2.762,2.74,2.707,2.648,2.579,2.5,2.403,2.299,2.185,2.063,1.936,1.813,1.689,1.57,1.456,1.351,1.249,1.165,1.079,0.9994,0.9333,0.8665,0.8065,0.7466,0.7037,0.6552,0.6145,0.5795,0.5418,0.5104,0.4863,0.4596,0.4331,0.4118,0.3923,0.376,0.3587,0.3439,0.3302,0.3221,0.3123,0.3029,0.2963,0.2917,0.2866,0.2811,0.2768,0.2814,0.8181,0.9413,0.9324,0.9226,0.9301,0.9386,0.9488,0.9895,0.9918,1.002,1.007,0.9879,0.9615,0.9367,0.9051,0.8816,0.8555,0.8282,0.8129,0.7856,0.7703,0.4879,0.373,0.3722,0.3669,0.3708,0.3761,0.386,0.4148,0.4463,0.5137,0.5918,0.7202,0.9309,1.388,2.94,6.693,7.742,4.966,0.8753,0.2567,0.214,0.2628,0.3576,0.4732,0.5231],
    "022": [0.8394,0.8515,0.8647,0.8806,0.8934,0.9053,0.9205,0.9355,0.9494,0.9641,0.9746,0.9872,0.9973,1.014,1.022,1.035,1.042,1.054,1.061,1.072,1.079,1.087,1.089,1.094,1.101,1.099,1.103,1.1,1.102,1.099,1.091,1.088,1.08,1.075,1.068,1.058,1.05,1.036,1.026,1.014,0.9986,0.9838,0.9717,0.9567,0.9404,0.9242,0.9093,0.8914,0.8763,0.8592,0.842,0.8238,0.8083,0.7913,0.7791,0.7637,0.7448,0.7309,0.7188,0.7,0.6858,0.6699,0.6597,0.6481,0.6341,0.6239,0.6141,0.604,0.5919,0.581,0.5758,0.5684,0.5604,0.5545,1.282,1.449,1.43,1.414,1.401,1.382,1.371,1.361,1.348,1.341,1.333,1.318,1.306,1.292,1.287,1.271,1.259,1.25,1.241,1.224,1.215,0.6988,0.515,0.5193,0.5248,0.5412,0.5503,0.5753,0.6078,0.6532,0.7162,0.7999,0.9129,1.034,1.229,1.635,2.293,3.429,6.696,2.2,0.5573,0.3618,0.299,0.283,0.2913,0.3095],
    "023": [0.7329,0.734,0.7338,0.74,0.7347,0.7393,0.7398,0.7447,0.7432,0.7463,0.7503,0.7525,0.7507,0.7508,0.7556,0.7601,0.7634,0.7632,0.7603,0.763,0.7639,0.7666,0.7707,0.7715,0.7749,0.7781,0.7813,0.783,0.7846,0.7846,0.788,0.7854,0.7894,0.7903,0.7929,0.7962,0.8019,0.7989,0.7998,0.804,0.8021,0.8078,0.8044,0.8105,0.815,0.8121,0.8118,0.8156,0.8177,0.8205,0.8214,0.8236,0.8232,0.8231,0.8324,0.8235,0.8305,0.8365,0.8337,0.8379,0.8355,0.8405,0.8405,0.8424,0.8459,0.8424,0.8476,0.8485,0.8487,0.8499,0.8537,0.8535,0.8545,0.8567,1.444,1.589,1.595,1.593,1.595,1.595,1.6,1.603,1.611,1.611,1.614,1.617,1.623,1.626,1.628,1.641,1.637,1.639,1.643,1.646,1.649,1.123,0.9294,0.9379,0.9412,0.9565,0.9636,0.9814,0.9942,1.014,1.037,1.063,1.097,1.038,0.9822,1.025,1.187,1.733,5.962,4.849,1.768,1.124,0.8317,0.6549,0.5488,0.4807],
    "030": [0.8277,0.8821,0.9768,1.088,1.253,1.456,1.699,1.899,2.084,2.208,2.313,2.387,2.438,2.487,2.518,2.546,2.568,2.583,2.602,2.607,2.619,2.629,2.626,2.631,2.627,2.629,2.622,2.627,2.62,2.61,2.603,2.593,2.573,2.567,2.536,2.507,2.474,2.426,2.373,2.288,2.181,2.034,1.837,1.594,1.314,1.079,0.8834,0.729,0.6003,0.5089,0.4231,0.3661,0.3115,0.2759,0.242,0.2149,0.1952,0.1793,0.1651,0.1531,0.1412,0.1327,0.1238,0.1171,0.1121,0.1058,0.1025,0.09748,0.09578,0.09486,0.09452,0.093,0.0915,0.0947,0.2714,0.3154,0.3185,0.3224,0.3352,0.3744,0.4682,0.6585,0.7908,0.7786,0.7039,0.635,0.5969,0.5625,0.5529,0.5175,0.4988,0.4822,0.4751,0.4587,0.4431,0.3375,0.2983,0.2827,0.2683,0.2603,0.2581,0.2625,0.2759,0.3121,0.3223,0.3894,0.454,0.4711,0.573,1.759,15.25,8.491,1.748,0.2866,0.1025,0.1106,0.1997,0.6215,0.9421,0.5625],
    "031": [1.048,1.101,1.153,1.211,1.275,1.335,1.396,1.469,1.527,1.588,1.643,1.694,1.741,1.789,1.823,1.858,1.888,1.913,1.942,1.96,1.979,1.99,1.999,2.003,2.003,2.005,1.997,1.987,1.987,1.964,1.946,1.933,1.907,1.88,1.843,1.805,1.761,1.713,1.661,1.602,1.537,1.468,1.395,1.319,1.247,1.167,1.088,1.016,0.9488,0.8788,0.8171,0.7571,0.7024,0.6566,0.6113,0.5702,0.5314,0.4999,0.474,0.4446,0.4254,0.3985,0.3794,0.3638,0.3456,0.3351,0.325,0.3141,0.306,0.2978,0.2918,0.2884,0.2862,0.2888,0.8214,0.941,0.9258,0.9213,0.9199,0.9213,0.9394,0.9523,0.9642,0.9663,0.9622,0.938,0.9237,0.893,0.8723,0.8555,0.826,0.8104,0.7852,0.7759,0.7608,0.4755,0.3642,0.3628,0.3549,0.3615,0.3613,0.3747,0.403,0.4384,0.4895,0.5709,0.7015,0.9084,1.39,2.949,6.721,7.755,4.963,0.8826,0.2609,0.2315,0.2947,0.4085,0.5136,0.5293],
    "032": [0.8111,0.8259,0.8333,0.8427,0.8559,0.8685,0.8786,0.8872,0.8977,0.9078,0.9169,0.9274,0.9384,0.9471,0.957,0.9593,0.9674,0.9728,0.9804,0.986,0.9883,0.9945,0.9963,0.9998,1.002,0.9998,1.003,1.002,0.9995,0.9982,0.9924,0.9914,0.9836,0.9815,0.9726,0.9672,0.9593,0.9518,0.944,0.9315,0.9204,0.9114,0.8994,0.8879,0.8744,0.8627,0.8529,0.8363,0.8224,0.8106,0.795,0.7835,0.7691,0.7562,0.7398,0.7273,0.7116,0.7013,0.6896,0.6753,0.6633,0.6508,0.6384,0.6288,0.6163,0.6037,0.5982,0.5866,0.577,0.5676,0.5636,0.554,0.5494,0.5404,1.267,1.432,1.421,1.399,1.386,1.372,1.356,1.343,1.332,1.322,1.308,1.295,1.287,1.275,1.263,1.253,1.243,1.233,1.22,1.211,1.199,0.6886,0.5,0.5063,0.5108,0.5188,0.5375,0.559,0.6,0.6383,0.6765,0.7515,0.8585,0.9978,1.212,1.619,2.301,3.456,6.712,2.206,0.5635,0.3635,0.3038,0.2929,0.3027,0.3266],
    "033": [0.6929,0.6937,0.6952,0.701,0.6987,0.702,0.7038,0.704,0.705,0.7112,0.7095,0.7149,0.7119,0.7165,0.7184,0.7161,0.7216,0.7201,0.7233,0.7239,0.7266,0.728,0.7285,0.7277,0.7316,0.7345,0.7356,0.7387,0.7409,0.7412,0.7433,0.7459,0.7472,0.7477,0.7508,0.7537,0.754,0.7531,0.7561,0.7564,0.7594,0.7622,0.7622,0.7672,0.7634,0.7663,0.7683,0.7721,0.7731,0.7709,0.7729,0.776,0.7775,0.7807,0.7788,0.7808,0.78,0.7866,0.786,0.7874,0.7878,0.7902,0.7926,0.7951,0.7964,0.7962,0.7977,0.8012,0.8007,0.8028,0.8047,0.8045,0.8076,0.8111,1.392,1.542,1.546,1.545,1.547,1.549,1.549,1.553,1.555,1.56,1.559,1.568,1.573,1.574,1.578,1.579,1.583,1.591,1.594,1.598,1.603,1.071,0.8802,0.8873,0.8941,0.9033,0.9166,0.9267,0.9398,0.9476,0.9371,0.9265,0.9239,0.91,0.9125,1.007,1.225,1.829,6.027,4.875,1.759,1.126,0.8234,0.6506,0.5459,0.4782],
    "100": [0.6571,0.6784,0.685,0.6946,0.7183,0.7268,0.7425,0.7682,0.7929,0.8511,0.8815,0.9463,1.033,1.1,1.224,1.374,1.564,1.808,2.164,2.642,3.343,4.319,5.69,7.458,9.381,10.57,10.4,8.925,6.965,5.261,3.991,3.073,2.453,2.004,1.683,1.417,1.23,1.097,0.9593,0.8807,0.8023,0.731,0.6715,0.617,0.5678,0.5306,0.4828,0.4458,0.3926,0.3488,0.3083,0.2716,0.2362,0.2171,0.1977,0.1794,0.1637,0.1553,0.1454,0.1367,0.1308,0.1208,0.1179,0.1121,0.1067,0.1024,0.1023,0.1008,0.1076,0.1314,0.1534,0.1787,0.1962,0.219,0.2348,0.2505,0.2682,0.2881,0.311,0.3741,0.4494,0.6208,0.751,0.7851,0.7393,0.6769,0.6651,0.6715,0.5991,0.5563,0.5426,0.5177,0.4862,0.4685,0.4501,0.3634,0.3236,0.3281,0.2993,0.278,0.2711,0.2808,0.294,0.3213,0.3559,0.43,0.5013,0.5266,0.6514,2.734,12.92,9.416,1.821,0.5043,0.1115,0.112,0.1713,0.3873,1.008,0.6601],
    "101": [0.8893,0.9397,0.9641,1.017,1.068,1.096,1.16,1.217,1.292,1.362,1.454,1.546,1.657,1.749,1.881,2.024,2.174,2.341,2.506,2.69,2.871,3.024,3.21,3.323,3.403,3.451,3.456,3.401,3.303,3.163,3.002,2.823,2.644,2.458,2.276,2.1,1.946,1.789,1.642,1.504,1.409,1.302,1.212,1.126,1.043,0.9711,0.9125,0.8439,0.79,0.7419,0.6982,0.6567,0.6129,0.5746,0.5444,0.5156,0.4941,0.4656,0.4378,0.4191,0.4,0.3793,0.373,0.3593,0.3429,0.3324,0.3194,0.3119,0.3359,0.4078,0.474,0.5361,0.5885,0.6348,0.6907,0.7443,0.7795,0.8206,0.8595,0.9034,0.9355,0.9578,0.9893,0.9888,1.019,1.032,1.033,1.077,0.985,0.9306,0.886,0.8542,0.8338,0.8133,0.6994,0.5331,0.4136,0.394,0.396,0.37,0.3761,0.4088,0.4287,0.4782,0.5324,0.6219,0.7605,0.9937,1.506,3.266,6.621,7.284,4.335,1.546,0.2852,0.2338,0.2706,0.3591,0.4897,0.5252],
    "102": [0.8736,0.892,0.9137,0.9235,0.9339,0.9477,0.9599,0.9827,0.9962,1.007,1.021,1.042,1.059,1.06,1.073,1.097,1.097,1.123,1.132,1.142,1.151,1.15,1.161,1.165,1.168,1.174,1.175,1.171,1.176,1.168,1.167,1.158,1.146,1.148,1.136,1.123,1.121,1.101,1.086,1.077,1.063,1.037,1.022,1.009,0.9908,0.9697,0.9635,0.9308,0.9217,0.8974,0.8842,0.8654,0.8573,0.8322,0.8067,0.8094,0.7776,0.761,0.7495,0.7348,0.7126,0.6949,0.6854,0.676,0.6658,0.6419,0.6399,0.6317,0.6547,0.7258,0.7868,0.8601,0.9449,1.005,1.066,1.14,1.204,1.257,1.311,1.362,1.389,1.376,1.358,1.351,1.36,1.344,1.338,1.324,1.311,1.289,1.282,1.265,1.253,1.242,1.086,0.8039,0.5674,0.5327,0.5453,0.5533,0.5639,0.5977,0.6281,0.6807,0.7406,0.814,0.9468,1.105,1.319,1.659,2.357,3.73,5.151,3.126,0.6535,0.3681,0.3039,0.2846,0.3072,0.3206],
    "103": [0.7725,0.7722,0.7714,0.7719,0.775,0.7837,0.768,0.7888,0.7896,0.7917,0.7881,0.7954,0.8,0.7953,0.7935,0.8037,0.801,0.8079,0.8163,0.8113,0.8113,0.8097,0.8139,0.8141,0.8349,0.8255,0.8147,0.8392,0.8223,0.8331,0.8344,0.8415,0.8372,0.8385,0.8331,0.8512,0.8459,0.8347,0.8501,0.8543,0.8487,0.8479,0.8461,0.8561,0.8609,0.8687,0.8643,0.8631,0.8722,0.8689,0.8593,0.8678,0.8672,0.8728,0.869,0.8846,0.8898,0.8829,0.8787,0.8898,0.8911,0.8927,0.8942,0.8832,0.893,0.8885,0.8924,0.9013,0.9279,0.9791,1.041,1.113,1.166,1.23,1.291,1.345,1.427,1.489,1.55,1.62,1.648,1.652,1.655,1.664,1.667,1.694,1.661,1.69,1.689,1.676,1.691,1.702,1.702,1.7,1.555,1.278,1.01,0.9802,0.9899,0.991,1.025,1.038,1.045,1.059,1.089,1.117,1.17,1.194,1.237,0.9443,1.131,2.085,4.963,5.128,1.984,1.172,0.857,0.6733,0.5542,0.4886],
    "110": [0.6694,0.6668,0.6826,0.6827,0.7022,0.7033,0.727,0.7733,0.8092,0.8353,0.8908,0.9485,1.042,1.137,1.278,1.458,1.702,2.03,2.471,3.11,3.977,5.034,6.156,7.116,7.729,8.013,7.967,7.597,6.836,5.81,4.653,3.62,2.829,2.26,1.829,1.525,1.312,1.139,0.9989,0.8934,0.8089,0.7396,0.6724,0.6219,0.5765,0.5312,0.4901,0.4302,0.3949,0.3389,0.3015,0.2696,0.2356,0.214,0.1899,0.1739,0.1658,0.1497,0.1421,0.1386,0.1261,0.1227,0.1142,0.1104,0.1057,0.1036,0.1019,0.09678,0.1052,0.1338,0.1546,0.1772,0.1925,0.2155,0.2289,0.248,0.268,0.2849,0.3166,0.3633,0.4625,0.6393,0.863,0.9824,0.8878,0.7711,0.6776,0.6193,0.5857,0.5643,0.5374,0.5193,0.4968,0.4847,0.4432,0.3733,0.3154,0.308,0.2942,0.2804,0.2767,0.2717,0.2956,0.3147,0.3454,0.4294,0.5143,0.5075,0.6491,2.717,12.88,9.493,1.825,0.5015,0.1134,0.1075,0.1679,0.4105,0.9414,0.6586],
    "111": [0.8923,0.9239,0.9607,1.009,1.05,1.1,1.155,1.215,1.282,1.363,1.445,1.532,1.638,1.752,1.882,2.013,2.154,2.313,2.466,2.625,2.788,2.933,3.061,3.162,3.244,3.275,3.272,3.23,3.152,3.04,2.913,2.753,2.579,2.412,2.247,2.079,1.924,1.777,1.644,1.518,1.402,1.301,1.202,1.113,1.04,0.9672,0.9014,0.8399,0.7841,0.7369,0.6882,0.6521,0.6049,0.5659,0.5381,0.502,0.4792,0.4594,0.4333,0.4171,0.3932,0.3779,0.3616,0.3465,0.3359,0.3289,0.312,0.3082,0.3287,0.4013,0.4689,0.533,0.587,0.6393,0.685,0.7309,0.7696,0.8159,0.8574,0.9066,0.9381,0.9578,0.9904,1.015,1.03,1.032,1.013,0.9777,0.9523,0.921,0.8824,0.8458,0.8236,0.7933,0.7034,0.5289,0.4099,0.3882,0.3811,0.3714,0.3886,0.3948,0.4271,0.467,0.5295,0.6144,0.7555,0.9865,1.511,3.256,6.615,7.236,4.334,1.534,0.2878,0.2196,0.2495,0.3534,0.4718,0.5311],
    "112": [0.8641,0.8729,0.8956,0.9026,0.9231,0.935,0.9474,0.9619,0.9832,0.9907,1.007,1.016,1.038,1.046,1.068,1.073,1.09,1.094,1.109,1.12,1.124,1.133,1.138,1.147,1.147,1.151,1.148,1.15,1.148,1.149,1.144,1.139,1.134,1.13,1.117,1.104,1.093,1.079,1.069,1.058,1.043,1.025,1.009,0.9936,0.9698,0.9576,0.9416,0.9252,0.9048,0.8868,0.8685,0.8503,0.8359,0.8184,0.8008,0.7848,0.7676,0.7484,0.7324,0.7228,0.7089,0.6962,0.6774,0.6672,0.653,0.6386,0.6278,0.6185,0.638,0.714,0.7826,0.8497,0.9314,0.997,1.065,1.118,1.186,1.244,1.302,1.361,1.376,1.369,1.362,1.359,1.334,1.337,1.331,1.326,1.303,1.288,1.277,1.264,1.255,1.238,1.082,0.7842,0.5603,0.5296,0.538,0.5505,0.5608,0.5957,0.6286,0.6717,0.7317,0.816,0.9345,1.086,1.289,1.675,2.362,3.733,5.145,3.13,0.6459,0.368,0.3005,0.2824,0.2873,0.3137],
    "113": [0.7605,0.7576,0.7576,0.7664,0.7702,0.7612,0.7675,0.7702,0.7696,0.7782,0.7734,0.7767,0.7765,0.7808,0.7862,0.7886,0.7844,0.7885,0.7858,0.7879,0.7916,0.7958,0.7942,0.8004,0.8007,0.7964,0.8038,0.8041,0.8071,0.8155,0.8159,0.8142,0.8195,0.8198,0.822,0.8262,0.8243,0.8273,0.8311,0.8325,0.8322,0.8325,0.8349,0.8411,0.8422,0.8481,0.8455,0.8492,0.846,0.8482,0.8491,0.8529,0.8522,0.8544,0.8602,0.8551,0.8588,0.8647,0.8607,0.8675,0.8667,0.8714,0.871,0.8757,0.8697,0.8722,0.879,0.8798,0.898,0.9577,1.017,1.085,1.148,1.215,1.268,1.34,1.396,1.469,1.536,1.602,1.634,1.642,1.641,1.645,1.653,1.652,1.66,1.662,1.672,1.666,1.67,1.672,1.677,1.679,1.539,1.256,0.9948,0.975,0.9739,0.9843,0.9976,1.015,1.024,1.053,1.068,1.101,1.144,1.172,1.116,1.016,1.138,2.078,4.969,5.118,1.981,1.169,0.8453,0.6613,0.55,0.4804],
    "120": [0.6637,0.6741,0.6848,0.703,0.7316,0.7545,0.7764,0.8348,0.8939,0.9607,1.07,1.203,1.397,1.646,1.996,2.446,2.941,3.425,3.81,4.1,4.31,4.444,4.558,4.626,4.659,4.665,4.654,4.643,4.591,4.504,4.359,4.197,3.928,3.559,3.083,2.552,2.044,1.652,1.37,1.148,0.9872,0.8589,0.7622,0.6833,0.6115,0.5546,0.5068,0.4553,0.4067,0.3546,0.3087,0.2719,0.2395,0.2152,0.1985,0.1764,0.165,0.1554,0.1424,0.1335,0.1271,0.1195,0.114,0.1093,0.1063,0.1011,0.09775,0.09645,0.1051,0.1284,0.1557,0.1747,0.1949,0.2135,0.2323,0.2465,0.2701,0.2934,0.3301,0.3825,0.4938,0.7106,0.8797,0.9061,0.8118,0.715,0.6439,0.5971,0.5567,0.5366,0.5117,0.4991,0.4879,0.4723,0.4209,0.3654,0.3123,0.29,0.2722,0.2684,0.2641,0.2635,0.2904,0.3171,0.3437,0.4084,0.4856,0.4954,0.6411,2.732,12.87,9.458,1.821,0.5015,0.1112,0.1081,0.1653,0.4294,0.9447,0.6164],
    "121": [0.9038,0.9438,0.9842,1.026,1.079,1.135,1.198,1.271,1.34,1.422,1.514,1.607,1.712,1.818,1.93,2.047,2.157,2.267,2.373,2.464,2.553,2.629,2.684,2.724,2.754,2.766,2.759,2.742,2.704,2.652,2.584,2.506,2.407,2.303,2.181,2.065,1.934,1.813,1.687,1.564,1.453,1.346,1.251,1.165,1.075,0.9999,0.9308,0.8648,0.8034,0.75,0.7009,0.6577,0.6147,0.5771,0.5424,0.5126,0.4842,0.455,0.4347,0.4154,0.3944,0.374,0.3632,0.3456,0.3346,0.3246,0.3112,0.2993,0.3229,0.3949,0.4606,0.5268,0.5742,0.6318,0.6816,0.7285,0.7788,0.8244,0.8724,0.9294,0.9679,0.9869,1.005,1.01,1.01,0.9981,0.9666,0.9346,0.9121,0.8803,0.8587,0.8401,0.8084,0.7893,0.6898,0.5202,0.3906,0.3682,0.3671,0.3682,0.3717,0.3901,0.4184,0.4579,0.5076,0.6028,0.7391,0.965,1.496,3.263,6.644,7.219,4.333,1.539,0.2879,0.2158,0.2593,0.3578,0.4763,0.5214],
    "122": [0.8419,0.8565,0.8659,0.8798,0.8956,0.9051,0.9216,0.9332,0.9474,0.9593,0.9743,0.9869,0.9984,1.011,1.024,1.036,1.046,1.058,1.065,1.07,1.079,1.085,1.089,1.095,1.095,1.102,1.103,1.102,1.1,1.096,1.096,1.09,1.085,1.076,1.07,1.06,1.051,1.037,1.025,1.012,0.9965,0.9863,0.9728,0.9548,0.9395,0.9252,0.9099,0.8906,0.8747,0.8582,0.844,0.8277,0.8069,0.7945,0.7761,0.761,0.7455,0.7323,0.7166,0.7019,0.6887,0.6736,0.6618,0.6459,0.6368,0.623,0.6154,0.6037,0.6228,0.7017,0.7699,0.8444,0.9104,0.985,1.053,1.115,1.178,1.241,1.298,1.356,1.368,1.365,1.349,1.34,1.329,1.319,1.313,1.303,1.288,1.269,1.265,1.252,1.239,1.221,1.065,0.7742,0.5412,0.524,0.5255,0.5393,0.5582,0.5749,0.6113,0.6653,0.718,0.8001,0.9185,1.046,1.258,1.676,2.393,3.74,5.141,3.126,0.6504,0.3679,0.2988,0.2857,0.2953,0.3096],
    "123": [0.7306,0.7353,0.7329,0.7368,0.7409,0.7402,0.7404,0.7445,0.747,0.7475,0.7483,0.7505,0.7518,0.7522,0.7618,0.7541,0.7609,0.7616,0.7663,0.7664,0.7642,0.7692,0.773,0.7765,0.7773,0.7781,0.78,0.778,0.7881,0.7834,0.7873,0.7886,0.7864,0.7909,0.7973,0.7968,0.7942,0.7985,0.8017,0.7946,0.7995,0.8073,0.8063,0.8086,0.8119,0.8116,0.8145,0.8149,0.8156,0.8162,0.8249,0.8229,0.8221,0.8266,0.8327,0.8275,0.83,0.8327,0.8333,0.8375,0.8386,0.8389,0.8411,0.8428,0.844,0.8452,0.8468,0.8452,0.868,0.9243,0.9883,1.052,1.117,1.177,1.24,1.305,1.373,1.436,1.504,1.57,1.601,1.606,1.608,1.613,1.612,1.618,1.619,1.624,1.636,1.639,1.64,1.642,1.643,1.651,1.505,1.223,0.9691,0.9393,0.9438,0.953,0.9671,0.9764,0.9928,1.012,1.041,1.072,1.096,1.041,0.9975,1.042,1.239,2.09,4.957,5.112,1.974,1.164,0.846,0.6578,0.5502,0.4747],
    "130": [0.8204,0.887,0.9789,1.096,1.261,1.462,1.697,1.906,2.083,2.215,2.318,2.388,2.448,2.49,2.515,2.543,2.564,2.583,2.6,2.601,2.621,2.617,2.622,2.632,2.629,2.625,2.628,2.628,2.623,2.612,2.605,2.587,2.576,2.557,2.539,2.51,2.467,2.433,2.366,2.294,2.185,2.037,1.833,1.586,1.317,1.072,0.8776,0.7262,0.6025,0.5105,0.4281,0.3634,0.3105,0.2724,0.2419,0.2169,0.198,0.1783,0.1645,0.1522,0.1428,0.1308,0.1239,0.1174,0.1138,0.1068,0.1037,0.1007,0.1081,0.1341,0.1586,0.1785,0.1971,0.2145,0.2288,0.2482,0.2648,0.2898,0.3202,0.3705,0.4736,0.656,0.7997,0.7702,0.6979,0.6318,0.593,0.5746,0.5502,0.5252,0.4974,0.4853,0.4763,0.4578,0.4129,0.3528,0.2987,0.2858,0.2747,0.2629,0.2565,0.26,0.2783,0.3032,0.3285,0.3846,0.4636,0.486,0.6395,2.732,12.97,9.422,1.827,0.5005,0.1144,0.1152,0.2036,0.6381,0.9326,0.5646],
    "131": [1.048,1.095,1.157,1.212,1.272,1.338,1.411,1.463,1.528,1.588,1.642,1.691,1.736,1.793,1.826,1.86,1.893,1.923,1.94,1.957,1.975,1.989,1.993,1.997,2.005,1.997,1.999,1.992,1.982,1.97,1.951,1.934,1.908,1.881,1.844,1.806,1.766,1.717,1.664,1.595,1.542,1.477,1.403,1.317,1.246,1.17,1.086,1.016,0.9438,0.8809,0.8153,0.7573,0.7049,0.6549,0.6089,0.5687,0.5341,0.5008,0.472,0.4459,0.4208,0.3975,0.3794,0.3647,0.3469,0.3349,0.3243,0.3143,0.3338,0.4018,0.4714,0.532,0.5853,0.6355,0.6819,0.7333,0.7728,0.8174,0.8666,0.9129,0.9459,0.9597,0.9714,0.9733,0.9625,0.9482,0.9235,0.8965,0.8737,0.8539,0.8324,0.8115,0.791,0.7805,0.6722,0.5097,0.3785,0.3619,0.3607,0.3539,0.3623,0.3793,0.4065,0.4439,0.4956,0.5743,0.7154,0.956,1.493,3.247,6.643,7.234,4.347,1.54,0.2923,0.2337,0.2852,0.4069,0.5194,0.528],
    "132": [0.8098,0.8203,0.8327,0.8449,0.8583,0.8699,0.8801,0.8864,0.8967,0.9082,0.9184,0.9299,0.9369,0.9478,0.9542,0.9622,0.9678,0.9739,0.9785,0.9874,0.9903,0.9977,0.9956,0.998,1.001,1.003,1.002,1.001,0.9989,0.9958,0.9956,0.9905,0.9879,0.9794,0.9742,0.9667,0.9595,0.95,0.9428,0.9331,0.9229,0.9137,0.9021,0.8875,0.8775,0.8645,0.8502,0.8353,0.8242,0.8119,0.7966,0.7812,0.7713,0.7525,0.7429,0.7298,0.7149,0.7024,0.69,0.6746,0.6665,0.6495,0.6388,0.6278,0.6195,0.6049,0.5944,0.5879,0.6054,0.6826,0.7583,0.8348,0.9023,0.971,1.033,1.104,1.167,1.227,1.285,1.342,1.36,1.345,1.329,1.321,1.31,1.295,1.286,1.275,1.265,1.252,1.243,1.232,1.22,1.21,1.055,0.7699,0.5314,0.5062,0.5108,0.5233,0.5413,0.5638,0.5961,0.6382,0.6818,0.7565,0.8728,1.003,1.24,1.671,2.395,3.755,5.151,3.139,0.6518,0.3789,0.3113,0.2945,0.3039,0.3255],
    "133": [0.6928,0.696,0.6982,0.698,0.7013,0.7024,0.7079,0.7025,0.7088,0.7099,0.7099,0.7104,0.7136,0.7152,0.7152,0.7171,0.7212,0.7205,0.7264,0.7263,0.7282,0.7289,0.7286,0.7306,0.7356,0.7337,0.7382,0.7374,0.7411,0.7445,0.7442,0.7458,0.748,0.7495,0.7493,0.7517,0.7527,0.7569,0.7574,0.7564,0.7598,0.762,0.7635,0.764,0.7678,0.7668,0.7713,0.7706,0.7713,0.7721,0.7757,0.7752,0.7778,0.7785,0.7797,0.7809,0.7834,0.7833,0.7878,0.7887,0.7885,0.7901,0.7928,0.7941,0.7947,0.8004,0.8,0.7992,0.8232,0.8788,0.9413,1,1.066,1.13,1.194,1.256,1.323,1.392,1.457,1.522,1.553,1.554,1.556,1.561,1.566,1.57,1.57,1.577,1.576,1.579,1.584,1.589,1.594,1.596,1.456,1.174,0.9146,0.8884,0.8927,0.9013,0.9139,0.9269,0.9476,0.9565,0.9401,0.9329,0.9267,0.9166,0.9247,1.028,1.284,2.176,5.028,5.122,1.962,1.153,0.8341,0.6634,0.5508,0.4762]
  };

  /* ---- the figure ----------------------------------------------------------------------------------------- */
  var B = window.Book;
  var svg = document.getElementById("flat-svg");
  if (!B || !svg) return;
  var gLamp = document.getElementById("flat-lamp"), gStrip = document.getElementById("flat-strip");
  var gPlot = document.getElementById("flat-plot"), gPath = document.getElementById("flat-path");
  var readout = document.getElementById("flat-readout");
  var wIn = document.getElementById("flat-lamp-w"), rIn = document.getElementById("flat-rough");
  var modeBtns = Array.prototype.slice.call(document.querySelectorAll("#flat-fig [data-mode]"));
  var sunBtns = Array.prototype.slice.call(document.querySelectorAll("#flat-fig [data-sun]"));
  var WIDTHS = [0.15, 0.5, 1.2, 2.4], ROUGHS = [0.03, 0.1, 0.3, 1];
  var G = FLAT.geom, NP = FLAT.NPIX, MAX = 4096;
  var mode = "mis", disc = false, sc = null, sum, lsum, spp = 0, rng = B.rng(1), raf = 0, visible = true;

  function sx(x) { return 20 + 38 * x; }
  function sy(y) { return 268 - 38 * y; }
  // the floor position each pixel boundary sees, for the strip under the floor
  var edges = [];
  for (var k = 0; k <= NP; k++) {
    var u = -G.U + k * (2 * G.U / NP), dx = G.vx + u * G.tx, dy = G.vy + u * G.ty;
    edges.push(G.camX + (-G.camY / dy) * dx);
  }
  var centres = [];
  for (k = 0; k < NP; k++) centres.push(0.5 * (edges[k] + edges[k + 1]));
  var PX0 = 446, PX1 = 738, PY0 = 56, PY1 = 250;
  function px(x) { return PX0 + (x - edges[0]) / (edges[NP] - edges[0]) * (PX1 - PX0); }

  // Faint sunlight, traced once from the opening through the ball to the first rough surface, so that the room shows
  // where the caustic comes from. A fixed sequence stands in for the random numbers: the start, then "refract".
  (function shafts() {
    var g = document.getElementById("flat-sun"), base = new FLAT.Scene(0.5, 1, false), junk = new Float64Array(NP);
    if (!g) return;
    for (var k = 0; k < 30; k++) {
      var first = true, rec = [];
      base.lightPath(function () { if (first) { first = false; return (k + 0.5) / 30; } return 0.999; }, junk, false, rec);
      rec.forEach(function (s) {
        if (s[4] !== "light") return;
        B.svg("path", { d: "M" + sx(s[0]).toFixed(1) + " " + sy(s[1]).toFixed(1) + "L" + sx(s[2]).toFixed(1) + " " +
          sy(s[3]).toFixed(1), "class": "s-y nf", "stroke-width": "1", opacity: "0.3" }, g);
      });
    }
  })();

  function key() { return (disc ? "1" : "0") + wIn.value + rIn.value; }
  function restart() {
    cancelAnimationFrame(raf);
    sc = new FLAT.Scene(WIDTHS[+wIn.value], ROUGHS[+rIn.value], disc);
    sum = new Float64Array(NP); lsum = new Float64Array(NP); spp = 0; rng = B.rng(1);
    B.clear(gLamp);
    var w = WIDTHS[+wIn.value];
    B.svg("path", { d: "M" + sx(G.lampC - w / 2) + " 40H" + sx(G.lampC + w / 2), "class": "s-y", "stroke-width": "6",
      "stroke-linecap": "butt" }, gLamp);
    B.svg("text", { x: String(sx(G.lampC)), y: "33", "class": "t-y", "font-size": "13", "text-anchor": "middle" }, gLamp)
      .textContent = "lamp";
    B.clear(gPath);
    tick();
  }
  function image() {
    var out = new Float64Array(NP);
    for (var j = 0; j < NP; j++) out[j] = sum[j] / spp + (mode === "lt" ? lsum[j] / (spp * NP) : 0);
    return out;
  }
  function tick() {
    var t0 = performance.now(), target = Math.max(1, Math.round(spp * 0.03)), done = 0;
    while (done < target && spp < MAX && performance.now() - t0 < 10) {
      for (var j = 0; j < NP; j++) sum[j] += sc.cameraPath(j, rng, mode);
      if (mode === "lt") for (j = 0; j < NP; j++) sc.lightPath(rng, lsum, false);
      spp++; done++;
    }
    redraw();
    if (spp < MAX && visible) raf = requestAnimationFrame(tick);
  }

  var TEXT = {
    bsdf: ["BSDF sampling alone never meets a point sun: the sunlight is missing, not noisy, and the error stops falling.",
      "BSDF sampling alone finds the sun's disc, and a small lamp, only by luck: fireflies."],
    nee: ["Light samples at every rough vertex find the lamp and the sun. The caustic is missing: its shadow rays stop at the glass.",
      "Light samples find the lamp and the sun; the caustic arrives only through BSDF rays that cross the glass, as fireflies."],
    mis: ["MIS weighs both techniques at every vertex (try a wide lamp over a glossy floor). The caustic is still missing.",
      "MIS weighs both techniques at every vertex. The caustic arrives only as fireflies, through the glass."],
    both: ["Both techniques at full weight count the lamp twice: the image converges, to the wrong answer.",
      "Both techniques at full weight count the lamp and the sun's disc twice: the image converges, to the wrong answer."],
    lt: ["Light traced from the sun builds L S+ D E, and the camera side drops those paths: the caustic appears. The error " +
      "levels off at two or three hundredths: the caustic's own light bounced on (L S+ D (D|S)+ E), which neither " +
      "estimator builds for a point sun (table 8.2).",
      "Light traced from the sun builds L S+ D E, and the camera side drops those paths: the caustic appears without " +
      "fireflies. Its own bounce light still comes through BSDF rays that cross the glass, so the error keeps falling."]
  };

  function redraw() {
    var ref = FLAT_REF[key()], img = image(), j;
    var maxR = 0, mean = 0, err = 0;
    for (j = 0; j < NP; j++) { maxR = Math.max(maxR, ref[j]); mean += ref[j]; err += (img[j] - ref[j]) * (img[j] - ref[j]); }
    mean /= NP; err = Math.sqrt(err / NP) / mean;
    // the strip: the image under the floor it shows
    B.clear(gStrip);
    for (j = 0; j < NP; j++) {
      var v = 1 - Math.exp(-img[j] / (0.55 * maxR)), grey = Math.round(255 * Math.pow(Math.max(0, v), 1 / 2.2));
      B.svg("rect", { x: sx(edges[j]).toFixed(2), y: "272", width: Math.max(0.6, sx(edges[j + 1]) - sx(edges[j]) + 0.25).toFixed(2),
        height: "18", fill: "rgb(" + grey + "," + grey + "," + grey + ")" }, gStrip);
    }
    // the plot: the estimate against the reference
    B.clear(gPlot);
    var top = 1.12 * maxR, yv = function (v) { return PY1 - (PY1 - PY0) * Math.min(v, top * 1.2) / top; };
    B.svg("path", { d: "M" + PX0 + " " + PY1 + "H" + PX1, "class": "ax", "stroke-width": "1" }, gPlot);
    var pr = [], pe = [];
    for (j = 0; j < NP; j++) { pr.push([px(centres[j]), yv(ref[j])]); pe.push([px(centres[j]), yv(img[j])]); }
    B.svg("path", { d: B.path(pr), "class": "s-w nf", "stroke-width": "1.4", opacity: "0.75" }, gPlot);
    B.svg("path", { d: B.path(pe), "class": "s-b nf", "stroke-width": "1.8" }, gPlot);
    var lab = B.svg("text", { x: String(PX0), y: String(PY1 + 16), "class": "t-m", "font-size": "12" }, gPlot);
    lab.textContent = "floor x = " + edges[0].toFixed(1);
    lab = B.svg("text", { x: String(PX1), y: String(PY1 + 16), "class": "t-m", "font-size": "12", "text-anchor": "end" }, gPlot);
    lab.textContent = edges[NP].toFixed(1);
    readout.innerHTML = "<b>" + spp + "</b> sample" + (spp === 1 ? "" : "s") + " a pixel" +
      (mode === "lt" ? " and as many light paths" : "") +
      "; relative error against the reference <b>" + err.toFixed(3) + "</b>. " + TEXT[mode][disc ? 1 : 0];
  }

  // One path drawn into the room: line width the throughput, a shadow ray's opacity its MIS weight.
  function showPath() {
    var r = B.rng(Math.floor(Math.random() * 1e9)), rec = [];
    var j = Math.floor(r() * NP);
    sc.cameraPath(j, r, mode, rec);
    if (mode === "lt") {
      for (var tries = 0; tries < 400; tries++) {
        var lr = [], junk = new Float64Array(NP);
        sc.lightPath(r, junk, false, lr);
        if (lr.some(function (s) { return s[4] === "conn"; })) { rec = rec.concat(lr); break; }
      }
    }
    B.clear(gPath);
    rec.forEach(function (s) {
      var kind = s[4], w = s[5], beta = Math.min(1, s[6]);
      var a = { d: "M" + sx(s[0]).toFixed(1) + " " + sy(s[1]).toFixed(1) + "L" + sx(s[2]).toFixed(1) + " " + sy(s[3]).toFixed(1),
        "class": "nf", "stroke-width": "1.6" };
      if (kind === "cam") { a["class"] = "s-g nf"; a["stroke-width"] = "2.6"; }
      else if (kind === "bsdf") { a["class"] = "s-b nf"; a["stroke-width"] = (1 + 1.8 * beta).toFixed(2); }
      else if (kind === "shadowLamp" || kind === "shadowSun") {
        a["class"] = "s-y nf"; a["stroke-dasharray"] = "4 3"; a.opacity = Math.max(0.12, w).toFixed(2);
      } else if (kind === "blocked") { a["class"] = "s-r nf"; a["stroke-dasharray"] = "2 3"; a.opacity = "0.7"; }
      else if (kind === "light") { a["class"] = "s-y nf"; a["stroke-width"] = "2"; }
      else if (kind === "conn") { a["class"] = "s-g nf"; a["stroke-dasharray"] = "5 4"; }
      B.svg("path", a, gPath);
      if (kind !== "shadowLamp" && kind !== "shadowSun" && kind !== "blocked")
        B.svg("circle", { cx: sx(s[2]).toFixed(1), cy: sy(s[3]).toFixed(1), r: "2.6", "class": "f-w" }, gPath);
    });
  }

  function setMode(m) {
    mode = m;
    modeBtns.forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-mode") === m ? "true" : "false"); });
    restart();
  }
  function setSun(d) {
    disc = d;
    sunBtns.forEach(function (b) { b.setAttribute("aria-pressed", (b.getAttribute("data-sun") === "disc") === d ? "true" : "false"); });
    restart();
  }
  modeBtns.forEach(function (b) { b.addEventListener("click", function () { setMode(b.getAttribute("data-mode")); }); });
  sunBtns.forEach(function (b) { b.addEventListener("click", function () { setSun(b.getAttribute("data-sun") === "disc"); }); });
  document.getElementById("flat-show").addEventListener("click", showPath);
  document.getElementById("flat-again").addEventListener("click", restart);
  B.range(wIn, document.getElementById("flat-lamp-w-o"), function (v) { return WIDTHS[v].toFixed(2); }, function () { if (sc) restart(); });
  B.range(rIn, document.getElementById("flat-rough-o"), function (v) { return v === 3 ? "matte" : ROUGHS[v].toFixed(2); },
    function () { if (sc) restart(); });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var was = visible;
        visible = e.isIntersecting;
        if (visible && !was && sc && spp < MAX) { cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); }
      });
    }).observe(svg);
  }
  restart();
})();

/* Figure 8.4, lower half: sixteen stratified numbers through the pyramid's descent (hierarchical sample warping)
   and through an alias table built over the same sixteen texels. The descent keeps consecutive strata together;
   the alias table scatters them. */
(function () {
  "use strict";
  var B = window.Book;
  var g = document.getElementById("strata-dyn");
  var btn = document.getElementById("strata-draw");
  var readout = document.getElementById("strata-readout");
  if (!B || !g || !btn) return;
  // the sixteen texel powers of the figure's pyramid, row by row
  var P = [1, 0, 2, 9, 0, 1, 6, 12, 3, 2, 0, 1, 8, 4, 1, 0];
  var TOTAL = 50, N = 16, CELL = 40;
  var GX = [70, 430], GY = 372;

  // The descent visits the 2 x 2 quadrants, then their 2 x 2 texels, in the order top-left, top-right,
  // bottom-left, bottom-right; the uniform number is rescaled into the chosen child's interval at each level.
  function quadSum(r0, c0, n) {
    var s = 0;
    for (var r = r0; r < r0 + n; r++) for (var c = c0; c < c0 + n; c++) s += P[r * 4 + c];
    return s;
  }
  function descend(u) {
    var r0 = 0, c0 = 0, n = 4;
    while (n > 1) {
      var h = n / 2, kids = [[r0, c0], [r0, c0 + h], [r0 + h, c0], [r0 + h, c0 + h]];
      var sums = kids.map(function (k) { return quadSum(k[0], k[1], h); });
      var tot = sums[0] + sums[1] + sums[2] + sums[3], acc = 0, k = 0;
      for (k = 0; k < 4; k++) {
        var p = sums[k] / tot;
        if (u < acc + p || k === 3) { u = p > 0 ? (u - acc) / p : 0; break; }
        acc += p;
      }
      r0 = kids[k][0]; c0 = kids[k][1]; n = h;
    }
    return r0 * 4 + c0;
  }

  // Vose's alias table over the sixteen texels
  var q = new Float64Array(N), alias = new Int32Array(N);
  (function build() {
    var scaled = P.map(function (p) { return p * N / TOTAL; }), small = [], large = [];
    scaled.forEach(function (v, i) { (v < 1 ? small : large).push(i); });
    while (small.length && large.length) {
      var s = small.pop(), l = large.pop();
      q[s] = scaled[s]; alias[s] = l;
      scaled[l] -= 1 - scaled[s];
      (scaled[l] < 1 ? small : large).push(l);
    }
    large.concat(small).forEach(function (i) { q[i] = 1; alias[i] = i; });
  })();
  function aliasDraw(u) {
    var col = Math.min(N - 1, Math.floor(u * N)), v = u * N - col;
    return v < q[col] ? col : alias[col];
  }

  // What stratification buys: the variance of an estimate made with the sixteen numbers, of a quantity that varies
  // smoothly over the texels (the light they send to a point just beside the grid's top-left corner, falling off as
  // the inverse square of the distance), through each structure and with independent numbers.
  function smooth(t) {
    var r = Math.floor(t / 4) + 1.5, c = t % 4 + 1;
    return 1 / (r * r + c * c);
  }
  var rngAvg = B.rng(4242), RUNS = 4000, est = [[], [], []];
  for (var run = 0; run < RUNS; run++) {
    var s0 = 0, s1 = 0, s2 = 0;
    for (var k = 0; k < N; k++) {
      var u = (k + rngAvg()) / N;
      s0 += smooth(descend(u)); s1 += smooth(aliasDraw(u)); s2 += smooth(descend(rngAvg()));
    }
    est[0].push(s0 / N); est[1].push(s1 / N); est[2].push(s2 / N);
  }
  var vars = est.map(function (e) {
    var m = 0, v = 0;
    e.forEach(function (x) { m += x; });
    m /= e.length;
    e.forEach(function (x) { v += (x - m) * (x - m); });
    return v / e.length;
  });
  // how far the line between consecutive strata travels, in texel widths
  function travel(texels) {
    var d = 0;
    for (var k = 1; k < texels.length; k++) {
      var a = texels[k - 1], b = texels[k];
      d += Math.hypot(Math.floor(a / 4) - Math.floor(b / 4), a % 4 - b % 4);
    }
    return d;
  }

  var rng = B.rng(7);
  function draw() {
    B.clear(g);
    var us = [];
    for (var k = 0; k < N; k++) us.push((k + rng()) / N);
    var res = [us.map(descend), us.map(aliasDraw)];
    res.forEach(function (texels, side) {
      var x0 = GX[side], slot = new Array(N).fill(0);
      for (var t = 0; t < N; t++) {
        var r = Math.floor(t / 4), c = t % 4;
        B.svg("rect", { x: String(x0 + c * (CELL + 2)), y: String(GY + r * (CELL + 2)), width: String(CELL),
          height: String(CELL), rx: "2", "class": "f-y", "fill-opacity": (0.08 + 0.8 * P[t] / 12).toFixed(2) }, g);
      }
      // a dot per sample, placed in its texel's next free slot; the line joins consecutive strata
      var pts = texels.map(function (t) {
        var r = Math.floor(t / 4), c = t % 4, sIdx = slot[t]++;
        var sx = 8 + (sIdx % 3) * 12, sy = 9 + Math.floor(sIdx / 3) * 12;
        return [x0 + c * (CELL + 2) + sx, GY + r * (CELL + 2) + sy];
      });
      B.svg("path", { d: B.path(pts), "class": "s-v nf", "stroke-width": "1.4", opacity: "0.85" }, g);
      pts.forEach(function (p, k) {
        B.svg("circle", { cx: p[0].toFixed(1), cy: p[1].toFixed(1), r: "3.6", "class": "f-v",
          "fill-opacity": (0.35 + 0.65 * k / (N - 1)).toFixed(2) }, g);
      });
    });
    readout.innerHTML = "The line travels <b>" + travel(res[0]).toFixed(0) + "</b> texel widths through the descent and <b>" +
      travel(res[1]).toFixed(0) + "</b> through the alias table. Estimating, with sixteen numbers, the light these texels " +
      "send to a point beside the grid's corner: the variance through the alias table is <b>" + (vars[1] / vars[0]).toFixed(1) +
      "</b> times the descent's, and with independent numbers <b>" + (vars[2] / vars[0]).toFixed(1) + "</b> times (" + RUNS +
      " draws).";
  }
  btn.addEventListener("click", draw);
  draw();
})();
