/* Chapter 7: the interactive figures.
   7.4  Burley's profile as a density of the exit distance, its cumulative distribution, and two exact samplers.
   7.5  A shadow edge, a diagonal edge and a spot of light under the skin: the 2D profile against two 1D passes.
   7.7  Random walks in a half-space, their exits against Burley's profile and the dipole.
   7.8  One free-flight distance for three colour channels: the weights each sampler gives.
   7.9  A thin sheet's split against one Henyey-Greenstein scattering.
   Everything is computed here from the chapter's formulas; nothing is precomputed. */
(function () {
  "use strict";
  var B = window.Book;
  if (!B) return;

  // A text element with plain, italic (m), subscript (sub) and superscript (sup) parts.
  function label(parent, x, y, parts, attrs) {
    var t = B.svg("text", { x: x, y: y }, parent);
    if (attrs) Object.keys(attrs).forEach(function (k) { t.setAttribute(k, attrs[k]); });
    var shift = 0;
    parts.forEach(function (p) {
      if (typeof p === "string") p = [p, {}];
      var o = p[1] || {};
      var s = B.svg("tspan", {}, t);
      var dy;
      if (o.sub) { dy = 4 - shift; shift = 4; s.setAttribute("font-size", o.size || 10); }
      else if (o.sup) { dy = -7 - shift; shift = -7; s.setAttribute("font-size", o.size || 10); }
      else { dy = -shift; shift = 0; }
      if (dy) s.setAttribute("dy", dy);
      if (o.m) s.setAttribute("class", "m");
      s.textContent = p[0];
    });
    return t;
  }
  function text(parent, x, y, str, cls, size, anchor) {
    var t = B.svg("text", { x: x, y: y, "font-size": size || 14, "text-anchor": anchor || "start" }, parent);
    if (cls) t.setAttribute("class", cls);
    t.textContent = str;
    return t;
  }
  function line(parent, d, cls, w, extra) {
    var a = { d: d, "class": cls, "stroke-width": w };
    if (extra) Object.keys(extra).forEach(function (k) { a[k] = extra[k]; });
    return B.svg("path", a, parent);
  }
  function press(buttons, on) {
    buttons.forEach(function (b) { b.setAttribute("aria-pressed", b === on ? "true" : "false"); });
  }
  function fmt(v, n) { return v.toFixed(n); }

  // Burley's profile: the searchlight and diffuse-entry widths (7.10), the density (7.11), its CDF and inverse (7.12).
  function kappaSearch(A) { return 1.85 - A + 7 * Math.pow(Math.abs(A - 0.8), 3); }
  function kappaDiffuse(A) { return 1.9 - A + 3.5 * (A - 0.8) * (A - 0.8); }
  function cdf(r, d) { return 1 - 0.25 * Math.exp(-r / d) - 0.75 * Math.exp(-r / (3 * d)); }
  function invCdf(u, d) {
    var v = 1 - u;
    if (v <= 0) return Infinity;
    var a = Math.cbrt(2 * v + Math.sqrt(1 + 4 * v * v));
    return 3 * d * Math.log(1 / (a - 1 / a));
  }
  var GOLDEN = Math.PI * (3 - Math.sqrt(5));

  /* ---------------------------------------------------------------- figure 7.4 */
  (function () {
    var fig = document.getElementById("fig-7-4");
    if (!fig) return;
    var svg = fig.querySelector("svg");
    var g = B.svg("g", {}, svg);
    var aIn = fig.querySelector("#a74"), aOut = fig.querySelector("#a74o");
    var bLin = fig.querySelector("#b74lin"), bLog = fig.querySelector("#b74log");
    var bMix = fig.querySelector("#b74mix"), bInv = fig.querySelector("#b74inv");
    var bNew = fig.querySelector("#b74new");
    var read = fig.querySelector(".readout");
    var logScale = false, sampler = "mix", seed = 74;

    var X0 = 60, X1 = 500, RMAX = 12, YT = 34, YB = 196, CT = 222, CB = 296;
    var LMIN = -4, LMAX = Math.log10(2), PMAXLIN = 1.0, N = 64;
    var CX = 640, CY = 168, RD = 98, RDISK = 8;
    function X(r) { return X0 + (X1 - X0) * r / RMAX; }
    function Y(p) {
      if (logScale) {
        var l = Math.log10(Math.max(p, 1e-12));
        return YB - (YB - YT) * Math.max(0, Math.min(1, (l - LMIN) / (LMAX - LMIN)));
      }
      return YB - (YB - YT) * Math.min(p, PMAXLIN) / PMAXLIN;
    }
    function YC(P) { return CB - (CB - CT) * P; }

    function draw() {
      var A = parseFloat(aIn.value);
      aOut.textContent = A.toFixed(2);
      var kap = kappaSearch(A), d = 1 / kap;
      B.clear(g);
      // axes and grid
      if (logScale) {
        for (var e = LMIN; e <= 0; e++) {
          line(g, "M" + X0 + " " + Y(Math.pow(10, e)).toFixed(1) + "H" + X1, "grid", 1);
          label(g, X0 - 6, Y(Math.pow(10, e)) + 4, e === 0 ? ["1"] : ["10", ["−" + Math.abs(e), { sup: true }]],
            { "font-size": 12, "class": "t-m", "text-anchor": "end" });
        }
      } else {
        [0.25, 0.5, 0.75, 1].forEach(function (v) {
          line(g, "M" + X0 + " " + Y(v).toFixed(1) + "H" + X1, "grid", 1);
          text(g, X0 - 6, Y(v) + 4, v.toFixed(2), "t-m", 12, "end");
        });
        text(g, X0 - 6, YB + 4, "0", "t-m", 12, "end");
      }
      line(g, "M" + X0 + " " + YB + "H" + X1 + "M" + X0 + " " + YB + "V" + (YT - 4), "ax", 1.2);
      line(g, "M" + X0 + " " + CB + "H" + X1 + "M" + X0 + " " + CB + "V" + (CT - 4), "ax", 1.2);
      line(g, "M" + X0 + " " + CT + "H" + X1, "grid", 1);
      text(g, X0 - 6, CT + 4, "1", "t-m", 12, "end");
      text(g, X0 - 6, CB + 4, "0", "t-m", 12, "end");
      for (var r = 0; r <= RMAX; r += 2) {
        line(g, "M" + X(r) + " " + CB + "V" + (CB + 5), "ax", 1);
        text(g, X(r), CB + 19, String(r), "t-m", 12, "middle");
      }
      label(g, X1, CB + 38, ["exit distance ", ["r", { m: true }], ", in mean free paths ", ["ℓ", { m: true }]],
        { "font-size": 13, "class": "t-m", "text-anchor": "end" });
      label(g, X0 + 8, YT + 2, ["density of the exit distance, ", ["p", { m: true }], "(", ["r", { m: true }], ")"],
        { "font-size": 13, "class": "t-v" });
      label(g, X0 + 8, CT + 14, ["cumulative, ", ["P", { m: true }], "(", ["r", { m: true }], ")"],
        { "font-size": 13, "class": "t-v" });

      function curve(fn, cls, w, extra, aParam) {
        var pts = [];
        for (var k = 0; k <= 480; k++) {
          var rr = RMAX * k / 480;
          pts.push([X(rr), Y(fn(rr, aParam))]);
        }
        return line(g, B.path(pts), cls + " nf", w, extra);
      }
      var narrow = function (rr, dd) { return 0.25 * Math.exp(-rr / dd) / dd; };
      var wide = function (rr, dd) { return 0.75 * Math.exp(-rr / (3 * dd)) / (3 * dd); };
      var total = function (rr, dd) { return narrow(rr, dd) + wide(rr, dd); };
      // the ghost at A = 0.8
      curve(total, "s-w", 1.4, { opacity: 0.28 }, 1 / kappaSearch(0.8));
      // the profile and its two parts
      var tp = [];
      for (var k = 0; k <= 480; k++) { var rr = RMAX * k / 480; tp.push([X(rr), Y(total(rr, d))]); }
      B.svg("path", { d: B.path([[X0, YB]].concat(tp).concat([[X1, YB]])) + "Z", "class": "f-v", "fill-opacity": 0.13 }, g);
      curve(narrow, "s-v", 1.6, { "stroke-dasharray": "5 4" }, d);
      curve(wide, "s-v", 1.6, { "stroke-dasharray": "2 4" }, d);
      curve(total, "s-v", 2.6, null, d);
      if (!logScale && total(0, d) > PMAXLIN) text(g, X0 + 6, YT + 22, "↑ " + total(0, d).toFixed(2) + " at r = 0", "t-v", 12);
      // the cumulative distribution and its radii
      var cp = [];
      for (k = 0; k <= 480; k++) { rr = RMAX * k / 480; cp.push([X(rr), YC(cdf(rr, d))]); }
      line(g, B.path(cp), "s-v nf", 2.2);
      var radii = [[0.5, "50%"], [0.9, "90%"], [0.99, "99%"]].map(function (q) { return [invCdf(q[0], d), q[1], q[0]]; });
      radii.forEach(function (q) {
        if (q[0] <= RMAX) {
          line(g, "M" + X(q[0]).toFixed(1) + " " + CB + "V" + YC(q[2]).toFixed(1), "ax", 1, { "stroke-dasharray": "3 3" });
          text(g, X(q[0]) + 4, CB - 6, q[1], "t-m", 12);
        } else {
          text(g, X1 - 2, CB - 6, q[1] + " at " + q[0].toFixed(1) + " →", "t-m", 12, "end");
        }
      });
      // the samples
      var rnd = B.rng(seed);
      var shift = rnd(), rot = 2 * Math.PI * rnd();
      var samples = [];
      for (var i = 0; i < N; i++) {
        var rs, th, which;
        if (sampler === "mix") {
          var u1 = rnd(), u2 = rnd();
          which = u1 < 0.25;
          rs = which ? -d * Math.log(1 - u2) : -3 * d * Math.log(1 - u2);
          th = 2 * Math.PI * rnd();
        } else {
          var u = ((i + 0.5) / N + shift) % 1;
          rs = invCdf(u, d);
          th = rot + i * GOLDEN;
          which = false;
        }
        samples.push([rs, th, which]);
      }
      var Ps = samples.map(function (s) { return cdf(s[0], d); }).sort(function (a, b) { return a - b; });
      var gap = Ps[0];
      for (i = 1; i < N; i++) gap = Math.max(gap, Ps[i] - Ps[i - 1]);
      gap = Math.max(gap, 1 - Ps[N - 1]);
      samples.forEach(function (s) {
        if (s[0] <= RMAX) {
          line(g, "M" + X(s[0]).toFixed(1) + " " + (YB + 1) + "V" + (YB - (s[2] ? 13 : 8)), "s-v", s[2] ? 1.8 : 1.3);
          B.svg("circle", { cx: X(s[0]).toFixed(1), cy: YC(cdf(s[0], d)).toFixed(1), r: 2.2, "class": "f-v" }, g);
        }
      });
      // the disk, seen from above
      text(g, CX, 34, "the 64 exits, seen from above", "t-m", 13, "middle");
      B.svg("circle", { cx: CX, cy: CY, r: RD, "class": "f-r", "fill-opacity": 0.07 }, g);
      B.svg("circle", { cx: CX, cy: CY, r: RD, "class": "ax", "stroke-width": 1, fill: "none" }, g);
      radii.forEach(function (q) {
        if (q[0] < RDISK) B.svg("circle", { cx: CX, cy: CY, r: (RD * q[0] / RDISK).toFixed(1), "class": "ax", "stroke-width": 1,
          fill: "none", "stroke-dasharray": "3 3" }, g);
      });
      var outside = 0;
      samples.forEach(function (s) {
        if (s[0] > RDISK) { outside++; return; }
        var px = CX + RD * s[0] / RDISK * Math.cos(s[1]), py = CY + RD * s[0] / RDISK * Math.sin(s[1]);
        B.svg("circle", { cx: px.toFixed(1), cy: py.toFixed(1), r: 2.6, "class": "f-v" }, g);
      });
      B.svg("circle", { cx: CX, cy: CY, r: 3.5, "class": "f-w" }, g);
      line(g, "M" + (CX - RD) + " " + (CY + RD + 16) + "H" + (CX - RD + RD / RDISK), "s-w", 2);
      label(g, CX - RD + RD / RDISK + 6, CY + RD + 20, ["ℓ", { m: true }], { "font-size": 13, "class": "t-m" });
      text(g, CX + RD, CY + RD + 20, outside ? outside + " beyond 8ℓ" : "all within 8ℓ", "t-m", 12, "end");
      // legend
      line(g, "M318 52H346", "s-v", 2.6);
      label(g, 352, 57, ["the profile, 2π", ["r", { m: true }], " ", ["R", { m: true }], "(", ["r", { m: true }], ") / ", ["A", { m: true }]],
        { "font-size": 13 });
      line(g, "M318 72H346", "s-v", 1.6, { "stroke-dasharray": "5 4" });
      label(g, 352, 77, ["¼ of it, width ", ["d", { m: true }]], { "font-size": 13 });
      line(g, "M318 92H346", "s-v", 1.6, { "stroke-dasharray": "2 4" });
      label(g, 352, 97, ["¾ of it, width 3", ["d", { m: true }]], { "font-size": 13 });

      read.innerHTML = "Albedo " + A.toFixed(2) + ": κ = <b>" + kap.toFixed(3) + "</b>, d = ℓ/κ = <b>" + d.toFixed(3) +
        "</b> ℓ. Half the light leaves within <b>" + radii[0][0].toFixed(2) + "</b> ℓ, 90% within <b>" +
        radii[1][0].toFixed(2) + "</b> ℓ, 99% within <b>" + radii[2][0].toFixed(1) + "</b> ℓ. " +
        (sampler === "mix" ? "Picking an exponential, the 64 values of P(r) leave a largest gap of <b>" :
          "Inverting P at evenly spaced numbers, the largest gap in P(r) is <b>") + gap.toFixed(3) +
        "</b> (even spacing is 1/64 = 0.016).";
    }

    bLin.addEventListener("click", function () { logScale = false; press([bLin, bLog], bLin); draw(); });
    bLog.addEventListener("click", function () { logScale = true; press([bLin, bLog], bLog); draw(); });
    bMix.addEventListener("click", function () { sampler = "mix"; press([bMix, bInv], bMix); draw(); });
    bInv.addEventListener("click", function () { sampler = "inv"; press([bMix, bInv], bInv); draw(); });
    bNew.addEventListener("click", function () { seed = (seed * 1103515245 + 12345) >>> 0; draw(); });
    aIn.addEventListener("input", draw);
    draw();
  })();

  /* ---------------------------------------------------------------- figure 7.5 */
  (function () {
    var fig = document.getElementById("fig-7-5");
    if (!fig || !document.createElement("canvas").getContext) return;
    var svg = fig.querySelector("svg");
    var g = B.svg("g", {}, svg);
    var read = fig.querySelector(".readout");
    var buttons = Array.prototype.slice.call(fig.querySelectorAll("button[data-mode]"));

    var DR = 7;                          // red's width d, in drawing units
    var WIDTH = [DR, DR / 2, DR / 4];    // OpenPBR's default radius scale, 1 : 0.5 : 0.25
    var ALB = [0.8, 0.5, 0.4];           // a skin-like albedo, post-scatter
    var PW = 230, PH = 150, PY = 40, PXS = [20, 265, 510], SC = 2;
    var H = 0.125, UMAX = 140, NT = Math.round(UMAX / H);
    var SPOT = 600;

    // The edge-spread function: the share of the 2D profile beyond a line at distance u >= 0, by integrating in polar
    // coordinates, ESF(u) = (1 / 4 pi d) int_u^inf (e^{-r/d} + e^{-r/3d}) arccos(u/r) dr, with r = u + t^2.
    function esfTable(d) {
      var tab = new Float64Array(NT + 1), M = 240, T = Math.sqrt(60 * d);
      var last = Math.min(NT, Math.round(26 * d / H));   // beyond 26 widths the share is below 1e-4: left at 0
      for (var j = 0; j <= last; j++) {
        var u = j * H, s = 0;
        for (var k = 0; k <= M; k++) {
          var t = T * k / M, r = u + t * t;
          var f = (Math.exp(-r / d) + Math.exp(-r / (3 * d))) * (u > 0 ? Math.acos(u / r) : Math.PI / 2) * 2 * t;
          s += f * (k === 0 || k === M ? 1 : (k % 2 ? 4 : 2));
        }
        tab[j] = s * (T / M) / 3 / (4 * Math.PI * d);
      }
      return tab;
    }
    function lookup(tab, u) {           // ESF at any u, by symmetry ESF(-u) = 1 - ESF(u)
      var a = Math.abs(u) / H, j = Math.floor(a);
      var v = j >= NT ? 0 : tab[j] + (tab[j + 1] - tab[j]) * (a - j);
      return u >= 0 ? v : 1 - v;
    }
    // Phi(u) = P(U < u) for the marginal U of the profile
    function Phi(tab, u) { return 1 - lookup(tab, u); }
    // the CDF of (U1 + U2) / sqrt 2, the marginal of two 1D passes on the diagonal, by convolving cell masses
    function diagTable(tab, d) {
      var reach = Math.min(130, 26 * d);
      var h2 = 0.25, J = Math.round(reach / h2), mass = [], pos = [];
      for (var j = -J; j <= J; j++) {
        var a = j * h2;
        mass.push(Phi(tab, a + h2 / 2) - Phi(tab, a - h2 / 2));
        pos.push(a);
      }
      var out = new Float64Array(NT + 1), last = Math.min(NT, Math.round(reach / H));
      for (var i = 0; i <= NT; i++) {
        if (i > last) { out[i] = 1; continue; }
        var v = i * H, s = 0;
        for (var k = 0; k < mass.length; k++) s += mass[k] * Phi(tab, Math.SQRT2 * v - pos[k]);
        out[i] = s;                      // P(V < v) for v >= 0
      }
      return function (v) {
        var a = Math.abs(v) / H, j = Math.floor(a);
        var p = j >= NT ? 1 : out[j] + (out[j + 1] - out[j]) * (a - j);
        return v >= 0 ? p : 1 - p;
      };
    }
    function profile2d(r, d) { r = Math.max(r, 0.35); return (Math.exp(-r / d) + Math.exp(-r / (3 * d))) / (8 * Math.PI * d * r); }
    function cellMarginal(tab, v) { var c = 0.25; return (Phi(tab, Math.abs(v) + c) - Phi(tab, Math.abs(v) - c)) / (2 * c); }

    var tabs, diag;                      // computed when the figure comes near the screen

    // irradiance under the surface, per channel, at a point of panel p, for a mode
    function value(p, mode, c, x, y) {
      var tab = tabs[c];
      if (p === 0) return Phi(tab, -x);                       // lit for x < 0; exact for both blurs
      if (p === 1) {
        var s = (x + y) / Math.SQRT2;                          // lit on the upper left
        return mode === "exact" ? Phi(tab, -s) : diag[c](-s);
      }
      if (mode === "exact") return SPOT * profile2d(Math.sqrt(x * x + y * y), WIDTH[c]);
      return SPOT * cellMarginal(tab, x) * cellMarginal(tab, y);
    }
    function srgb(v) {
      v = Math.max(0, Math.min(1, v));
      return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
    }
    function render(p, mode) {
      var cv = document.createElement("canvas");
      cv.width = PW * SC; cv.height = PH * SC;
      var ctx = cv.getContext("2d");
      var img = ctx.createImageData(cv.width, cv.height), px = img.data;
      for (var j = 0; j < cv.height; j++) {
        for (var i = 0; i < cv.width; i++) {
          var x = (i + 0.5) / SC - PW / 2, y = (j + 0.5) / SC - PH / 2, o = 4 * (j * cv.width + i);
          if (mode === "diff") {
            var m = 0;
            for (var c = 0; c < 3; c++) m = Math.max(m, Math.abs(value(p, "sep", c, x, y) - value(p, "exact", c, x, y)));
            var k = Math.min(1, 10 * m);
            px[o] = Math.round(28 + (244 - 28) * k); px[o + 1] = Math.round(34 + (162 - 34) * k); px[o + 2] = Math.round(48 + (97 - 48) * k);
          } else {
            for (c = 0; c < 3; c++) px[o + c] = srgb(ALB[c] * value(p, mode, c, x, y));
          }
          px[o + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      return cv.toDataURL("image/png");
    }
    var cache = {};
    var images = PXS.map(function (x0) {
      return B.svg("image", { x: x0, y: PY, width: PW, height: PH, preserveAspectRatio: "none" }, g);
    });
    ["an edge along the axis", "an edge on the diagonal", "a spot of light in shadow"].forEach(function (s, i) {
      text(g, PXS[i] + PW / 2, PY - 10, s, "t-m", 13, "middle");
      B.svg("rect", { x: PXS[i], y: PY, width: PW, height: PH, fill: "none", "class": "ax", "stroke-width": 1 }, g);
    });
    // the plot across the first edge
    var X0 = 70, X1 = 700, YT = 238, YB = 380, SPAN = 8;
    function X(u) { return X0 + (X1 - X0) * (u + SPAN) / (2 * SPAN); }
    function Y(v) { return YB - (YB - YT) * v; }
    line(g, "M" + X0 + " " + YB + "H" + X1 + "M" + X0 + " " + YB + "V" + (YT - 6), "ax", 1.2);
    line(g, "M" + X0 + " " + Y(1) + "H" + X1, "grid", 1);
    line(g, "M" + X0 + " " + Y(0.5) + "H" + X1, "grid", 1);
    text(g, X0 - 6, Y(1) + 4, "1", "t-m", 12, "end");
    text(g, X0 - 6, Y(0.5) + 4, "0.5", "t-m", 12, "end");
    text(g, X0 - 6, YB + 4, "0", "t-m", 12, "end");
    for (var u = -SPAN; u <= SPAN; u += 2) {
      line(g, "M" + X(u) + " " + YB + "V" + (YB + 5), "ax", 1);
      text(g, X(u), YB + 19, String(u), "t-m", 12, "middle");
    }
    label(g, X1, YB + 38, ["across the first edge, in red's widths ", ["d", { m: true }], " (lit on the left)"],
      { "font-size": 13, "class": "t-m", "text-anchor": "end" });
    text(g, X0 + 8, YT - 8, "light under the surface, each channel blurred by its own profile", "t-m", 13);
    line(g, "M" + X0 + " " + Y(1) + "H" + X(0) + "V" + Y(0) + "H" + X1, "ax", 1.2, { "stroke-dasharray": "4 4", fill: "none" });
    ["red", "green", "blue"].forEach(function (nm, c) {
      var y = Y(0.84 - 0.13 * c);
      line(g, "M" + X(3.2) + " " + y.toFixed(1) + "H" + X(4.2), ["s-r", "s-g", "s-b"][c], 2.4);
      text(g, X(4.4), y + 4, nm + ", width " + ["d", "d/2", "d/4"][c], ["t-r", "t-g", "t-b"][c], 13);
    });

    var mode = "exact", started = false;
    function start() {
      if (started) return;
      started = true;
      tabs = WIDTH.map(esfTable);
      diag = tabs.map(function (t, c) { return diagTable(t, WIDTH[c]); });
      ["s-r", "s-g", "s-b"].forEach(function (cls, c) {
        var pts = [];
        for (var k = 0; k <= 400; k++) {
          var uu = -SPAN + 2 * SPAN * k / 400;
          pts.push([X(uu), Y(Phi(tabs[c], -uu * DR))]);
        }
        line(g, B.path(pts), cls + " nf", 2.4);
      });
      // the edge along the axis is the same function either way; the diagonal edge depends only on the distance to it
      var maxDiag = 0;
      for (var c = 0; c < 3; c++) {
        for (var s = -150; s <= 150; s += 0.25) maxDiag = Math.max(maxDiag, Math.abs(Phi(tabs[c], -s) - diag[c](-s)));
      }
      var red1 = Phi(tabs[0], -DR), grn1 = Phi(tabs[1], -DR), blu1 = Phi(tabs[2], -DR);
      // around the spot, two red widths out on a diagonal: two passes against the 2D profile, red channel
      var q = 2 * DR / Math.SQRT2;
      var diagRatio = cellMarginal(tabs[0], q) * cellMarginal(tabs[0], q) / profile2d(2 * DR, DR);
      read.innerHTML = "One red width into the shadow, the light under the surface is <b>" + red1.toFixed(2) +
        "</b> in red, <b>" + grn1.toFixed(2) + "</b> in green and <b>" + blu1.toFixed(3) + "</b> in blue. " +
        "Two 1D passes against the 2D profile: no difference at all at the edge along the axis, at most <b>" +
        maxDiag.toFixed(3) + "</b> of the lit level at the diagonal edge; around the spot, two red widths out on a " +
        "diagonal, they give <b>" + diagRatio.toFixed(2) + "</b> times the 2D profile's red light, and far more along " +
        "the axes, where the cross runs.";
    }
    function show(m) {
      mode = m;
      start();
      if (!cache[mode]) cache[mode] = [0, 1, 2].map(function (p) { return render(p, mode); });
      images.forEach(function (im, i) { im.setAttribute("href", cache[mode][i]); });
      press(buttons, buttons.filter(function (x) { return x.getAttribute("data-mode") === mode; })[0]);
    }
    buttons.forEach(function (b) { b.addEventListener("click", function () { show(b.getAttribute("data-mode")); }); });
    // the tables and images take a moment: build them only when the figure comes near the screen
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (es) {
        if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); setTimeout(function () { show(mode); }, 0); }
      }, { rootMargin: "800px 0px" });
      io.observe(fig);
    } else {
      setTimeout(function () { show(mode); }, 0);
    }
  })();

  /* ---------------------------------------------------------------- figure 7.7 */
  (function () {
    var fig = document.getElementById("fig-7-7");
    if (!fig) return;
    var svg = fig.querySelector("svg");
    var aIn = fig.querySelector("#a77"), aOut = fig.querySelector("#a77o");
    var gIn = fig.querySelector("#g77"), gOut = fig.querySelector("#g77o");
    var bIso = fig.querySelector("#b77iso"), bG = fig.querySelector("#b77g"), bNew = fig.querySelector("#b77new");
    var read = fig.querySelector(".readout");
    var gAware = true, seed = 77;

    var SX = 380, SY = 48, S = 20, CLIPB = 206;
    var X0 = 70, X1 = 700, YT = 252, YB = 392, RMAX = 10, NB = 50, YMAX = 0.6, NMAX = 200000, NPATH = 14;
    var defs = B.svg("defs", {}, svg);
    var clip = B.svg("clipPath", { id: "c77" }, defs);
    B.svg("rect", { x: 30, y: SY - 2, width: 700, height: CLIPB - SY + 2 }, clip);
    var still = B.svg("g", {}, svg), paths = B.svg("g", { "clip-path": "url(#c77)" }, svg), hist = B.svg("g", {}, svg);

    function X(r) { return X0 + (X1 - X0) * r / RMAX; }
    function Y(v) { return YB - (YB - YT) * Math.min(v, YMAX) / YMAX; }
    // the fixed parts
    B.svg("rect", { x: 30, y: SY, width: 700, height: CLIPB - SY, "class": "f-r", "fill-opacity": 0.07 }, still);
    line(still, "M30 " + SY + "H730", "surf", 1.6);
    text(still, 34, 30, "the first walks, in cross-section", "t-m", 13);
    line(still, "M" + (726 - S) + " 26H726M" + (726 - S) + " 22V30M726 22V30", "s-w", 1.4);
    label(still, 720 - S, 30, [["ℓ", { m: true }], "′"], { "font-size": 13, "class": "t-m", "text-anchor": "end" });
    line(still, "M" + X0 + " " + YB + "H" + X1 + "M" + X0 + " " + YB + "V" + (YT - 6), "ax", 1.2);
    for (var v = 0.2; v <= YMAX + 1e-9; v += 0.2) {
      line(still, "M" + X0 + " " + Y(v).toFixed(1) + "H" + X1, "grid", 1);
      text(still, X0 - 6, Y(v) + 4, v.toFixed(1), "t-m", 12, "end");
    }
    text(still, X0 - 6, YB + 4, "0", "t-m", 12, "end");
    for (var r = 0; r <= RMAX; r += 2) {
      line(still, "M" + X(r) + " " + YB + "V" + (YB + 5), "ax", 1);
      text(still, X(r), YB + 19, String(r), "t-m", 12, "middle");
    }
    label(still, X1, YB + 38, ["exit distance ", ["r", { m: true }], ", in transport mean free paths ", ["ℓ", { m: true }], "′"],
      { "font-size": 13, "class": "t-m", "text-anchor": "end" });
    label(still, X0 + 8, YT - 10, ["light leaving per unit distance, 2π", ["r", { m: true }], " ", ["R", { m: true }], "(", ["r", { m: true }], ")"],
      { "font-size": 13, "class": "t-m" });
    B.svg("rect", { x: 452, y: 262, width: 22, height: 10, "class": "f-v", "fill-opacity": 0.55 }, still);
    text(still, 480, 271, "where the walks left", null, 13);
    line(still, "M452 287H474", "s-p", 2.4);
    text(still, 480, 292, "Burley's profile, diffuse entry", null, 13);
    line(still, "M452 307H474", "s-w", 1.8, { "stroke-dasharray": "6 4" });
    text(still, 480, 312, "the dipole (7.7)", null, 13);

    var state, drawnPaths = 0;
    function vdhInv(A, g, aware) {
      var s = 4.09712 + 4.20863 * A - Math.sqrt(9.59217 + 41.6808 * A + 17.7126 * A * A);
      return aware ? (1 - s * s) / (1 - g * s * s) : 1 - s * s;
    }
    function vdh(alpha, g) {
      var s = Math.sqrt((1 - alpha) / (1 - g * alpha));
      return (1 - s) * (1 - 0.139 * s) / (1 + 1.17 * s);
    }
    function reset() {
      var A = parseFloat(aIn.value), g = parseFloat(gIn.value);
      aOut.textContent = A.toFixed(2);
      gOut.textContent = g.toFixed(2);
      var alpha = vdhInv(A, g, gAware);
      state = { A: A, g: g, alpha: alpha, st: 1 - g * alpha, n: 0, out: 0, events: 0, bins: new Float64Array(NB),
        rnd: B.rng(seed), paths: [] };
      B.clear(paths);
      drawnPaths = 0;
      drawCurves();
      kick();
    }
    // one walk: sigma_t = 1, entering with a cosine-distributed direction, an index-matched boundary at z = 0
    function walk(st, keep) {
      var rnd = st.rnd, g = st.g, alpha = st.alpha;
      var u1 = rnd(), u2 = rnd();
      var ct = Math.sqrt(u1), sn = Math.sqrt(1 - u1), ph = 2 * Math.PI * u2;
      var dx = sn * Math.cos(ph), dy = sn * Math.sin(ph), dz = ct;
      var x = 0, y = 0, z = 0, ev = 0, pts = keep ? [[0, 0]] : null;
      for (;;) {
        var t = -Math.log(1 - rnd());
        var nz = z + t * dz;
        if (nz <= 0) {
          var tb = -z / dz, ex = x + tb * dx, ey = y + tb * dy;
          if (keep) pts.push([ex, 0]);
          st.out++;
          var rr = Math.sqrt(ex * ex + ey * ey) * st.st;
          var b = Math.floor(rr / RMAX * NB);
          if (b < NB) st.bins[b]++;
          break;
        }
        x += t * dx; y += t * dy; z = nz; ev++;
        if (keep) pts.push([x, z]);
        if (rnd() > alpha || ev > 20000) { if (keep) pts.absorbed = true; break; }
        // scatter with Henyey-Greenstein about the current direction
        var c;
        if (Math.abs(g) < 1e-4) c = 1 - 2 * rnd();
        else { var q = (1 - g * g) / (1 - g + 2 * g * rnd()); c = (1 + g * g - q * q) / (2 * g); }
        c = Math.max(-1, Math.min(1, c));
        var s = Math.sqrt(1 - c * c), f = 2 * Math.PI * rnd(), cf = Math.cos(f) * s, sf = Math.sin(f) * s;
        var sg = dz >= 0 ? 1 : -1, a = -1 / (sg + dz), bb = dx * dy * a;
        var t1x = 1 + sg * dx * dx * a, t1y = sg * bb, t1z = -sg * dx;
        var t2x = bb, t2y = sg + dy * dy * a, t2z = -dy;
        var nx = cf * t1x + sf * t2x + c * dx, ny = cf * t1y + sf * t2y + c * dy, nzz = cf * t1z + sf * t2z + c * dz;
        dx = nx; dy = ny; dz = nzz;
      }
      st.n++;
      st.events += ev;
      if (keep) st.paths.push(pts);
    }
    function ringBurley(rr, A, kap) {
      var d = 1 / kap;
      return A * (0.25 * Math.exp(-rr / d) / d + 0.75 * Math.exp(-rr / (3 * d)) / (3 * d));
    }
    function ringDipole(rr, ap) {
      var sig = Math.sqrt(3 * (1 - ap)), zr = 1, zv = 1 + 4 / 3;
      var pr = Math.sqrt(rr * rr + zr * zr), pv = Math.sqrt(rr * rr + zv * zv);
      var R = ap / (4 * Math.PI) * (zr * (1 + sig * pr) * Math.exp(-sig * pr) / (pr * pr * pr) +
        zv * (1 + sig * pv) * Math.exp(-sig * pv) / (pv * pv * pv));
      return 2 * Math.PI * rr * R;
    }
    var curves = B.svg("g", {}, svg);
    function drawCurves() {
      B.clear(curves);
      var st = state, ap = (1 - st.g) * st.alpha / (1 - st.g * st.alpha), kap = kappaDiffuse(st.A);
      var pb = [], pd = [];
      for (var k = 0; k <= 400; k++) {
        var rr = RMAX * k / 400;
        pb.push([X(rr), Y(ringBurley(rr, st.A, kap))]);
        pd.push([X(rr), Y(ringDipole(Math.max(rr, 1e-6), ap))]);
      }
      line(curves, B.path(pd), "s-w nf", 1.8, { "stroke-dasharray": "6 4" });
      line(curves, B.path(pb), "s-p nf", 2.4);
    }
    function drawHist() {
      B.clear(hist);
      var st = state, w = RMAX / NB;
      if (!st.n) return;
      for (var b = 0; b < NB; b++) {
        var dens = st.bins[b] / (st.n * w);
        var y = Y(dens);
        B.svg("rect", { x: X(b * w).toFixed(1), y: y.toFixed(1), width: ((X1 - X0) / NB - 1).toFixed(1),
          height: Math.max(0, YB - y).toFixed(1), "class": "f-v", "fill-opacity": 0.55 }, hist);
      }
      hist.parentNode.appendChild(curves);
    }
    function drawPaths() {
      B.clear(paths);
      state.paths.forEach(function (pts) {
        var pp = pts.map(function (p) { return [SX + S * p[0] * state.st, SY + S * p[1] * state.st]; });
        line(paths, B.path(pp), "s-v nf", 1.1, { opacity: 0.75 });
        var e = pp[pp.length - 1];
        B.svg("circle", { cx: e[0].toFixed(1), cy: e[1].toFixed(1), r: 2.8, "class": pts.absorbed ? "f-o" : "f-w" }, paths);
      });
      B.svg("circle", { cx: SX, cy: SY, r: 4, "class": "f-y" }, paths);
    }
    function report() {
      var st = state, A = st.n ? st.out / st.n : 0, se = st.n ? Math.sqrt(A * (1 - A) / st.n) : 0;
      var pred = vdh(st.alpha, st.g);
      read.innerHTML = "Asked for A = " + st.A.toFixed(2) + (st.g > 0 ? ", g = " + st.g.toFixed(2) : "") + ": the " +
        (gAware ? "inversion with g" : "isotropic inversion") + " gives α = <b>" + st.alpha.toFixed(5) + "</b>, for which (7.15) " +
        "predicts <b>" + pred.toFixed(3) + "</b>. After <b>" + st.n.toLocaleString("en-US") + "</b> walks the colour that came out is <b>" +
        A.toFixed(3) + "</b> ± " + (2 * se).toFixed(3) + ", with <b>" + (st.n ? st.events / st.n : 0).toFixed(1) +
        "</b> scatterings per walk on average.";
    }
    var running = false, visible = true;
    function frame() {
      var st = state, t0 = performance.now();
      while (st.n < NMAX && performance.now() - t0 < 10) {
        for (var k = 0; k < 64 && st.n < NMAX; k++) walk(st, st.paths.length < NPATH);
      }
      if (st.paths.length !== drawnPaths) { drawPaths(); drawnPaths = st.paths.length; }
      drawHist();
      report();
      if (st.n < NMAX && visible) requestAnimationFrame(frame);
      else running = false;
    }
    function kick() {
      if (running || !visible) return;
      running = true;
      requestAnimationFrame(frame);
    }
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) {
        es.forEach(function (e) { visible = e.isIntersecting; });
        if (visible) kick();
      }).observe(fig);
    }
    aIn.addEventListener("input", reset);
    gIn.addEventListener("input", reset);
    bIso.addEventListener("click", function () { gAware = false; press([bIso, bG], bIso); reset(); });
    bG.addEventListener("click", function () { gAware = true; press([bIso, bG], bG); reset(); });
    bNew.addEventListener("click", function () { seed = (seed * 1103515245 + 12345) >>> 0; reset(); });
    reset();
  })();

  /* ---------------------------------------------------------------- figure 7.8 */
  (function () {
    var fig = document.getElementById("fig-7-8");
    if (!fig) return;
    var svg = fig.querySelector("svg");
    var g = B.svg("g", {}, svg);
    var kIn = fig.querySelector("#k78"), kOut = fig.querySelector("#k78o");
    var buttons = Array.prototype.slice.call(fig.querySelectorAll("button[data-from]"));
    var read = fig.querySelector(".readout");
    var from = "mix";
    var CL = ["s-r", "s-g", "s-b"], TX = ["t-r", "t-g", "t-b"], NAME = ["red", "green", "blue"];
    var TMAX = 4, LX0 = 60, LX1 = 350, RX0 = 440, RX1 = 730, YT = 40, YB = 270, WMAX = 6;

    function draw() {
      var k = parseFloat(kIn.value);
      kOut.textContent = k.toFixed(1) + " : 1";
      var sig = [1, Math.sqrt(k), k];
      var P = [1 / 3, 1 / 3, 1 / 3];
      function p(c, t) { return sig[c] * Math.exp(-sig[c] * t); }
      function q(t) {
        if (from === "b") return p(2, t);
        if (from === "r") return p(0, t);
        return P[0] * p(0, t) + P[1] * p(1, t) + P[2] * p(2, t);
      }
      B.clear(g);
      function LX(t) { return LX0 + (LX1 - LX0) * t / TMAX; }
      function RX(t) { return RX0 + (RX1 - RX0) * t / TMAX; }
      function LY(v) { return YB - (YB - YT) * v / k; }
      function RY(v) { return YB - (YB - YT) * Math.min(v, WMAX) / WMAX; }
      [[LX0, LX1], [RX0, RX1]].forEach(function (a) {
        line(g, "M" + a[0] + " " + YB + "H" + a[1] + "M" + a[0] + " " + YB + "V" + (YT - 6), "ax", 1.2);
        for (var t = 0; t <= TMAX; t++) {
          var xx = a[0] + (a[1] - a[0]) * t / TMAX;
          line(g, "M" + xx + " " + YB + "V" + (YB + 5), "ax", 1);
          text(g, xx, YB + 19, String(t), "t-m", 12, "middle");
        }
      });
      label(g, LX1, YB + 38, ["distance ", ["t", { m: true }], ", in red's mean free paths"], { "font-size": 13, "class": "t-m", "text-anchor": "end" });
      label(g, RX1, YB + 38, ["distance drawn, ", ["t", { m: true }]], { "font-size": 13, "class": "t-m", "text-anchor": "end" });
      text(g, LX0 + 6, YT - 14, "free-flight densities", "t-m", 13);
      text(g, RX0 + 6, YT - 14, "weight on each channel's throughput", "t-m", 13);
      [1, 3, 6].forEach(function (v) {
        line(g, "M" + RX0 + " " + RY(v).toFixed(1) + "H" + RX1, "grid", 1);
        text(g, RX0 - 6, RY(v) + 4, String(v), "t-m", 12, "end");
      });
      text(g, RX0 - 6, YB + 4, "0", "t-m", 12, "end");
      if (from === "mix") {
        line(g, "M" + RX0 + " " + RY(3).toFixed(1) + "H" + RX1, "s-v", 1.2, { "stroke-dasharray": "5 4" });
        label(g, RX1 - 4, RY(3) - 6, ["bound 1/", ["P", { m: true }], ["k", { sub: true, m: true }], " = 3"], { "font-size": 12, "class": "t-v", "text-anchor": "end" });
      }
      var N = 300, c, j, t, pts;
      for (c = 0; c < 3; c++) {
        pts = [];
        for (j = 0; j <= N; j++) { t = TMAX * j / N; pts.push([LX(t), LY(p(c, t))]); }
        line(g, B.path(pts), CL[c] + " nf", 2);
      }
      pts = [];
      for (j = 0; j <= N; j++) { t = TMAX * j / N; pts.push([LX(t), LY(q(t))]); }
      line(g, B.path(pts), "s-v nf", 3, { opacity: 0.9, "stroke-dasharray": from === "mix" ? "none" : "7 4" });
      text(g, LX1 - 4, YT + 4, from === "mix" ? "drawn from: the mixture" : "drawn from: " + (from === "b" ? "blue" : "red"), "t-v", 13, "end");
      var over = [];
      for (c = 0; c < 3; c++) {
        pts = [];
        var off = false;
        for (j = 0; j <= N; j++) {
          t = TMAX * j / N;
          var w = p(c, t) / q(t);
          if (w > WMAX) { off = true; pts.push([RX(t), RY(WMAX)]); break; }
          pts.push([RX(t), RY(w)]);
        }
        line(g, B.path(pts), CL[c] + " nf", 2.2);
        if (off) over.push(c);
      }
      over.forEach(function (c2, i) { text(g, RX1 - 4, YT + 12 + 16 * i, NAME[c2] + " → ∞", TX[c2], 13, "end"); });
      // the exact supremum and variance of each channel's weight
      function stats(c2) {
        if (from !== "mix") {
          var s = from === "b" ? sig[2] : sig[0];
          var sup = sig[c2] >= s ? sig[c2] / s : Infinity;
          var m2 = 2 * sig[c2] > s ? sig[c2] * sig[c2] / (s * (2 * sig[c2] - s)) : Infinity;
          return [sup, m2 - 1];
        }
        var T = 80, M = 40000, sum = 0, best = 0;
        for (var i = 0; i <= M; i++) {
          var tt = T * i / M, qq = q(tt), pp = p(c2, tt);
          if (qq <= 0) continue;
          best = Math.max(best, pp / qq);
          sum += pp * pp / qq * (i === 0 || i === M ? 0.5 : 1);
        }
        return [best, sum * T / M - 1];
      }
      var rows = [0, 1, 2].map(function (c2) {
        var st = stats(c2);
        var f = function (v) { return isFinite(v) ? v.toFixed(2) : "∞"; };
        return NAME[c2] + ": largest weight <b>" + f(st[0]) + "</b>, variance <b>" + f(st[1]) + "</b>";
      });
      read.innerHTML = "Mean free paths red : green : blue = " + k.toFixed(1) + " : " + Math.sqrt(k).toFixed(2) + " : 1. " +
        rows.join("; ") + ".";
    }
    buttons.forEach(function (b) {
      b.addEventListener("click", function () { from = b.getAttribute("data-from"); press(buttons, b); draw(); });
    });
    kIn.addEventListener("input", draw);
    draw();
  })();

  /* ---------------------------------------------------------------- figure 7.9 */
  (function () {
    var fig = document.getElementById("fig-7-9");
    if (!fig) return;
    var svg = fig.querySelector("svg");
    var gIn = fig.querySelector("#g79"), gOut = fig.querySelector("#g79o");
    var read = fig.querySelector(".readout");
    var defs = B.svg("defs", {}, svg);
    var mk = B.svg("marker", { id: "a79y", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 6, markerHeight: 6,
      orient: "auto-start-reverse" }, defs);
    B.svg("path", { d: "M0 0L10 5L0 10z", "class": "f-y" }, mk);
    var g = B.svg("g", {}, svg), still = B.svg("g", {}, svg);   // the lobes under the sheet and the light
    B.svg("rect", { x: 372, y: 14, width: 16, height: 196, "class": "f-w", "fill-opacity": 0.35 }, still);
    line(still, "M214 36L366 117", "s-y", 2.2, { "marker-end": "url(#a79y)" });
    B.svg("circle", { cx: 198, cy: 28, r: 11, "class": "f-y" }, still);
    var D = 170, CY = 120;
    function hgForward(gg) {
      if (Math.abs(gg) < 1e-6) return 0.5;
      return (1 + gg) / (2 * gg) - (1 - gg * gg) / (2 * gg * Math.sqrt(1 + gg * gg));
    }
    function draw(gg) {
      B.clear(g);
      var fr = (1 - gg) / 2, ft = (1 + gg) / 2;
      var rR = D * fr / 2, rT = D * ft / 2;
      B.svg("circle", { cx: (372 - rR).toFixed(1), cy: CY, r: rR.toFixed(1), "class": "s-b f-b", "stroke-width": 2, "fill-opacity": 0.25 }, g);
      B.svg("circle", { cx: (388 + rT).toFixed(1), cy: CY, r: rT.toFixed(1), "class": "s-b f-b", "stroke-width": 2, "fill-opacity": 0.25 }, g);
      label(g, 160, 150, ["reflected, ", ["C", { m: true }], "(1 − ", ["g", { m: true }], ")/2"], { "font-size": 15, "text-anchor": "end" });
      text(g, 160, 170, fr.toFixed(3), "t-b", 15, "end");
      label(g, 600, 150, ["transmitted, ", ["C", { m: true }], "(1 + ", ["g", { m: true }], ")/2"], { "font-size": 15 });
      text(g, 600, 170, ft.toFixed(3), "t-b", 15);
      // bars: OpenPBR's split against one Henyey-Greenstein scattering
      var hf = hgForward(gg), BX = 220, BW = 360;
      [[230, "OpenPBR", 1 - ft, ft], [262, "one HG scattering", 1 - hf, hf]].forEach(function (row) {
        var y = row[0];
        text(g, BX - 10, y + 13, row[1], "t-m", 13, "end");
        B.svg("rect", { x: BX, y: y, width: (BW * row[2]).toFixed(1), height: 18, "class": "f-b", "fill-opacity": 0.3 }, g);
        B.svg("rect", { x: (BX + BW * row[2]).toFixed(1), y: y, width: (BW * row[3]).toFixed(1), height: 18, "class": "f-b", "fill-opacity": 0.7 }, g);
        text(g, BX + BW + 10, y + 13, "forward " + row[3].toFixed(3), "t-m", 13);
      });
      line(g, "M" + (BX + BW / 2) + " 224V286", "ax", 1, { "stroke-dasharray": "3 3" });
      read.innerHTML = "g = " + gg.toFixed(2).replace("-", "−") + ": OpenPBR reflects <b>" + fr.toFixed(3) +
        "</b> and transmits <b>" + ft.toFixed(3) + "</b> of a white sheet's light; one Henyey–Greenstein scattering " +
        "sends <b>" + hf.toFixed(3) + "</b> forward. The two agree only at g = 0 and in the limits g → ±1.";
    }
    B.range(gIn, gOut, function (v) { return v.toFixed(2).replace("-", "−"); }, draw);
  })();
})();
