/* Chapter 2's figures, all computed in the page from seeded generators: the convergence of Monte Carlo estimators
   (figure 2.6), Malley's method on strata (2.7), importance sampling in one dimension (2.8), random walks in a
   flatland room (2.9), point sets and elementary intervals (2.10), and primary sample space (2.11). */
(function () {
  "use strict";
  var B = window.Book;
  if (!B) return;
  var PI = Math.PI, TAU = 2 * Math.PI, TWO32 = 4294967296;

  // ---- base-2 digits, Sobol's first two dimensions, Owen scrambling ----------------------------------------------

  function rev(x) {
    x = ((x >>> 1) & 0x55555555) | ((x & 0x55555555) << 1);
    x = ((x >>> 2) & 0x33333333) | ((x & 0x33333333) << 2);
    x = ((x >>> 4) & 0x0f0f0f0f) | ((x & 0x0f0f0f0f) << 4);
    x = ((x >>> 8) & 0x00ff00ff) | ((x & 0x00ff00ff) << 8);
    return ((x >>> 16) | (x << 16)) >>> 0;
  }

  // Sobol's second dimension: direction numbers v_j = v_{j-1} xor (v_{j-1} >> 1), from v_0 = 1/2. The first is the
  // radical inverse in base 2.
  var V2 = new Uint32Array(32);
  V2[0] = 0x80000000;
  for (var j = 1; j < 32; j++) V2[j] = (V2[j - 1] ^ (V2[j - 1] >>> 1)) >>> 0;

  function sobol2(i) {
    i = i >>> 0;
    var a = rev(i), b = 0, k = 0;
    while (i) {
      if (i & 1) b ^= V2[k];
      i >>>= 1;
      k++;
    }
    return [a >>> 0, b >>> 0];
  }

  // The Laine-Karras permutation as Burley (2020) gives it in his listing 1: multiplying by an even constant lets
  // each bit affect only the bits above it, so each output bit depends only on the input bits below it.
  function lk(x, s) {
    x = (x + s) >>> 0;
    x = (x ^ Math.imul(x, 0x6c50b47c)) >>> 0;
    x = (x ^ Math.imul(x, 0xb82f1e52)) >>> 0;
    x = (x ^ Math.imul(x, 0xc7afe638)) >>> 0;
    x = (x ^ Math.imul(x, 0x8d22f6e6)) >>> 0;
    return x;
  }
  // Applied to the bit-reversed value and reversed back, each digit is permuted by the digits more significant
  // than it: a nested (Owen) scramble (Burley's listing 2). On a sample's index it shuffles the sequence's order.
  function owen(x, s) { return rev(lk(rev(x >>> 0), s)); }

  function seed32(r) { return Math.floor(r() * TWO32) >>> 0; }
  function owenPoint(i, s0, s1) {
    var q = sobol2(i);
    return [owen(q[0], s0) / TWO32, owen(q[1], s1) / TWO32];
  }
  // One padded group of two dimensions: the index shuffled, each coordinate scrambled, each with its own seed.
  function padded(i, sd) {
    var q = sobol2(owen(i, sd[0]));
    return [owen(q[0], sd[1]) / TWO32, owen(q[1], sd[2]) / TWO32];
  }

  function sq(x) { return x * x; }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function minus(s) { return String(s).replace(/-/g, "−"); }
  function text(parent, x, y, s, attrs) {
    var a = { x: x, y: y };
    if (attrs) Object.keys(attrs).forEach(function (k) { a[k] = attrs[k]; });
    var t = B.svg("text", a, parent);
    t.textContent = s;
    return t;
  }
  // A text with one subscript: base, then a smaller lowered part.
  function textSub(parent, x, y, base, sub, attrs) {
    var t = text(parent, x, y, "", attrs);
    var b = B.svg("tspan", { "class": "m" }, t);
    b.textContent = base;
    var s = B.svg("tspan", { "font-size": 12, dy: 4 }, t);
    s.textContent = sub;
    return t;
  }
  // A group of buttons of which one is pressed; returns the pressed one's value.
  function toggles(root, attr, onPick) {
    var btns = Array.prototype.slice.call(root.querySelectorAll("button[" + attr + "]"));
    btns.forEach(function (b) {
      b.addEventListener("click", function () {
        btns.forEach(function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
        onPick(b.getAttribute(attr));
      });
    });
    var on = btns.filter(function (b) { return b.getAttribute("aria-pressed") === "true"; })[0];
    return on ? on.getAttribute(attr) : null;
  }
  function controlsOf(svg) {
    var fig = svg.closest("figure");
    return fig ? fig.querySelector(".controls") : null;
  }
  function fmtPct(x) {
    var p = 100 * x;
    return (p >= 10 ? p.toFixed(0) : p >= 1 ? p.toFixed(1) : p.toPrecision(2)) + "%";
  }
  function sci(x) {
    if (!isFinite(x)) return "∞";
    if (x < 100) return x.toPrecision(2);
    if (x < 1e4) return Math.round(x).toLocaleString("en-GB");
    var e = Math.floor(Math.log10(x));
    var m = x / Math.pow(10, e);
    return (m >= 9.5 ? "10" : m.toFixed(0) + " × 10") + "<sup>" + (m >= 9.5 ? e + 1 : e) + "</sup>";
  }

  // ---- figure 2.6: convergence ---------------------------------------------------------------------------------

  var conv = document.getElementById("conv-svg");
  if (conv) (function () {
    var beta = 40 * PI / 180, sb = Math.sin(beta), cb = Math.cos(beta), sunA = 12 * PI / 180, cosSun = Math.cos(sunA);
    var SKY = {
      // a sky of radiance 1 with a bright lobe 40 degrees from the zenith; its irradiance by Gauss-Legendre
      // quadrature (400 and 800 nodes in each angle agree to 12 digits)
      smooth: {
        f: function (x, y, z) { var c = x * sb + z * cb; return c > 0 ? 1 + 6 * Math.pow(c, 10) : 1; },
        ref: 5.54843132366
      },
      // a sky of radiance 1 with a sun of radiance 6 and half-angle 12 degrees, its rim a hard edge; by Nusselt's
      // picture (chapter 1) a cap of half-angle a, centred beta from the zenith, adds pi sin^2(a) cos(beta)
      sun: {
        f: function (x, y, z) { return x * sb + z * cb > cosSun ? 6 : 1; },
        ref: PI * (1 + 5 * Math.sin(sunA) * Math.sin(sunA) * cb)
      }
    };
    function est(f, dens, u1, u2) {
      var r, ph, z;
      if (dens === "uniform") { // z uniform (Archimedes), density 1 / 2 pi
        z = u1; r = Math.sqrt(Math.max(0, 1 - z * z)); ph = TAU * u2;
        return f(r * Math.cos(ph), r * Math.sin(ph), z) * z * TAU;
      }
      r = Math.sqrt(u1); ph = TAU * u2; z = Math.sqrt(Math.max(0, 1 - u1)); // Malley: density cos / pi
      return f(r * Math.cos(ph), r * Math.sin(ph), z) * PI;
    }

    var K = 13, R = 64, NMAX = 1 << (K - 1);
    var X0 = 92, X1 = 588, Y0 = 26, Y1 = 318, VTOP = 0.5, VBOT = -5;
    var px = function (k) { return X0 + (X1 - X0) * k / (K - 1); };
    var py = function (v) { return Y0 + (Y1 - Y0) * (VTOP - v) / (VTOP - VBOT); };
    var L2 = Math.log10(2);
    var axes = conv.querySelector(".axes"), plot = conv.querySelector(".plot");
    var readout = document.getElementById("conv-readout");
    var st = { dens: "uniform", sky: "smooth", draw: 0 };

    [0, -1, -2, -3, -4, -5].forEach(function (v) {
      B.svg("path", { d: "M" + X0 + " " + py(v) + "H" + X1, "class": "grid", "stroke-width": 1 }, axes);
      var t = text(axes, X0 - 12, py(v) + 6, v === 0 ? "1" : "10", { "text-anchor": "end", "font-size": 17, "class": "t-m" });
      if (v !== 0) B.svg("tspan", { dy: -8, "font-size": 12 }, t).textContent = "−" + (-v);
    });
    for (var k = 0; k < K; k += 2) {
      B.svg("path", { d: "M" + px(k) + " " + Y1 + "v7", "class": "ax", "stroke-width": 1.2 }, axes);
      text(axes, px(k), Y1 + 27, String(1 << k), { "text-anchor": "middle", "font-size": 17, "class": "t-m" });
    }
    B.svg("path", { d: "M" + X0 + " " + Y0 + "V" + Y1 + "H" + X1, "class": "ax", "stroke-width": 1.4 }, axes);
    text(axes, (X0 + X1) / 2, Y1 + 56, "samples, N", { "text-anchor": "middle", "font-size": 16, "class": "lab" });
    text(axes, 22, (Y0 + Y1) / 2, "relative RMS error", { "text-anchor": "middle", "font-size": 16, "class": "lab",
      transform: "rotate(-90 22 " + (Y0 + Y1) / 2 + ")" });
    // a fan of reference slopes in the empty lower-left corner
    var fk = 0.5, fv = -3.05, span = 3.2;
    text(axes, px(fk), py(fv) - 12, "slopes", { "font-size": 14, "class": "lab" });
    [[-0.5, "−1/2"], [-0.75, "−3/4"], [-1.5, "−3/2"]].forEach(function (s) {
      var v1 = fv + s[0] * span * L2;
      B.svg("path", { d: "M" + px(fk) + " " + py(fv) + "L" + px(fk + span) + " " + py(v1), "class": "ax",
        "stroke-width": 1.3, "stroke-dasharray": "5 5" }, axes);
      text(axes, px(fk + span) + 6, py(v1) + 5, s[1], { "font-size": 14, "class": "t-m" });
    });

    function slope(rel, k0, k1) {
      var sx = 0, sy = 0, sxx = 0, sxy = 0, m = 0;
      for (var k = k0; k <= k1; k++) {
        var x = k * L2, y = Math.log10(rel[k]);
        sx += x; sy += y; sxx += x * x; sxy += x * y; m++;
      }
      return (m * sxy - sx * sy) / (m * sxx - sx * sx);
    }

    function run() {
      var sky = SKY[st.sky], f = sky.f, ref = sky.ref, dens = st.dens;
      var e = { random: new Float64Array(K), jitter: new Float64Array(K), sobol: new Float64Array(K), owen: new Float64Array(K) };
      var master = B.rng(0x2545f491 + 7919 * st.draw);
      var n, q, kk, i;
      for (var r = 0; r < R; r++) {
        var g = B.rng(seed32(master)), s0 = seed32(master), s1 = seed32(master);
        var sr = 0, so = 0, k = 0, next = 1;
        for (n = 1; n <= NMAX; n++) {
          sr += est(f, dens, g(), g());
          q = sobol2(n - 1);
          so += est(f, dens, owen(q[0], s0) / TWO32, owen(q[1], s1) / TWO32);
          if (n === next) { e.random[k] += sq(sr / n - ref); e.owen[k] += sq(so / n - ref); k++; next *= 2; }
        }
        for (kk = 0; kk < K; kk++) { // jittered: a fresh 2^ceil(k/2) x 2^floor(k/2) grid at each N
          var nn = 1 << kk, cols = 1 << Math.ceil(kk / 2), rows = nn / cols, sj = 0;
          for (i = 0; i < nn; i++) sj += est(f, dens, ((i % cols) + g()) / cols, (Math.floor(i / cols) + g()) / rows);
          e.jitter[kk] += sq(sj / nn - ref);
        }
      }
      // unscrambled Sobol points are one fixed set: its error is the same in every run
      var ss = 0, kq = 0, nx = 1;
      for (n = 1; n <= NMAX; n++) {
        q = sobol2(n - 1);
        ss += est(f, dens, q[0] / TWO32, q[1] / TWO32);
        if (n === nx) { e.sobol[kq] = R * sq(ss / n - ref); kq++; nx *= 2; }
      }

      B.clear(plot);
      var series = [
        { key: "random", line: "s-m", dot: "f-m", txt: "t-m", name: "independent", w: 2.4 },
        { key: "jitter", line: "s-v", dot: "f-v", txt: "t-v", name: "jittered", w: 2.4 },
        { key: "sobol", line: "s-w", dot: "f-w", txt: "", name: "Sobol, unscrambled", w: 1.5, dash: "4 4", op: 0.75 },
        { key: "owen", line: "s-w", dot: "f-w", txt: "", name: "Owen–Sobol", w: 2.6 }
      ];
      var rel = {}, ends = [];
      series.forEach(function (s) {
        var pts = [], rr = [];
        for (var k = 0; k < K; k++) {
          var x = Math.sqrt(e[s.key][k] / R) / ref;
          rr.push(Math.max(x, 1e-12));
          pts.push([px(k), py(clamp(Math.log10(Math.max(x, 1e-12)), VBOT, VTOP))]);
        }
        rel[s.key] = rr;
        var a = { d: B.path(pts), "class": s.line + " nf", "stroke-width": s.w };
        if (s.dash) a["stroke-dasharray"] = s.dash;
        if (s.op) a.opacity = s.op;
        B.svg("path", a, plot);
        pts.forEach(function (p) { B.svg("circle", { cx: p[0], cy: p[1], r: s.dash ? 2.6 : 3.4, "class": s.dot, opacity: s.op || 1 }, plot); });
        ends.push({ s: s, y: pts[K - 1][1] });
      });
      ends.sort(function (a, b) { return a.y - b.y; });
      for (var i2 = 1; i2 < ends.length; i2++) if (ends[i2].y - ends[i2 - 1].y < 19) ends[i2].y = ends[i2 - 1].y + 19;
      ends.forEach(function (en) {
        var t = text(plot, X1 + 14, en.y + 5, en.s.name, { "font-size": 15 });
        if (en.s.txt) t.setAttribute("class", en.s.txt);
        if (en.s.op) t.setAttribute("opacity", en.s.op);
      });
      if (readout) {
        var sl = function (key) { return "<b>" + minus(slope(rel[key], 4, K - 1).toFixed(2)) + "</b>"; };
        var at = function (key) { return fmtPct(rel[key][K - 1]); };
        readout.innerHTML = "Fitted slopes from N = 16 to 4096: independent " + sl("random") + ", jittered " + sl("jitter") +
          ", Owen–Sobol " + sl("owen") + ". At N = 4096: " + at("random") + ", " + at("jitter") + " and " + at("owen") +
          "; unscrambled Sobol, the same in every run, " + at("sobol") + ".";
      }
    }
    var ctl = controlsOf(conv);
    if (ctl) {
      st.dens = toggles(ctl, "data-dens", function (v) { st.dens = v; run(); }) || st.dens;
      st.sky = toggles(ctl, "data-sky", function (v) { st.sky = v; run(); }) || st.sky;
    }
    var again = document.getElementById("conv-again");
    if (again) again.addEventListener("click", function () { st.draw++; run(); });
    run();
  })();

  // ---- figure 2.7: Malley's method on strata -------------------------------------------------------------------

  var mal = document.getElementById("malley-svg");
  if (mal) (function () {
    var gDisk = mal.querySelector(".disk"), gDome = mal.querySelector(".dome");
    var DC = [190, 222], DR = 150;
    var HC = [618, 300], HR = 170, EL = 30 * PI / 180, se = Math.sin(EL), ce = Math.cos(EL);
    var mapName = "polar", turn = 30 * PI / 180, NC = 4;
    var MAPS = {
      polar: function (u1, u2) {
        var r = Math.sqrt(u1), ph = TAU * u2;
        return [r * Math.cos(ph), r * Math.sin(ph)];
      },
      // Shirley and Chiu (1997): concentric squares to concentric circles
      concentric: function (u1, u2) {
        var a = 2 * u1 - 1, b = 2 * u2 - 1, r, ph;
        if (a === 0 && b === 0) return [0, 0];
        if (Math.abs(a) > Math.abs(b)) { r = a; ph = (PI / 4) * (b / a); }
        else { r = b; ph = PI / 2 - (PI / 4) * (a / b); }
        return [r * Math.cos(ph), r * Math.sin(ph)];
      }
    };
    // The smallest and largest cell's solid angle on the hemisphere (each cell's projected solid angle is pi/16):
    // in closed form for the polar map, (pi/2)(cos theta0 - cos theta1) for a quarter ring; for the concentric map
    // by the integral of pi / cos(theta) over the cell, a midpoint rule at two resolutions extrapolated, offline.
    var SPAN = { polar: [0.21, 0.79], concentric: [0.21, 0.54] };
    var rng = B.rng(0x51ed270b), s0 = seed32(rng), s1 = seed32(rng), pts = [];
    for (var i = 0; i < NC * NC; i++) pts.push(owenPoint(i, s0, s1)); // a (0,4,2)-net: one point in each cell
    var outT = document.getElementById("malley-turn-out"), inT = document.getElementById("malley-turn");
    var readout = document.getElementById("malley-readout");

    function rot(p) {
      var c = Math.cos(turn), s = Math.sin(turn);
      return [p[0] * c - p[1] * s, p[0] * s + p[1] * c];
    }
    function toDisk(p) { var q = rot(p); return [DC[0] + DR * q[0], DC[1] - DR * q[1]]; }
    function toDome(p) {
      var q = rot(p), z = Math.sqrt(Math.max(0, 1 - q[0] * q[0] - q[1] * q[1]));
      return { x: HC[0] + HR * q[0], y: HC[1] - HR * (q[1] * se + z * ce), front: -q[1] * ce + z * se };
    }
    function cellOutline(i, j, f) {
      var m = MAPS[mapName], out = [], S = 14, a0 = i / NC, a1 = (i + 1) / NC, b0 = j / NC, b1 = (j + 1) / NC, t;
      for (t = 0; t < S; t++) out.push(f(m(a0 + (a1 - a0) * t / S, b0)));
      for (t = 0; t < S; t++) out.push(f(m(a1, b0 + (b1 - b0) * t / S)));
      for (t = 0; t < S; t++) out.push(f(m(a1 - (a1 - a0) * t / S, b1)));
      for (t = 0; t < S; t++) out.push(f(m(a0, b1 - (b1 - b0) * t / S)));
      return out;
    }
    function poly(pts) { return B.path(pts.map(function (p) { return Array.isArray(p) ? p : [p.x, p.y]; })) + "Z"; }

    function render() {
      B.clear(gDisk);
      B.clear(gDome);
      text(gDisk, DC[0], 36, "the unit disk, from above", { "text-anchor": "middle", "font-size": 16, "class": "lab" });
      text(gDome, HC[0], 36, "lifted straight up", { "text-anchor": "middle", "font-size": 16, "class": "lab" });
      B.svg("circle", { cx: DC[0], cy: DC[1], r: DR, "class": "surf", "stroke-width": 1.4 }, gDisk);
      var i, jj, cells = [];
      for (i = 0; i < NC; i++) for (jj = 0; jj < NC; jj++) {
        var op = (i + jj) % 2 ? 0.42 : 0.2;
        B.svg("path", { d: poly(cellOutline(i, jj, toDisk)), "class": "f-v s-v", "fill-opacity": op, "stroke-width": 1 }, gDisk);
        var c = toDome(MAPS[mapName]((i + 0.5) / NC, (jj + 0.5) / NC));
        cells.push({ i: i, j: jj, op: op, front: c.front });
      }
      pts.forEach(function (p) {
        var q = toDisk(MAPS[mapName](p[0], p[1]));
        B.svg("circle", { cx: q[0], cy: q[1], r: 3.6, "class": "f-w" }, gDisk);
      });
      // the dome: back cells, the base, the front cells, the silhouette
      var base = function (from, to) {
        var a = [];
        for (var t = 0; t <= 48; t++) { var ph = from + (to - from) * t / 48; a.push([HC[0] + HR * Math.cos(ph), HC[1] - HR * Math.sin(ph) * se]); }
        return B.path(a);
      };
      B.svg("path", { d: base(0, PI), "class": "surf", "stroke-width": 1.2, "stroke-dasharray": "4 5", opacity: 0.6 }, gDome);
      cells.filter(function (c) { return c.front <= 0; }).forEach(function (c) {
        B.svg("path", { d: poly(cellOutline(c.i, c.j, toDome)), "class": "f-v s-v", "fill-opacity": c.op * 0.3,
          "stroke-opacity": 0.35, "stroke-width": 1, "stroke-dasharray": "3 3" }, gDome);
      });
      B.svg("path", { d: base(PI, TAU), "class": "surf", "stroke-width": 1.6 }, gDome);
      cells.filter(function (c) { return c.front > 0; }).forEach(function (c) {
        B.svg("path", { d: poly(cellOutline(c.i, c.j, toDome)), "class": "f-v s-v", "fill-opacity": c.op, "stroke-width": 1 }, gDome);
      });
      B.svg("path", { d: "M" + (HC[0] - HR) + " " + HC[1] + "A" + HR + " " + HR + " 0 0 1 " + (HC[0] + HR) + " " + HC[1],
        "class": "surf", "stroke-width": 1.2, opacity: 0.45 }, gDome);
      pts.forEach(function (p) {
        var q = toDome(MAPS[mapName](p[0], p[1]));
        B.svg("circle", { cx: q.x, cy: q.y, r: 3.6, "class": "f-w", opacity: q.front > 0 ? 1 : 0.3 }, gDome);
      });
      var top = HC[1] - HR * 1.24 * ce;
      B.svg("path", { d: "M" + HC[0] + " " + HC[1] + "V" + top, "class": "s-w", "stroke-width": 1.6, opacity: 0.8 }, gDome);
      B.svg("path", { d: "M" + (HC[0] - 5) + " " + (top + 9) + "L" + HC[0] + " " + top + "L" + (HC[0] + 5) + " " + (top + 9), "class": "s-w nf", "stroke-width": 1.6, opacity: 0.8 }, gDome);
      text(gDome, HC[0] + 9, top + 6, "n", { "font-size": 18, "font-weight": "bold" });
      if (readout) {
        var s = SPAN[mapName];
        readout.innerHTML = "Every cell covers <b>π/16</b> of the disk, so under cos θ/π it holds probability <b>1/16</b>. On the hemisphere the " +
          (mapName === "polar" ? "polar" : "concentric") + " map's cells span solid angles from <b>" + s[0].toFixed(2) + " sr</b> to <b>" +
          s[1].toFixed(2) + " sr</b>, larger toward the horizon where the cosine is small.";
      }
    }
    var ctl = controlsOf(mal);
    if (ctl) mapName = toggles(ctl, "data-map", function (v) { mapName = v; render(); }) || mapName;
    if (inT) B.range(inT, outT, function (v) { return v.toFixed(0) + "°"; }, function (v) { turn = v * PI / 180; render(); });
    else render();
  })();

  // ---- figure 2.8: importance sampling in one dimension ----------------------------------------------------------

  var isv = document.getElementById("is-svg");
  if (isv) (function () {
    function h(x) { return 0.25 + 1.6 * Math.exp(-sq((x - 0.64) / 0.075)) + 0.55 * Math.exp(-sq((x - 0.2) / 0.1)); }
    var M = 4096, i, k;
    // Piecewise-constant tables of cell averages: g's own (normalised to integral 1) and a too-narrow Gaussian's.
    function table(f) {
      var c = new Float64Array(M), tot = 0;
      for (i = 0; i < M; i++) {
        var s = 0;
        for (k = 0; k < 8; k++) s += f((i + (k + 0.5) / 8) / M);
        c[i] = s / 8;
        tot += c[i] / M;
      }
      var cdf = new Float64Array(M + 1);
      for (i = 0; i < M; i++) { c[i] /= tot; cdf[i + 1] = cdf[i] + c[i] / M; }
      cdf[M] = 1;
      return { c: c, cdf: cdf, tot: tot };
    }
    var TG = table(h), HT = TG.tot;
    var TN = table(function (x) { return Math.exp(-0.5 * sq((x - 0.64) / 0.07)); });
    function g(x) { return h(x) / HT; }                      // the integrand, of integral 1
    function cellOf(x) { return Math.min(M - 1, Math.floor(x * M)); }
    function sampleT(T, u) {
      var lo = 0, hi = M;
      while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (T.cdf[mid] <= u) lo = mid; else hi = mid; }
      var w = T.cdf[lo + 1] - T.cdf[lo];
      return (lo + (w > 0 ? (u - T.cdf[lo]) / w : 0.5)) / M;
    }
    var st = { t: 0, narrow: false, draw: 1 };
    function pdf(x) { return st.narrow ? TN.c[cellOf(x)] : (1 - st.t) + st.t * TG.c[cellOf(x)]; }
    function sample(r) {
      if (st.narrow) return sampleT(TN, r());
      return r() < st.t ? sampleT(TG, r()) : r();
    }
    function sigma() { // one sample's relative standard deviation, by the midpoint rule on twice the table
      var s = 0, n = 2 * M;
      for (var q = 0; q < n; q++) { var x = (q + 0.5) / n; s += sq(g(x)) / pdf(x) / n; }
      return Math.sqrt(Math.max(0, s - 1));
    }

    var X0 = 60, X1 = 470, Y0 = 36, Y1 = 300, YM = 6.2, H0 = 548, H1 = 820, HV = 4, NB = 40, DRAWS = 4000;
    var px = function (x) { return X0 + (X1 - X0) * x; };
    var py = function (y) { return Y1 - (Y1 - Y0) * clamp(y, 0, YM) / YM; };
    var hx = function (v) { return H0 + (H1 - H0) * v / HV; };
    var axes = isv.querySelector(".axes"), plot = isv.querySelector(".plot");
    var readout = document.getElementById("is-readout");

    B.svg("path", { d: "M" + X0 + " " + Y0 + "V" + Y1 + "H" + X1, "class": "ax", "stroke-width": 1.4 }, axes);
    [0, 1, 2, 3, 4, 5, 6].forEach(function (v) {
      text(axes, X0 - 10, py(v) + 5, String(v), { "text-anchor": "end", "font-size": 15, "class": "t-m" });
    });
    [0, 0.5, 1].forEach(function (x) {
      B.svg("path", { d: "M" + px(x) + " " + Y1 + "v6", "class": "ax", "stroke-width": 1.2 }, axes);
      text(axes, px(x), Y1 + 24, String(x), { "text-anchor": "middle", "font-size": 15, "class": "t-m" });
    });
    text(axes, (X0 + X1) / 2, Y1 + 50, "x", { "text-anchor": "middle", "font-size": 17, "class": "m" });
    B.svg("path", { d: "M" + H0 + " " + Y1 + "H" + H1, "class": "ax", "stroke-width": 1.4 }, axes);
    [0, 1, 2, 3, 4].forEach(function (v) {
      B.svg("path", { d: "M" + hx(v) + " " + Y1 + "v6", "class": "ax", "stroke-width": 1.2 }, axes);
      text(axes, hx(v), Y1 + 24, v === 4 ? "4+" : String(v), { "text-anchor": "middle", "font-size": 15, "class": "t-m" });
    });
    text(axes, (H0 + H1) / 2, Y1 + 50, "one-sample estimates, g(X)/p(X)", { "text-anchor": "middle", "font-size": 15, "class": "lab" });
    text(axes, (H0 + H1) / 2, Y0 - 12, "4,000 of them", { "text-anchor": "middle", "font-size": 14, "class": "lab" });

    function render() {
      B.clear(plot);
      var gp = [], pp = [], wp = [], q, x;
      for (q = 0; q <= 400; q++) {
        x = q / 400;
        gp.push([px(x), py(g(x))]);
        pp.push([px(x), py(pdf(Math.min(x, 1 - 1e-9)))]);
        wp.push([px(x), py(g(x) / pdf(Math.min(x, 1 - 1e-9)))]);
      }
      B.svg("path", { d: B.path([[px(0), Y1]].concat(gp, [[px(1), Y1]])) + "Z", "class": "f-b", "fill-opacity": 0.13 }, plot);
      B.svg("path", { d: B.path(gp), "class": "s-b nf", "stroke-width": 2.4 }, plot);
      B.svg("path", { d: B.path(pp), "class": "s-v nf", "stroke-width": 2.2 }, plot);
      B.svg("path", { d: B.path(wp), "class": "s-w nf", "stroke-width": 1.6, "stroke-dasharray": "6 5" }, plot);
      B.svg("path", { d: "M" + X0 + " " + py(1) + "H" + X1, "class": "ax", "stroke-width": 1, opacity: 0.6 }, plot);
      text(plot, X1 + 6, py(1) + 5, "I = 1", { "font-size": 14, "class": "t-m" });
      text(plot, px(0.86), py(g(0.86)) - 10, "g", { "font-size": 18, "class": "m t-b" });
      var lp = st.narrow ? 0.8 : 0.08;
      text(plot, px(lp) + 4, py(pdf(lp)) - 8, "p", { "font-size": 18, "class": "m t-v" });

      var r = B.rng(0x7f4a7c15 + 7349 * st.draw), bins = new Uint32Array(NB + 1), sum = 0, big = 0;
      for (q = 0; q < DRAWS; q++) {
        x = Math.min(sample(r), 1 - 1e-12);
        var w = g(x) / pdf(x);
        sum += w;
        if (w > big) big = w;
        bins[w >= HV ? NB : Math.floor(w / HV * NB)]++;
        if (q < 24) {
          B.svg("path", { d: "M" + px(x) + " " + Y1 + "V" + py(w), "class": "s-w", "stroke-width": 1.2, opacity: 0.8 }, plot);
          B.svg("circle", { cx: px(x), cy: py(w), r: 2.8, "class": "f-v" }, plot);
          if (w > YM) B.svg("path", { d: "M" + (px(x) - 4) + " " + (Y0 + 6) + "L" + px(x) + " " + (Y0 - 2) + "L" + (px(x) + 4) + " " + (Y0 + 6), "class": "s-w nf", "stroke-width": 1.4 }, plot);
        }
      }
      var top = 0;
      for (q = 0; q <= NB; q++) top = Math.max(top, bins[q]);
      var bw = (H1 - H0) / NB;
      for (q = 0; q <= NB; q++) {
        if (!bins[q]) continue;
        var hgt = (Y1 - Y0 - 10) * bins[q] / top, x0 = q < NB ? H0 + q * bw : H1 + 4;
        B.svg("rect", { x: x0 + 0.5, y: Y1 - hgt, width: Math.max(1, bw - 1), height: hgt, "class": "f-v", "fill-opacity": q < NB ? 0.75 : 1 }, plot);
      }
      B.svg("path", { d: "M" + hx(1) + " " + Y0 + "V" + Y1, "class": "s-b", "stroke-width": 1.6, "stroke-dasharray": "5 4" }, plot);
      if (readout) {
        var sg = sigma(), mean = sum / DRAWS;
        readout.innerHTML = "One sample's relative standard deviation, exact: <b>σ/I = " + (sg < 1e-3 ? "0.000" : sci(sg)) + "</b>. Of " +
          "4,000 draws: mean <b>" + mean.toFixed(3) + "</b>, largest <b>" + sci(big) + "</b>." +
          (st.narrow ? " The answer is 1: most draws miss the left bump, where p is tiny, and the few that land there carry enormous weights." : "");
      }
    }
    var inT = document.getElementById("is-t"), outT = document.getElementById("is-t-out");
    var nb = document.getElementById("is-narrow"), db = document.getElementById("is-draw");
    var fmt = function (v) { return v <= 0 ? "uniform" : v >= 1 ? "p = g" : Math.round(100 * v) + "% of the way to g"; };
    if (inT) B.range(inT, outT, fmt, function (v) {
      st.t = v;
      if (st.narrow) { st.narrow = false; if (nb) nb.setAttribute("aria-pressed", "false"); }
      render();
    });
    if (nb) nb.addEventListener("click", function () {
      st.narrow = !st.narrow;
      nb.setAttribute("aria-pressed", st.narrow ? "true" : "false");
      if (outT) outT.textContent = st.narrow ? "too narrow" : fmt(st.t);
      render();
    });
    if (db) db.addEventListener("click", function () { st.draw++; render(); });
    if (!inT) render();
  })();

  // ---- figure 2.9: random walks in a flatland room ---------------------------------------------------------------

  var wsv = document.getElementById("walk-svg");
  if (wsv) (function () {
    var W = 4, H = 2.4, LAMP = [0.7, 1.5], P = [2.9, 0];
    var SC = 100, OX = 30, OY = 340;
    var sx = function (x) { return OX + SC * x; }, sy = function (y) { return OY - SC * y; };
    var NRM = [[0, 1], [-1, 0], [0, -1], [1, 0]];
    var WALLS = [[[0, 0], [W, 0]], [[W, 0], [W, H]], [[W, H], [0, H]], [[0, H], [0, 0]]];
    // the walls cut into elements about 0.05 long, the lamp's ends falling on element boundaries
    var EL = [];
    WALLS.forEach(function (wl, wi) {
      var a = wl[0], b = wl[1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      var cuts = wi === 2 ? [0, (W - LAMP[1]) / W, (W - LAMP[0]) / W, 1] : [0, 1];
      for (var c = 0; c + 1 < cuts.length; c++) {
        var t0 = cuts[c], t1 = cuts[c + 1], n = Math.max(1, Math.round((t1 - t0) * len / 0.05));
        for (var i = 0; i < n; i++) {
          var u0 = t0 + (t1 - t0) * i / n, u1 = t0 + (t1 - t0) * (i + 1) / n;
          var p0 = [a[0] + (b[0] - a[0]) * u0, a[1] + (b[1] - a[1]) * u0], p1 = [a[0] + (b[0] - a[0]) * u1, a[1] + (b[1] - a[1]) * u1];
          var mx = (p0[0] + p1[0]) / 2;
          EL.push({ a: p0, b: p1, wall: wi, len: Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), lamp: wi === 2 && mx > LAMP[0] && mx < LAMP[1] });
        }
      }
    });
    var NE = EL.length, F = new Float64Array(NE * NE), FX = new Float64Array(NE);
    var dist = function (p, q) { return Math.hypot(p[0] - q[0], p[1] - q[1]); };
    (function () {
      for (var i = 0; i < NE; i++) for (var j = 0; j < NE; j++) {
        if (EL[i].wall === EL[j].wall) continue;
        var A = EL[i], Bj = EL[j]; // Hottel's crossed strings: the form factor between two segments of a convex room
        F[i * NE + j] = Math.abs(dist(A.a, Bj.b) + dist(A.b, Bj.a) - dist(A.a, Bj.a) - dist(A.b, Bj.b)) / (2 * A.len);
      }
      var sinTo = function (q) { var dx = q[0] - P[0], dy = q[1] - P[1]; return dx / Math.hypot(dx, dy); };
      for (var k = 0; k < NE; k++) if (EL[k].wall !== 0) FX[k] = Math.abs(sinTo(EL[k].b) - sinTo(EL[k].a)) / 2;
    })();

    var st = { room: "lamp", rho: 0.8, end: "rr", K: 3, seed: 1 };
    var sol = null; // { sums: partial sums at x for K = 0, 1, ...; B: each element's radiance }
    function emits(e) { return st.room === "box" || e.lamp ? 1 : 0; }
    function emitAt(wall, x) { return st.room === "box" || (wall === 2 && x >= LAMP[0] && x <= LAMP[1]) ? 1 : 0; }
    function solve() {
      var E = new Float64Array(NE), Bk = new Float64Array(NE), T = new Float64Array(NE), sums = [];
      var i, j, rho = st.rho, Le0 = st.room === "box" ? 1 : 0;
      for (i = 0; i < NE; i++) { E[i] = emits(EL[i]); Bk[i] = E[i]; }
      sums.push(Le0);
      for (var k = 1; k < 5000; k++) {
        var s = 0;
        for (j = 0; j < NE; j++) s += FX[j] * Bk[j];
        sums.push(Le0 + rho * s);           // the first k + 1 terms of the series, at x
        for (i = 0; i < NE; i++) {
          var t = 0, row = i * NE;
          for (j = 0; j < NE; j++) t += F[row + j] * Bk[j];
          T[i] = E[i] + rho * t;
        }
        var sw = Bk; Bk = T; T = sw;
        if (k > 2 && Math.abs(sums[k] - sums[k - 1]) <= 1e-13 * sums[k]) break;
      }
      sol = { sums: sums, B: Bk, E: E, exact: sums[sums.length - 1] };
    }
    function partial(K) { return sol.sums[Math.min(K, sol.sums.length - 1)]; }

    function cast(p, d) {
      var best = Infinity, wall = -1, t;
      if (d[1] < 0) { t = -p[1] / d[1]; if (t > 1e-9 && t < best) { best = t; wall = 0; } }
      if (d[0] > 0) { t = (W - p[0]) / d[0]; if (t > 1e-9 && t < best) { best = t; wall = 1; } }
      if (d[1] > 0) { t = (H - p[1]) / d[1]; if (t > 1e-9 && t < best) { best = t; wall = 2; } }
      if (d[0] < 0) { t = -p[0] / d[0]; if (t > 1e-9 && t < best) { best = t; wall = 3; } }
      var q = [p[0] + best * d[0], p[1] + best * d[1]];
      // keep the hit point on its wall
      if (wall === 0) q[1] = 0; else if (wall === 1) q[0] = W; else if (wall === 2) q[1] = H; else q[0] = 0;
      return { p: q, wall: wall };
    }
    // One walk from x: directions by Malley's method in flatland (sin theta uniform, density cos theta / 2), so
    // each bounce multiplies the throughput by rho; roulette with q = rho keeps it at 1.
    function walk(g) {
      var p = P, wall = 0, sum = emitAt(0, P[0]), beta = 1, verts = [[p[0], p[1], sum > 0]];
      for (var k = 1; ; k++) {
        if (st.end === "rr") { if (g() >= st.rho) break; }
        else { if (k > st.K) break; beta *= st.rho; }
        var s = 2 * g() - 1, c = Math.sqrt(Math.max(0, 1 - s * s)), nr = NRM[wall];
        var d = [c * nr[0] - s * nr[1], c * nr[1] + s * nr[0]];
        var hit = cast(p, d);
        p = hit.p; wall = hit.wall;
        var e = emitAt(wall, p[0]);
        sum += beta * e;
        verts.push([p[0], p[1], e > 0]);
      }
      return { v: sum, verts: verts };
    }

    var NMAX = 10000, run = null;
    function reset() {
      run = { g: B.rng(0x3c6ef372 + 2654435761 * st.seed), n: 0, s: 0, s2: 0, len: 0, hist: [], recent: [] };
    }
    function addWalks(count) {
      for (var i = 0; i < count && run.n < NMAX; i++) {
        var w = walk(run.g);
        run.n++; run.s += w.v; run.s2 += w.v * w.v; run.len += w.verts.length;
        run.recent.push(w.verts);
        if (run.recent.length > 10) run.recent.shift();
        var m = run.s / run.n, v = run.n > 1 ? Math.max(0, (run.s2 - run.n * m * m) / (run.n - 1)) : 0;
        var last = run.hist[run.hist.length - 1];
        if (!last || run.n < 200 || run.n >= last[0] * 1.01 || run.n === NMAX) run.hist.push([run.n, m, 2 * Math.sqrt(v / run.n)]);
      }
    }

    var gRoom = wsv.querySelector(".room"), gPaths = wsv.querySelector(".paths"), gAxes = wsv.querySelector(".axes"), gPlot = wsv.querySelector(".plot");
    var X0 = 516, X1 = 830, Y0 = 70, Y1 = 340;
    var lx = function (n) { return X0 + (X1 - X0) * Math.log10(n) / 4; };
    var readout = document.getElementById("walk-readout");

    B.svg("path", { d: "M" + X0 + " " + Y0 + "V" + Y1 + "H" + X1, "class": "ax", "stroke-width": 1.4 }, gAxes);
    [1, 10, 100, 1000, 10000].forEach(function (n, i) {
      B.svg("path", { d: "M" + lx(n) + " " + Y1 + "v6", "class": "ax", "stroke-width": 1.2 }, gAxes);
      var t = text(gAxes, lx(n), Y1 + 24, i < 4 ? String(n) : "10", { "text-anchor": "middle", "font-size": 15, "class": "t-m" });
      if (i === 4) B.svg("tspan", { dy: -7, "font-size": 11 }, t).textContent = "4";
    });
    text(gAxes, (X0 + X1) / 2, Y1 + 50, "walks, N", { "text-anchor": "middle", "font-size": 16, "class": "lab" });
    text(gAxes, X0, Y0 - 16, "the estimate at x", { "font-size": 15, "class": "lab" });

    function drawRoom() {
      B.clear(gRoom);
      var maxR = 0, minR = Infinity, i;
      for (i = 0; i < NE; i++) { maxR = Math.max(maxR, sol.B[i] - sol.E[i]); minR = Math.min(minR, sol.B[i] - sol.E[i]); }
      var spanR = maxR - minR > 1e-9 * maxR ? maxR - minR : 0;
      // each wall one stroke, its opacity along it following the light its elements reflect
      var defs = B.svg("defs", null, gRoom);
      WALLS.forEach(function (wl, wi) {
        var gr = B.svg("linearGradient", { id: "walk-wg" + wi, gradientUnits: "userSpaceOnUse",
          x1: sx(wl[0][0]), y1: sy(wl[0][1]), x2: sx(wl[1][0]), y2: sy(wl[1][1]) }, defs);
        var len = Math.hypot(wl[1][0] - wl[0][0], wl[1][1] - wl[0][1]);
        for (var k = 0; k < NE; k++) {
          var e = EL[k];
          if (e.wall !== wi) continue;
          var t = Math.hypot((e.a[0] + e.b[0]) / 2 - wl[0][0], (e.a[1] + e.b[1]) / 2 - wl[0][1]) / len;
          var rr = spanR ? (sol.B[k] - sol.E[k] - minR) / spanR : 1; // from the dimmest wall to the brightest
          B.svg("stop", { offset: t.toFixed(4), "stop-color": "#6cc3ee", "stop-opacity": (0.2 + 0.8 * rr).toFixed(3) }, gr);
        }
        B.svg("path", { d: "M" + sx(wl[0][0]) + " " + sy(wl[0][1]) + "L" + sx(wl[1][0]) + " " + sy(wl[1][1]),
          stroke: "url(#walk-wg" + wi + ")", "stroke-width": 9, "stroke-linecap": "square", fill: "none" }, gRoom);
      });
      if (st.room === "lamp") {
        B.svg("path", { d: "M" + sx(LAMP[0]) + " " + (sy(H) + 1) + "H" + sx(LAMP[1]), "class": "s-y", "stroke-width": 9, "stroke-linecap": "round" }, gRoom);
        textSub(gRoom, sx((LAMP[0] + LAMP[1]) / 2) - 10, sy(H) + 30, "L", "e", { "font-size": 18, "class": "t-y" });
      } else {
        B.svg("path", { d: "M" + (sx(0) + 7) + " " + (sy(0) - 7) + "H" + (sx(W) - 7) + "V" + (sy(H) + 7) + "H" + (sx(0) + 7) + "Z",
          "class": "s-y nf", "stroke-width": 1.4, opacity: 0.8 }, gRoom);
        textSub(gRoom, sx(0.25), sy(H) + 30, "L", "e", { "font-size": 18, "class": "t-y" });
      }
      B.svg("circle", { cx: sx(P[0]), cy: sy(P[1]), r: 5, "class": "f-w" }, gRoom);
      text(gRoom, sx(P[0]), sy(P[1]) + 26, "x", { "text-anchor": "middle", "font-size": 19, "font-weight": "bold" });
      text(gRoom, sx(W / 2), sy(H) - 22, "walls shaded by the light they reflect", { "text-anchor": "middle", "font-size": 14, "class": "lab" });
    }
    function drawPaths() {
      B.clear(gPaths);
      var n = run.recent.length;
      run.recent.forEach(function (vs, idx) {
        var age = (idx + 1) / n, pts = vs.map(function (v) { return [sx(v[0]), sy(v[1])]; });
        B.svg("path", { d: B.path(pts), "class": "s-v nf", "stroke-width": 1.4, opacity: (0.12 + 0.75 * age * age).toFixed(3) }, gPaths);
        if (idx === n - 1) vs.forEach(function (v, k) {
          if (k) B.svg("circle", { cx: sx(v[0]), cy: sy(v[1]), r: v[2] ? 4.2 : 2.8, "class": v[2] ? "f-y" : "f-v" }, gPaths);
        });
      });
    }
    function drawPlot() {
      B.clear(gPlot);
      var ex = sol.exact, YM = 2 * ex;
      var vy = function (v) { return Y1 - (Y1 - Y0) * clamp(v / YM, 0, 1); };
      B.svg("path", { d: "M" + X0 + " " + vy(ex) + "H" + X1, "class": "s-b", "stroke-width": 2 }, gPlot);
      text(gPlot, X0 - 8, vy(ex) + 5, ex.toPrecision(3), { "text-anchor": "end", "font-size": 14, "class": "t-b" });
      text(gPlot, X0 - 8, Y1 + 5, "0", { "text-anchor": "end", "font-size": 14, "class": "t-m" });
      if (st.end === "cap") {
        var ps = partial(st.K);
        B.svg("path", { d: "M" + X0 + " " + vy(ps) + "H" + X1, "class": "s-y", "stroke-width": 1.6, "stroke-dasharray": "6 5", opacity: 0.85 }, gPlot);
        text(gPlot, X1, vy(ps) + (ps < ex ? 18 : -8), "first " + (st.K + 1) + (st.K ? " terms" : " term"), { "text-anchor": "end", "font-size": 14, "class": "t-y" });
      }
      var hst = run.hist.filter(function (r) { return r[0] >= 2; });
      if (hst.length > 1) {
        var up = hst.map(function (r) { return [lx(r[0]), vy(r[1] + r[2])]; });
        var dn = hst.map(function (r) { return [lx(r[0]), vy(r[1] - r[2])]; }).reverse();
        B.svg("path", { d: B.path(up.concat(dn)) + "Z", "class": "f-v", "fill-opacity": 0.28 }, gPlot);
      }
      if (run.hist.length) B.svg("path", { d: B.path(run.hist.map(function (r) { return [lx(r[0]), vy(r[1])]; })), "class": "s-w nf", "stroke-width": 1.8 }, gPlot);
    }
    function report() {
      if (!readout) return;
      var ex = sol.exact;
      if (!run.n) { readout.textContent = "The radiance at x: " + ex.toPrecision(4) + ". Press Run."; return; }
      var m = run.s / run.n, v = run.n > 1 ? Math.max(0, (run.s2 - run.n * m * m) / (run.n - 1)) : 0, hw = 2 * Math.sqrt(v / run.n);
      var s = "N = <b>" + run.n.toLocaleString("en-GB") + "</b> walks: estimate <b>" + m.toPrecision(4) + " ± " + (hw > 0 ? hw.toPrecision(2) : "0") +
        "</b> (2s/√N); answer <b>" + ex.toPrecision(4) + "</b>; " + (run.len / run.n).toFixed(1) + " vertices a walk.";
      if (st.end === "cap") {
        var ps = partial(st.K);
        s += " Stopped at K = " + st.K + ", the walks estimate the first " + (st.K + 1) + " terms, <b>" + ps.toPrecision(4) +
          "</b>, " + fmtPct(ps / ex) + " of the light: the error bar measures the noise and cannot see the bias.";
      }
      readout.innerHTML = s;
    }
    function frame() {
      if (!run.going) return;
      addWalks(Math.max(1, Math.min(400, Math.floor(run.n / 25))));
      drawPaths();
      drawPlot();
      report();
      if (run.n >= NMAX) { run.going = false; setRunLabel(); return; }
      requestAnimationFrame(frame);
    }
    var runBtn = document.getElementById("walk-run");
    function setRunLabel() {
      if (!runBtn) return;
      runBtn.textContent = run.going ? "Pause" : run.n >= NMAX ? "Run again" : "Run";
      runBtn.setAttribute("aria-pressed", run.going ? "true" : "false");
    }
    function restart(keepGoing) {
      var going = keepGoing && run && run.going;
      solve();
      reset();
      run.going = going;
      addWalks(going ? 0 : 300);
      drawRoom();
      drawPaths();
      drawPlot();
      report();
      setRunLabel();
      if (going) requestAnimationFrame(frame);
    }
    if (runBtn) runBtn.addEventListener("click", function () {
      if (run.going) { run.going = false; setRunLabel(); return; }
      if (run.n >= NMAX) { st.seed++; restart(false); }
      run.going = true;
      setRunLabel();
      requestAnimationFrame(frame);
    });
    var resetBtn = document.getElementById("walk-reset");
    if (resetBtn) resetBtn.addEventListener("click", function () { st.seed++; if (run) run.going = false; restart(false); });
    var ctl = controlsOf(wsv), kIn = document.getElementById("walk-k"), kOut = document.getElementById("walk-k-out");
    var setK = function () { if (kIn) kIn.disabled = st.end !== "cap"; };
    if (ctl) {
      st.room = toggles(ctl, "data-room", function (v) { st.room = v; restart(true); }) || st.room;
      st.end = toggles(ctl, "data-end", function (v) { st.end = v; setK(); restart(true); }) || st.end;
    }
    setK();
    var rIn = document.getElementById("walk-rho"), rOut = document.getElementById("walk-rho-out");
    var started = false;
    if (rIn) B.range(rIn, rOut, function (v) { return "ρ = " + v.toFixed(2); }, function (v) { st.rho = v; if (started) restart(true); });
    if (kIn) B.range(kIn, kOut, function (v) { return "K = " + v.toFixed(0); }, function (v) { st.K = Math.round(v); if (started) restart(true); });
    started = true;
    restart(false);
  })();

  // ---- figure 2.10: point sets ---------------------------------------------------------------------------------

  var pts = document.getElementById("pts-svg");
  if (pts) (function () {
    var panels = [pts.querySelector(".pa"), pts.querySelector(".pb"), pts.querySelector(".pc")];
    var NAMES = ["independent", "jittered", "Owen-scrambled Sobol"];
    var SIZE = 236, OX = [40, 322, 604], OY = 62;
    var st = { m: 4, a: 2, b: 0, draw: 1 };
    var mIn = document.getElementById("pts-m"), mOut = document.getElementById("pts-m-out");
    var aIn = document.getElementById("pts-a"), aOut = document.getElementById("pts-a-out");
    var bIn = document.getElementById("pts-b"), bOut = document.getElementById("pts-b-out");
    var drawBtn = document.getElementById("pts-draw"), out = document.getElementById("pts-readout");

    function render() {
      var n = 1 << st.m, cols = 1 << st.a, rows = 1 << (st.m - st.a);
      var jc = 1 << Math.ceil(st.m / 2), jr = n / jc;
      var master = B.rng(0x9e3779b9 + 104729 * st.draw), g = B.rng(seed32(master)), s0 = seed32(master), s1 = seed32(master);
      var sets = [[], [], []], i;
      for (i = 0; i < n; i++) {
        sets[0].push([g(), g()]);
        sets[1].push([((i % jc) + g()) / jc, (Math.floor(i / jc) + g()) / jr]);
        sets[2].push(owenPoint(st.b * n + i, s0, s1));
      }
      var empties = [];
      panels.forEach(function (panel, p) {
        B.clear(panel);
        var ox = OX[p];
        text(panel, ox + SIZE / 2, 38, NAMES[p], { "text-anchor": "middle", "font-size": 16, "class": "lab" });
        var count = new Uint16Array(cols * rows), empty = 0;
        sets[p].forEach(function (pt) { count[Math.min(cols - 1, Math.floor(pt[0] * cols)) + cols * Math.min(rows - 1, Math.floor(pt[1] * rows))]++; });
        for (var c = 0; c < cols * rows; c++) {
          if (count[c]) continue;
          empty++;
          var cx = c % cols, cy = Math.floor(c / cols);
          B.svg("rect", { x: ox + cx * SIZE / cols, y: OY + SIZE - (cy + 1) * SIZE / rows, width: SIZE / cols, height: SIZE / rows,
            "class": "f-r", "fill-opacity": 0.24 }, panel);
        }
        empties.push(empty);
        var d = "", x, y;
        for (x = 1; x < cols; x++) d += "M" + (ox + x * SIZE / cols) + " " + OY + "v" + SIZE;
        for (y = 1; y < rows; y++) d += "M" + ox + " " + (OY + y * SIZE / rows) + "h" + SIZE;
        if (d) B.svg("path", { d: d, "class": "grid", "stroke-width": 1 }, panel);
        B.svg("rect", { x: ox, y: OY, width: SIZE, height: SIZE, "class": "ax", "stroke-width": 1.4 }, panel);
        var r = n > 128 ? 2.2 : n > 32 ? 3 : 4, rug = "";
        sets[p].forEach(function (pt) {
          var X = ox + pt[0] * SIZE, Y = OY + SIZE - pt[1] * SIZE;
          B.svg("circle", { cx: X, cy: Y, r: r, "class": "f-v" }, panel);
          rug += "M" + X.toFixed(1) + " " + (OY + SIZE + 5) + "v8M" + (ox - 5) + " " + Y.toFixed(1) + "h-8";
        });
        B.svg("path", { d: rug, "class": "s-v", "stroke-width": 1, opacity: 0.75 }, panel);
      });
      if (mOut) mOut.textContent = "N = " + n;
      if (aOut) aOut.textContent = cols + " × " + rows;
      if (bOut) bOut.textContent = "points " + st.b * n + "–" + ((st.b + 1) * n - 1);
      if (out) {
        var expect = n * Math.pow(1 - 1 / n, n);
        out.innerHTML = "Empty cells, shaded: independent <b>" + empties[0] + " of " + n + "</b> (on average N(1 − 1/N)<sup>N</sup> = " +
          expect.toFixed(1) + ", about N/e); jittered <b>" + empties[1] + " of " + n + "</b>" +
          (cols === jc ? ", in the shape of its own grid" : " (its grid is " + jc + " × " + jr + ")") +
          "; Owen-scrambled Sobol <b>" + empties[2] + " of " + n + "</b>.";
      }
    }
    if (mIn) mIn.addEventListener("input", function () {
      st.m = parseInt(mIn.value, 10);
      st.a = Math.floor(st.m / 2);
      if (aIn) { aIn.max = String(st.m); aIn.value = String(st.a); }
      render();
    });
    if (aIn) aIn.addEventListener("input", function () { st.a = clamp(parseInt(aIn.value, 10), 0, st.m); render(); });
    if (bIn) bIn.addEventListener("input", function () { st.b = parseInt(bIn.value, 10); render(); });
    if (drawBtn) drawBtn.addEventListener("click", function () { st.draw++; render(); });
    render();
  })();

  // ---- figure 2.11: primary sample space -----------------------------------------------------------------------

  var pss = document.getElementById("pss-svg");
  if (pss) (function () {
    var gS = pss.querySelector(".strip"), gP = pss.querySelector(".scatter");
    var st = { surf: "glass", draw: 1 };
    var BX = 184, BW = 46, BG = 4, GG = 14, BH = 30, ROWY = [52, 142];
    var boxX = function (i) { return BX + (i >> 1) * (2 * BW + BG + GG) + (i & 1) * (BW + BG); };
    var readout = document.getElementById("pss-readout");

    // decisions: [label, first number, count, kind, how many of its numbers this path uses]
    function decisions(row) {
      var glass = st.surf === "glass";
      var d = [["pixel", 0, 2, "g"]];
      if (row === 0) {
        for (var b = 1; b <= 4; b++) d.push(["bounce " + b, 2 * b, 2, "v"]);
        d.push(["refract? 1, 2", 10, 2, glass ? "p" : "unused", glass ? 1 : 0]);
        return d;
      }
      var at = 2;
      if (glass) { d.push(["refract?", 2, 1, "p"]); at = 3; }
      for (var b2 = 1; b2 <= 4; b2++) { d.push(["bounce " + b2, at, 2, at % 2 ? "r" : "v"]); at += 2; }
      return d;
    }
    function drawStrip() {
      B.clear(gS);
      text(gS, 20, ROWY[0] + 13, "fixed", { "font-size": 16, "class": "lab" });
      text(gS, 20, ROWY[0] + 32, "dimensions", { "font-size": 16, "class": "lab" });
      text(gS, 20, ROWY[1] + 13, "read in order", { "font-size": 16, "class": "lab" });
      for (var g = 0; g < 6; g++) text(gS, boxX(2 * g) + BW + BG / 2, ROWY[0] - 12, "group " + (g + 1), { "text-anchor": "middle", "font-size": 13, "class": "t-m" });
      [0, 1].forEach(function (row) {
        var y = ROWY[row], ds = decisions(row), used = [];
        ds.forEach(function (d) {
          var n = d.length > 4 ? d[4] : d[3] === "unused" ? 0 : d[2];
          for (var k = 0; k < n; k++) used[d[1] + k] = true;
        });
        for (var i = 0; i < 12; i++) {
          B.svg("rect", { x: boxX(i), y: y, width: BW, height: BH, rx: 3, "class": "f-v s-v",
            "fill-opacity": ((i >> 1) % 2 ? 0.3 : 0.16) * (used[i] ? 1 : 0.4), "stroke-opacity": used[i] ? 0.7 : 0.25, "stroke-width": 1 }, gS);
          var t = text(gS, boxX(i) + BW / 2 - 6, y + 20, "", { "text-anchor": "middle", "font-size": 15, opacity: used[i] ? 1 : 0.45 });
          B.svg("tspan", { "class": "m" }, t).textContent = "u";
          B.svg("tspan", { "font-size": 11, dy: 4 }, t).textContent = String(i + 1);
        }
        ds.forEach(function (d) {
          var x0 = boxX(d[1]) + 2, x1 = boxX(d[1] + d[2] - 1) + BW - 2, yb = y + BH + 7;
          var cls = d[3] === "r" ? "s-r" : d[3] === "p" ? "s-p" : d[3] === "g" ? "s-g" : d[3] === "unused" ? "s-m" : "s-w";
          var tc = d[3] === "r" ? "t-r" : d[3] === "p" ? "t-p" : d[3] === "g" ? "t-g" : "t-m";
          var a = { d: "M" + x0 + " " + (yb - 4) + "V" + yb + "H" + x1 + "V" + (yb - 4), "class": cls + " nf", "stroke-width": 1.6 };
          if (d[3] === "unused") { a["stroke-dasharray"] = "3 3"; a.opacity = 0.6; }
          B.svg("path", a, gS);
          text(gS, (x0 + x1) / 2, yb + 17, d[0], { "text-anchor": "middle", "font-size": 12.5, "class": tc, opacity: d[3] === "unused" ? 0.6 : 1 });
        });
      });
    }
    var SZ = 200, PX = [216, 548], PY = 252, N = 256, GRID = 16;
    function drawScatter() {
      B.clear(gP);
      var master = B.rng(0x85ebca6b + 9973 * st.draw), sd = [];
      for (var g = 0; g < 6; g++) sd.push([seed32(master), seed32(master), seed32(master)]);
      var sets = [[], []], i;
      for (i = 0; i < N; i++) {
        var pix = padded(i, sd[0]), glass = st.surf === "glass" && pix[0] < 0.5;
        var fixed = padded(i, sd[2]);                         // bounce 2's direction, group 3 (u5, u6)
        var inOrder = glass ? [padded(i, sd[2])[1], padded(i, sd[3])[0]] : fixed; // (u6, u7) when glass took u3
        sets[0].push([fixed[0], fixed[1], glass]);
        sets[1].push([inOrder[0], inOrder[1], glass]);
      }
      var titles = ["fixed dimensions", "read in order"], empties = [];
      sets.forEach(function (set, p) {
        var ox = PX[p], cnt = new Uint16Array(GRID * GRID), empty = 0;
        text(gP, ox + SZ / 2, PY - 14, titles[p] + ": bounce 2 directions", { "text-anchor": "middle", "font-size": 14, "class": "lab" });
        set.forEach(function (q) { cnt[Math.min(GRID - 1, Math.floor(q[0] * GRID)) + GRID * Math.min(GRID - 1, Math.floor(q[1] * GRID))]++; });
        for (var c = 0; c < GRID * GRID; c++) {
          if (cnt[c]) continue;
          empty++;
          B.svg("rect", { x: ox + (c % GRID) * SZ / GRID, y: PY + SZ - (Math.floor(c / GRID) + 1) * SZ / GRID, width: SZ / GRID,
            height: SZ / GRID, "class": "f-r", "fill-opacity": 0.3 }, gP);
        }
        empties.push(empty);
        var d = "";
        for (var k = 1; k < GRID; k++) d += "M" + (ox + k * SZ / GRID) + " " + PY + "v" + SZ + "M" + ox + " " + (PY + k * SZ / GRID) + "h" + SZ;
        B.svg("path", { d: d, "class": "grid", "stroke-width": 0.8 }, gP);
        B.svg("rect", { x: ox, y: PY, width: SZ, height: SZ, "class": "ax", "stroke-width": 1.4 }, gP);
        set.forEach(function (q) {
          B.svg("circle", { cx: ox + q[0] * SZ, cy: PY + SZ - q[1] * SZ, r: 2.1, "class": q[2] ? "f-p" : "f-v" }, gP);
        });
      });
      if (readout) {
        readout.innerHTML = "Bounce-2 directions of " + N + " paths on a " + GRID + " × " + GRID + " grid, " +
          (st.surf === "glass" ? "half of them (pink) through glass at bounce 1" : "every one diffuse at bounce 1") +
          ": fixed dimensions leave <b>" + empties[0] + "</b> cells empty; read in order, <b>" + empties[1] + "</b>.";
      }
    }
    var ctl = controlsOf(pss);
    if (ctl) st.surf = toggles(ctl, "data-surf", function (v) { st.surf = v; drawStrip(); drawScatter(); }) || st.surf;
    var nb = document.getElementById("pss-draw");
    if (nb) nb.addEventListener("click", function () { st.draw++; drawScatter(); });
    drawStrip();
    drawScatter();
  })();
})();
