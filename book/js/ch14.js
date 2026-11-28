/* Chapter 14's figures. One library of display operators, each from its published formula (GT7 after the reference
   sample of Yasutomi, Suzuki and Uchimura 2025; Hable after his 2010 blog post; Narkowicz's and Hill's ACES fits;
   Khronos PBR Neutral after its specification; AgX in the form three.js publishes), then one function a figure:
   the meter (14.3), adaptation (14.4), the bilateral grid (14.5), bloom (14.6), the tone curves (14.8), colour
   trajectories (14.9), GT7's curve (14.10), dither (14.11) and the stops each curve keeps for highlights (14.12). */
(function () {
  "use strict";
  if (!window.Book) return;
  var B = window.Book;

  // ---- small helpers ---------------------------------------------------------------------------------------------
  function el(tag, attrs, parent) { return B.svg(tag, attrs, parent); }
  function text(parent, x, y, s, attrs) {
    var a = {};
    if (attrs) Object.keys(attrs).forEach(function (k) { a[k] = attrs[k]; });
    a.x = x; a.y = y;
    var t = B.svg("text", a, parent);
    t.textContent = s;
    return t;
  }
  function clamp(v, a, b) { return Math.min(Math.max(v, a), b); }
  function clamp01(v) { return clamp(v, 0, 1); }
  function smooth(x, a, b) {
    if (x < a) return 0;
    if (x > b) return 1;
    var t = (x - a) / (b - a);
    return t * t * (3 - 2 * t);
  }
  function mul(M, c) {
    return [M[0][0] * c[0] + M[0][1] * c[1] + M[0][2] * c[2],
            M[1][0] * c[0] + M[1][1] * c[1] + M[1][2] * c[2],
            M[2][0] * c[0] + M[2][1] * c[1] + M[2][2] * c[2]];
  }
  function lum(c) { return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function enc(v) {
    v = clamp01(v);
    return v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  }
  function css(c) { return "rgb(" + c.map(function (v) { return Math.round(enc(v) * 255); }).join(",") + ")"; }
  function signed(v, d) { return (v > 0.0005 ? "+" : v < -0.0005 ? "−" : "") + Math.abs(v).toFixed(d); }
  function minus(s) { return String(s).replace("-", "−"); }
  // A group of toggle buttons sharing one data attribute: the pressed one is the choice.
  function toggles(root, attr, pick) {
    var all = root.querySelectorAll("button[" + attr + "]");
    Array.prototype.forEach.call(all, function (b) {
      b.addEventListener("click", function () {
        Array.prototype.forEach.call(all, function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
        pick(b.getAttribute(attr));
      });
    });
  }
  function axisLine(g, d, w) { return el("path", { d: d, "class": "ax", "stroke-width": w || 1.2 }, g); }
  function gridLine(g, d, w) { return el("path", { d: d, "class": "grid", "stroke-width": w || 0.8 }, g); }

  // ---- colour spaces ------------------------------------------------------------------------------------------------
  var M709_2020 = [[0.627403896, 0.329283039, 0.043313065],      // ITU-R BT.2087
                   [0.069097289, 0.919540395, 0.011362316],
                   [0.016391439, 0.088013308, 0.895595253]];
  var M2020_709 = [[1.660491, -0.587641, -0.072850],               // its inverse (Report ITU-R BT.2407)
                   [-0.124550, 1.132900, -0.008349],
                   [-0.018151, -0.100579, 1.118730]];
  function xyz(c) {
    return [0.4124564 * c[0] + 0.3575761 * c[1] + 0.1804375 * c[2],
            0.2126729 * c[0] + 0.7151522 * c[1] + 0.0721750 * c[2],
            0.0193339 * c[0] + 0.1191920 * c[1] + 0.9503041 * c[2]];
  }
  function uvOf(c) {                                               // CIE 1976 u'v' of linear Rec.709
    var X = xyz(c), d = X[0] + 15 * X[1] + 3 * X[2];
    return d > 1e-9 ? [4 * X[0] / d, 9 * X[1] / d] : null;
  }
  function uvXY(x, y) { var d = -2 * x + 12 * y + 3; return [4 * x / d, 9 * y / d]; }
  function oklab(c) {                                              // Ottosson 2020
    var l = Math.cbrt(0.4122214708 * c[0] + 0.5363325363 * c[1] + 0.0514459929 * c[2]);
    var m = Math.cbrt(0.2119034982 * c[0] + 0.6806995451 * c[1] + 0.1073969566 * c[2]);
    var s = Math.cbrt(0.0883024619 * c[0] + 0.2817188376 * c[1] + 0.6299787005 * c[2]);
    return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
            1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
            0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
  }
  function fromOklab(L, a, b) {
    var l = L + 0.3963377774 * a + 0.2158037573 * b, m = L - 0.1055613458 * a - 0.0638541728 * b,
        s = L - 0.0894841775 * a - 1.2914855480 * b;
    l = l * l * l; m = m * m * m; s = s * s * s;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
            -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
            -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
  }
  function hsvHue(c) {                                             // the hexcone hue of (14.14), in degrees
    var mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]), d = mx - mn;
    if (d < 1e-6) return null;
    var h;
    if (mx === c[0]) h = ((c[1] - c[2]) / d) % 6;
    else if (mx === c[1]) h = (c[2] - c[0]) / d + 2;
    else h = (c[0] - c[1]) / d + 4;
    h *= 60;
    return h < 0 ? h + 360 : h;
  }

  // ---- the operators: exposed scene-linear Rec.709 (grey 0.18, diffuse white 1) to linear display light ------------
  // GT7 (14.15) to (14.20), as in the reference sample: frame-buffer units of 100 cd/m2, paper white 2.5.
  var GT = { ALPHA: 0.25, MID: 0.538, LIN: 0.444, TOE: 1.28, BLEND: 0.6, F0: 0.98, F1: 1.16, PW: 2.5 };
  var GTK = (GT.LIN - 1) / (GT.ALPHA - 1);
  function gtCurve(x, P) {
    if (x < 0) return 0;
    if (x >= GT.LIN * P) return P * (GT.LIN + GTK) - P * GTK * Math.exp((GT.LIN - x / P) / GTK);
    var w = smooth(x, 0, GT.MID);
    return (1 - w) * GT.MID * Math.pow(x / GT.MID, GT.TOE) + w * x;
  }
  var m1 = 2610 / 16384, m2 = 2523 / 32, c1 = 3424 / 4096, c2 = 2413 / 128, c3 = 2392 / 128;
  function pq(v) {                                                 // (14.18), v in frame-buffer units
    var y = Math.pow(Math.max(v / 100, 0), m1);
    return Math.pow((c1 + c2 * y) / (1 + c3 * y), m2);
  }
  function pqInv(n) {
    n = clamp01(n);
    var p = Math.pow(n, 1 / m2);
    return Math.pow(Math.max(p - c1, 0) / (c2 - c3 * p), 1 / m1) * 100;
  }
  function ictcp(c) {                                              // (14.17), linear Rec.2020
    var L = pq((c[0] * 1688 + c[1] * 2146 + c[2] * 262) / 4096);
    var M = pq((c[0] * 683 + c[1] * 2951 + c[2] * 462) / 4096);
    var S = pq((c[0] * 99 + c[1] * 309 + c[2] * 3688) / 4096);
    return [(L + M) / 2, (6610 * L - 13613 * M + 7003 * S) / 4096, (17933 * L - 17390 * M - 543 * S) / 4096];
  }
  function fromIctcp(i, t, p) {
    var L = pqInv(i + 0.00860904 * t + 0.11103 * p);
    var M = pqInv(i - 0.00860904 * t - 0.11103 * p);
    var S = pqInv(i + 0.560031 * t - 0.320627 * p);
    return [Math.max(3.43661 * L - 2.50645 * M + 0.0698454 * S, 0),
            Math.max(-0.79133 * L + 1.9836 * M - 0.192271 * S, 0),
            Math.max(-0.0259499 * L - 0.0989137 * M + 1.12486 * S, 0)];
  }
  var ipeaks = {};
  function ipeak(P) { if (!(P in ipeaks)) ipeaks[P] = ictcp([P, P, P])[0]; return ipeaks[P]; }
  // Returns linear Rec.709 as a fraction of the display's peak, before the final clip to [0, 1].
  function gt7Raw(c, P) {
    P = P || GT.PW;
    var x = mul(M709_2020, c).map(function (v) { return Math.max(v, 0) * GT.PW; });
    var ucs = ictcp(x);
    var sk = x.map(function (v) { return gtCurve(v, P); });
    var keep = 1 - smooth(ucs[0] / ipeak(P), GT.F0, GT.F1);
    var hue = fromIctcp(ictcp(sk)[0], ucs[1] * keep, ucs[2] * keep);
    var d = [0, 1, 2].map(function (i) { return Math.min((1 - GT.BLEND) * sk[i] + GT.BLEND * hue[i], P) / P; });
    return mul(M2020_709, d);
  }
  function gt7(c, P) { return gt7Raw(c, P).map(clamp01); }
  function clip(c) { return c.map(clamp01); }
  function reinhard(c) { return c.map(function (v) { v = Math.max(v, 0); return v / (1 + v); }); }
  function hableRaw(x) {                                           // the blog post's constants (Hable 2010)
    var A = 0.15, Bc = 0.5, C = 0.1, D = 0.2, E = 0.02, F = 0.3;
    return ((x * (A * x + C * Bc) + D * E) / (x * (A * x + Bc) + D * F)) - E / F;
  }
  var HABLE_W = hableRaw(11.2);
  function hable(c) { return c.map(function (v) { return clamp01(hableRaw(2 * Math.max(v, 0)) / HABLE_W); }); }
  function nark(v) { v = Math.max(v, 0); return clamp01(v * (2.51 * v + 0.03) / (v * (2.43 * v + 0.59) + 0.14)); }
  function aces(c) { return c.map(nark); }
  var HILL_IN = [[0.59719, 0.35458, 0.04823], [0.07600, 0.90834, 0.01566], [0.02840, 0.13383, 0.83777]];
  var HILL_OUT = [[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]];
  function hillFit(v) {
    var a = v * (v + 0.0245786) - 0.000090537, b = v * (0.983729 * v + 0.4329510) + 0.238081;
    return a / b;
  }
  function hill(c) { return mul(HILL_OUT, mul(HILL_IN, c.map(function (v) { return Math.max(v, 0); })).map(hillFit)).map(clamp01); }
  function pbrn(c) {                                               // Khronos PBR Neutral
    c = c.map(function (v) { return Math.max(v, 0); });
    var x = Math.min(c[0], c[1], c[2]);
    var off = x < 0.08 ? x - 6.25 * x * x : 0.04;
    var d = c.map(function (v) { return v - off; });
    var peak = Math.max(d[0], d[1], d[2]), KS = 0.76;
    if (peak < KS) return d.map(clamp01);
    var dd = 1 - KS, np = 1 - dd * dd / (peak + dd - KS);
    var g = 1 - 1 / (0.15 * (peak - np) + 1);
    return d.map(function (v) { return clamp01(v * np / peak * (1 - g) + np * g); });
  }
  var AGX_IN = [[0.856627153315983, 0.0951212405381588, 0.0482516061458583],
                [0.137318972929847, 0.761241990602591, 0.101439036467562],
                [0.11189821299995, 0.0767994186031903, 0.811302368396859]];
  var AGX_OUT = [[1.1271005818144368, -0.11060664309660323, -0.016493938717834573],
                 [-0.1413297634984383, 1.157823702216272, -0.016493938717834257],
                 [-0.14132976349843826, -0.11060664309660294, 1.2519364065950405]];
  function agxSigmoid(x) {
    var x2 = x * x, x4 = x2 * x2;
    return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
  }
  function agx(c) {                                                // log2 from 10 stops below 0.18 to 6.5 above
    var v = mul(AGX_IN, mul(M709_2020, c)).map(function (u) {
      return agxSigmoid(clamp01((Math.log2(Math.max(u, 1e-10)) + 12.47393) / 16.5));
    });
    v = mul(AGX_OUT, v).map(function (u) { return Math.pow(Math.max(u, 0), 2.2); });
    return mul(M2020_709, v).map(clamp01);
  }
  var OPS = {
    clip: { name: "clip", f: clip },
    gt7: { name: "GT7", f: function (c) { return gt7(c, GT.PW); } },
    reinhard: { name: "Reinhard", f: reinhard },
    hable: { name: "Hable", f: hable },
    aces: { name: "Narkowicz's ACES fit", f: aces },
    hill: { name: "Hill's ACES fit", f: hill },
    agx: { name: "AgX", f: agx },
    pbrn: { name: "PBR Neutral", f: pbrn }
  };
  function greyOf(f, v) { return f([v, v, v])[1]; }
  // Stops above middle grey at which a grey reaches the fraction `target` of white, or null if it never does.
  function stopsTo(f, target) {
    var lo = -10, hi = 20;
    if (f(0.18 * Math.pow(2, hi)) < target) return null;
    for (var i = 0; i < 60; i++) {
      var mid = (lo + hi) / 2;
      if (f(0.18 * Math.pow(2, mid)) >= target) hi = mid; else lo = mid;
    }
    return hi;
  }

  // ---- Figure 14.3: the meter ----------------------------------------------------------------------------------------
  (function () {
    var root = document.getElementById("fig-14-3");
    if (!root) return;
    var svg = root.querySelector("svg");
    var X0 = 60, X1 = 720, Y0 = 250, Y1 = 78, LO = -6, HI = 12, BW = 0.25, NB = Math.round((HI - LO) / BW);
    function sx(l) { return X0 + (l - LO) / (HI - LO) * (X1 - X0); }
    var axes = el("g", {}, svg);
    for (var s = LO; s <= HI; s += 2) {
      axisLine(axes, "M" + sx(s) + " " + Y0 + "v6");
      text(axes, sx(s), Y0 + 21, minus(s), { "font-size": 14, "text-anchor": "middle", "class": "t-m" });
    }
    axisLine(axes, "M" + X0 + " " + Y0 + "H" + X1, 1.3);
    text(axes, (X0 + X1) / 2, Y0 + 66, "log₂ luminance, in stops from the room's own mean", { "font-size": 14, "text-anchor": "middle", "class": "lab" });
    var gBand = el("g", {}, svg), gBars = el("g", {}, svg), gMarks = el("g", {}, svg);
    var st = { win: 8, area: 0.10, lo: 25, hi: 90 };
    var readout = root.querySelector(".readout");
    function g(x, m, sd) { return Math.exp(-0.5 * (x - m) * (x - m) / (sd * sd)) / (sd * 2.5066283); }

    function draw() {
      var room = 1 - st.area - 0.04, w = [], tot = 0, b;
      for (b = 0; b < NB; b++) {
        var l = LO + (b + 0.5) * BW;
        var v = room * g(l, 0, 1.4) + 0.04 * g(l, -4.5, 0.35) + st.area * g(l, st.win, 0.6);
        w.push(v); tot += v;
      }
      w = w.map(function (v) { return v / tot; });
      var lo = st.lo / 100, hi = Math.max(st.hi, st.lo + 1) / 100;
      var cdf = 0, num = 0, den = 0, lLo = null, lHi = null, logMean = 0, lin = 0;
      for (b = 0; b < NB; b++) {
        var a = LO + b * BW, lc = a + BW / 2, c0 = cdf, c1v = cdf + w[b];
        var t0 = Math.max(c0, lo), t1 = Math.min(c1v, hi);
        if (t1 > t0) { num += (t1 - t0) * lc; den += t1 - t0; }
        if (lLo === null && c1v >= lo) lLo = a + (w[b] > 0 ? (lo - c0) / w[b] : 0) * BW;
        if (lHi === null && c1v >= hi - 1e-9) lHi = a + (w[b] > 0 ? (hi - c0) / w[b] : 0) * BW;
        logMean += w[b] * lc; lin += w[b] * Math.pow(2, lc);
        cdf = c1v;
      }
      if (lHi === null) lHi = HI;
      if (lLo === null) lLo = LO;
      var band = den > 0 ? num / den : logMean, arith = Math.log2(lin);
      var max = Math.max.apply(null, w);
      B.clear(gBand); B.clear(gBars); B.clear(gMarks);
      el("rect", { x: sx(lLo), y: Y1 - 4, width: Math.max(sx(lHi) - sx(lLo), 0), height: Y0 - Y1 + 4, "class": "f-v", "fill-opacity": 0.09 }, gBand);
      for (b = 0; b < NB; b++) {
        var h = w[b] / max * (Y0 - Y1 - 10);
        if (h < 0.2) continue;
        var cx = LO + (b + 0.5) * BW, inBand = cx >= lLo && cx <= lHi;
        el("rect", { x: (sx(LO + b * BW) + 0.6).toFixed(1), y: (Y0 - h).toFixed(1), width: (sx(BW) - sx(0) - 1.2).toFixed(1), height: h.toFixed(1),
                     "class": inBand ? "f-v" : "f-m", "fill-opacity": inBand ? 0.85 : 0.38 }, gBars);
      }
      [[lLo, "p", "lo"], [lHi, "p", "hi"]].forEach(function (p) {
        el("path", { d: "M" + sx(p[0]) + " " + (Y1 - 4) + "V" + Y0, "class": "s-v", "stroke-width": 1.3, "stroke-dasharray": "4 4" }, gMarks);
        var t = text(gMarks, sx(p[0]), Y0 + 40, "", { "font-size": 14, "text-anchor": "middle", "class": "t-v" });
        var a1 = el("tspan", { "class": "m" }, t); a1.textContent = p[1];
        var a2 = el("tspan", { "font-size": 10, dy: 4 }, t); a2.textContent = p[2];
      });
      function mark(l, y, cls, dash, wdt, label) {
        var x = sx(clamp(l, LO, HI));
        el("path", { d: "M" + x + " " + (y + 5) + "V" + Y0, "class": cls, "stroke-width": wdt, "stroke-dasharray": dash || "" }, gMarks);
        var right = x > X1 - 170;
        text(gMarks, x + (right ? -6 : 6), y + 2, label, { "font-size": 14, "text-anchor": right ? "end" : "start" });
      }
      mark(arith, 22, "s-m", "2 3", 1.4, "mean of luminance " + signed(arith, 1));
      mark(logMean, 42, "s-m", "6 4", 1.4, "mean of log luminance " + signed(logMean, 1));
      mark(band, 62, "s-w", "", 2.4, "band mean " + signed(band, 1) + ", exposed as 0.18");
      text(gMarks, sx(-3.4), Y0 - (Y0 - Y1) * 0.45, "the room", { "font-size": 13, "class": "t-m", "text-anchor": "middle" });
      if (st.area > 0.005) text(gMarks, sx(clamp(st.win, LO + 1, HI - 1)), Y0 - 8 - w[Math.round((clamp(st.win, LO, HI - 0.01) - LO) / BW)] / max * (Y0 - Y1 - 10), "the window", { "font-size": 13, "class": "t-m", "text-anchor": "middle" });
      if (readout) {
        readout.innerHTML = "Against the room's own mean, the mean of luminance lies <b>" + signed(arith, 1) +
          "</b> stops, the mean of log luminance <b>" + signed(logMean, 1) + "</b> and the band's mean <b>" + signed(band, 1) +
          "</b>. Exposed by the band, the room's average shows at <b>" + (18 * Math.pow(2, -band)).toFixed(1) +
          "%</b> instead of 18%; by the mean of luminance, at " + (18 * Math.pow(2, -arith)).toFixed(1) + "%.";
      }
    }
    var inputs = root.querySelectorAll("input[type=range]"), outs = root.querySelectorAll("output");
    B.range(inputs[0], outs[0], function (v) { return v + " stops"; }, function (v) { st.win = v; draw(); });
    B.range(inputs[1], outs[1], function (v) { return v + "%"; }, function (v) { st.area = v / 100; draw(); });
    B.range(inputs[2], outs[2], function (v) { return v + "th"; }, function (v) { st.lo = v; draw(); });
    B.range(inputs[3], outs[3], function (v) { return v + "th"; }, function (v) { st.hi = v; draw(); });
  })();

  // ---- Figure 14.4: adaptation ---------------------------------------------------------------------------------------
  (function () {
    var root = document.getElementById("fig-14-4");
    if (!root) return;
    var svg = root.querySelector("svg");
    var X0 = 70, X1 = 730, Y0 = 245, Y1 = 30, T = 9, E0 = 0, E1 = 13;
    function sx(t) { return X0 + t / T * (X1 - X0); }
    function sy(e) { return Y0 - (e - E0) / (E1 - E0) * (Y0 - Y1); }
    function target(t) { return t < 1 ? 2 : t < 5 ? 11 : 2; }
    var axes = el("g", {}, svg);
    for (var t = 0; t <= T; t++) {
      gridLine(axes, "M" + sx(t) + " " + Y1 + "V" + Y0);
      text(axes, sx(t), Y0 + 20, String(t), { "font-size": 14, "text-anchor": "middle", "class": "t-m" });
    }
    [0, 4, 8, 12].forEach(function (e) {
      gridLine(axes, "M" + X0 + " " + sy(e) + "H" + X1);
      text(axes, X0 - 8, sy(e) + 5, String(e), { "font-size": 14, "text-anchor": "end", "class": "t-m" });
    });
    axisLine(axes, "M" + X0 + " " + Y0 + "H" + X1, 1.3);
    text(axes, (X0 + X1) / 2, Y0 + 42, "time after the frame starts, in seconds", { "font-size": 14, "text-anchor": "middle", "class": "lab" });
    text(axes, 18, (Y0 + Y1) / 2, "EV₁₀₀", { "font-size": 14, "text-anchor": "middle", "class": "lab", transform: "rotate(-90 18 " + (Y0 + Y1) / 2 + ")" });
    var tp = [];
    for (var k = 0; k <= 900; k++) { var tt = k * T / 900; tp.push([sx(tt), sy(target(tt))]); }
    el("path", { d: B.path(tp), "class": "s-m nf", "stroke-width": 1.2, "stroke-dasharray": "3 4" }, axes);
    text(axes, sx(1.08), sy(11) - 8, "the meter's target", { "font-size": 13, "class": "t-m" });
    var curves = el("g", {}, svg);
    var pLerp30 = el("path", { "class": "s-m nf", "stroke-width": 1.8 }, curves);
    var pLerp144 = el("path", { "class": "s-m nf", "stroke-width": 1.8, "stroke-dasharray": "7 5" }, curves);
    var pExact30 = el("path", { "class": "s-b nf", "stroke-width": 3 }, curves);
    var pExact144 = el("path", { "class": "s-w nf", "stroke-width": 1.4, "stroke-dasharray": "2 3" }, curves);
    var legend = el("g", { "font-size": 14 }, svg);
    [["s-b", "", 3, "exact ease (14.9), 30 frames a second"], ["s-w", "2 3", 1.4, "exact ease, 144 frames a second"],
     ["s-m", "", 1.8, "fixed fraction a frame, 30 a second"], ["s-m", "7 5", 1.8, "fixed fraction a frame, 144 a second"]].forEach(function (r, i) {
      var y = Y0 + 64 + (i % 2) * 20, x = i < 2 ? X0 : X0 + 340;
      el("path", { d: "M" + x + " " + y + "h28", "class": r[0] + " nf", "stroke-width": r[2], "stroke-dasharray": r[1] }, legend);
      text(legend, x + 36, y + 5, r[3]);
    });
    var readout = root.querySelector(".readout");
    function run(fps, exact, lam) {
      var dt = 1 / fps, ev = 2, pts = [], alpha = 1 - Math.exp(-lam / 60), n = Math.round(T * fps);
      for (var i = 0; i <= n; i++) {
        var t2 = i * dt;
        pts.push([sx(t2), sy(ev)]);
        var tg = target(t2);
        ev = exact ? tg + (ev - tg) * Math.exp(-lam * dt) : ev + (tg - ev) * alpha;
      }
      return B.path(pts);
    }
    function draw(lam) {
      pExact30.setAttribute("d", run(30, true, lam));
      pExact144.setAttribute("d", run(144, true, lam));
      pLerp30.setAttribute("d", run(30, false, lam));
      pLerp144.setAttribute("d", run(144, false, lam));
      var half = Math.LN2 / lam;
      if (readout) readout.innerHTML = "Half-life  ln 2/λ = <b>" + half.toFixed(2) + " s</b> at any frame rate. The fixed fraction tuned at 60 frames a second goes halfway in <b>" +
        (half * 2).toFixed(2) + " s</b> at 30 and <b>" + (half * 60 / 144).toFixed(2) + " s</b> at 144.";
    }
    B.range(root.querySelector("input"), root.querySelector("output"), function (v) { return v.toFixed(1) + " /s"; }, draw);
  })();

  // ---- Figure 14.5: the bilateral grid, in one dimension ----------------------------------------------------------
  (function () {
    var root = document.getElementById("fig-14-5");
    if (!root) return;
    var svg = root.querySelector("svg");
    var N = 480, X0 = 60, X1 = 720, LMIN = -6, LMAX = 9;
    var TOP = { y0: 222, y1: 30 }, BOT = { y0: 430, y1: 262 }, VL = -5, VH = 8;
    function sx(i) { return X0 + i / N * (X1 - X0); }
    function sy(p, l) { return p.y0 - (l - VL) / (VH - VL) * (p.y0 - p.y1); }
    var sig = new Float64Array(N);
    for (var i = 0; i < N; i++) {
      var x = (i + 0.5) / N, d = 0.35 * Math.sin(2 * Math.PI * 22 * x) + 0.15 * Math.sin(2 * Math.PI * 57 * x + 1);
      if (x < 0.22 || (x >= 0.34 && x < 0.56)) sig[i] = -3 + d;
      else if (x < 0.34) sig[i] = -1.5 + d;
      else sig[i] = 4 + (x > 0.78 ? (x - 0.78) / 0.22 * 2.2 : 0) + d;
    }
    var key = 0;
    for (i = 0; i < N; i++) key += sig[i] / N;
    // a plain Gaussian blur of the signal
    var SB = 0.055 * N, blur = new Float64Array(N);
    for (i = 0; i < N; i++) {
      var s = 0, ws = 0;
      for (var j = Math.max(0, Math.floor(i - 3 * SB)); j < Math.min(N, Math.ceil(i + 3 * SB)); j++) {
        var wj = Math.exp(-0.5 * (j - i) * (j - i) / (SB * SB)); s += wj * sig[j]; ws += wj;
      }
      blur[i] = s / ws;
    }
    var CW = 10, NC = N / CW, SS = 0.055 * N / CW;               // the grid's cells and its spatial blur, in cells
    var axes = el("g", {}, svg), gGrid = el("g", {}, svg), gTop = el("g", {}, svg), gBot = el("g", {}, svg);
    [TOP, BOT].forEach(function (p, k) {
      [-4, 0, 4, 8].forEach(function (l) {
        gridLine(axes, "M" + X0 + " " + sy(p, l) + "H" + X1);
        text(axes, X0 - 8, sy(p, l) + 5, minus(l), { "font-size": 13, "text-anchor": "end", "class": "t-m" });
      });
      text(axes, X0 + 4, p.y1 - 8, k ? "after (14.10): log₂ luminance shown" : "log₂ luminance and the base", { "font-size": 13, "class": "lab" });
    });
    [[0.11, "room"], [0.28, "lamp-lit patch"], [0.45, "room"], [0.67, "sunlit street"], [0.89, "sky"]].forEach(function (r) {
      text(axes, sx(r[0] * N), TOP.y0 + 18, r[1], { "font-size": 13, "text-anchor": "middle", "class": "t-m" });
    });
    var readout = root.querySelector(".readout");
    var st = { gamma: 0.35, sp: 0.5 };
    function bilateral(sp) {
      var NR = Math.ceil((LMAX - LMIN) / sp) + 1, num = new Float64Array(NC * NR), den = new Float64Array(NC * NR);
      for (var a = 0; a < N; a++) {
        var cx = clamp((a + 0.5) / CW - 0.5, 0, NC - 1.0001), cy = clamp((sig[a] - LMIN) / sp, 0, NR - 1.0001);
        var ix = Math.floor(cx), iy = Math.floor(cy), fx = cx - ix, fy = cy - iy;
        [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]].forEach(function (q) {
          var idx = (iy + q[1]) * NC + ix + q[0];
          num[idx] += q[2] * sig[a]; den[idx] += q[2];
        });
      }
      function blurX(arr) {
        var out = new Float64Array(arr.length), R = Math.ceil(3 * SS);
        for (var r = 0; r < NR; r++) for (var c = 0; c < NC; c++) {
          var s2 = 0;
          for (var o = -R; o <= R; o++) { var cc = c + o; if (cc < 0 || cc >= NC) continue; s2 += Math.exp(-0.5 * o * o / (SS * SS)) * arr[r * NC + cc]; }
          out[r * NC + c] = s2;
        }
        return out;
      }
      function blurY(arr) {
        var out = new Float64Array(arr.length);
        for (var r = 0; r < NR; r++) for (var c = 0; c < NC; c++) {
          out[r * NC + c] = 0.5 * arr[r * NC + c] + 0.25 * ((r > 0 ? arr[(r - 1) * NC + c] : 0) + (r < NR - 1 ? arr[(r + 1) * NC + c] : 0));
        }
        return out;
      }
      num = blurY(blurX(num)); den = blurY(blurX(den));
      var base = new Float64Array(N);
      for (a = 0; a < N; a++) {
        var cx2 = clamp((a + 0.5) / CW - 0.5, 0, NC - 1.0001), cy2 = clamp((sig[a] - LMIN) / sp, 0, NR - 1.0001);
        var jx = Math.floor(cx2), jy = Math.floor(cy2), gx = cx2 - jx, gy = cy2 - jy, nn = 0, dn = 0;
        [[0, 0, (1 - gx) * (1 - gy)], [1, 0, gx * (1 - gy)], [0, 1, (1 - gx) * gy], [1, 1, gx * gy]].forEach(function (q) {
          var idx = (jy + q[1]) * NC + jx + q[0]; nn += q[2] * num[idx]; dn += q[2] * den[idx];
        });
        base[a] = dn > 1e-9 ? nn / dn : sig[a];
      }
      return { base: base, den: den, NR: NR };
    }
    function halo(base, from, to, level, gamma) {
      var m = 0;
      for (var a = Math.floor(from * N); a < Math.floor(to * N); a++) m = Math.max(m, base[a] - level);
      return (1 - gamma) * m;
    }
    function draw() {
      var g = bilateral(st.sp), gamma = st.gamma;
      B.clear(gGrid); B.clear(gTop); B.clear(gBot);
      var dmax = 0, c, r;
      for (c = 0; c < g.den.length; c++) dmax = Math.max(dmax, g.den[c]);
      for (r = 0; r < g.NR; r++) {
        var l0 = LMIN + (r - 0.5) * st.sp, l1 = LMIN + (r + 0.5) * st.sp;
        if (l1 < VL || l0 > VH) continue;
        var ya = sy(TOP, Math.min(l1, VH)), yb = sy(TOP, Math.max(l0, VL));
        for (c = 0; c < NC; c++) {
          var v = g.den[r * NC + c] / dmax;
          if (v < 0.02) continue;
          el("rect", { x: sx(c * CW).toFixed(1), y: ya.toFixed(1), width: (sx(CW) - sx(0) - 0.6).toFixed(1), height: Math.max(yb - ya - 0.6, 0.5).toFixed(1),
                       "class": "f-v", "fill-opacity": (0.08 + 0.55 * Math.sqrt(v)).toFixed(2) }, gGrid);
        }
      }
      function line(p, arr, cls, wdt, dash, parent) {
        var pts = [];
        for (var a = 0; a < N; a++) pts.push([sx(a + 0.5), sy(p, clamp(arr[a], VL - 0.5, VH + 0.5))]);
        el("path", { d: B.path(pts), "class": cls + " nf", "stroke-width": wdt, "stroke-dasharray": dash || "" }, parent);
      }
      line(TOP, sig, "s-b", 1.4, "", gTop);
      line(TOP, blur, "s-m", 2, "6 4", gTop);
      line(TOP, g.base, "s-w", 2.4, "", gTop);
      var outB = new Float64Array(N), outG = new Float64Array(N);
      for (var a = 0; a < N; a++) {
        outB[a] = key + gamma * (blur[a] - key) + (sig[a] - blur[a]);
        outG[a] = key + gamma * (g.base[a] - key) + (sig[a] - g.base[a]);
      }
      el("path", { d: "M" + X0 + " " + sy(BOT, key) + "H" + X1, "class": "s-w nf", "stroke-width": 1, "stroke-dasharray": "2 4", opacity: 0.6 }, gBot);
      text(gBot, X1 - 4, sy(BOT, key) - 6, "the key", { "font-size": 12, "class": "t-m", "text-anchor": "end" });
      line(BOT, outB, "s-m", 1.6, "6 4", gBot);
      line(BOT, outG, "s-b", 2, "", gBot);
      var leg = el("g", { "font-size": 13 }, gTop);
      [["s-b", "", 1.4, "the signal, ℓ"], ["s-w", "", 2.4, "base from the grid"], ["s-m", "6 4", 2, "base from a plain blur"]].forEach(function (q, k) {
        var y = TOP.y1 + 10 + k * 18;
        el("path", { d: "M" + (X0 + 14) + " " + y + "h24", "class": q[0] + " nf", "stroke-width": q[2], "stroke-dasharray": q[1] }, leg);
        text(leg, X0 + 44, y + 4, q[3]);
      });
      var hb = halo(blur, 0.47, 0.555, -3, gamma), hg = halo(g.base, 0.47, 0.555, -3, gamma);
      var pb = halo(blur, 0.14, 0.215, -3, gamma), pg = halo(g.base, 0.14, 0.215, -3, gamma);
      if (readout) readout.innerHTML = "Beside the doorway the wall is darkened by up to <b>" + hb.toFixed(1) + "</b> stops with the plain blur's base and <b>" +
        hg.toFixed(1) + "</b> with the grid's; beside the lamp-lit patch, by <b>" + pb.toFixed(1) + "</b> and <b>" + pg.toFixed(1) + "</b>.";
    }
    var inputs = root.querySelectorAll("input[type=range]"), outs = root.querySelectorAll("output");
    B.range(inputs[0], outs[0], function (v) { return v.toFixed(2); }, function (v) { st.gamma = v; draw(); });
    B.range(inputs[1], outs[1], function (v) { return v.toFixed(2) + " stops"; }, function (v) { st.sp = v; draw(); });
  })();

  // ---- Figure 14.6: bloom ------------------------------------------------------------------------------------------
  (function () {
    var root = document.getElementById("fig-14-6");
    if (!root) return;
    var svg = root.querySelector("svg");
    // A lamp, a two-dimensional Gaussian of width S0, and a glow of K levels whose widths double (14.12). Both panels
    // plot light per octave of radius, 2 pi r^2 times a density, so that equal areas are equal amounts of light.
    var S0 = 2, SIG = [], K = 7, i;
    for (i = 0; i < K; i++) SIG.push(2 * Math.pow(2, i));
    var L = { x0: 80, x1: 390, y0: 250, y1: 40, lo: -0.24, hi: 0.08 };
    var Rp = { x0: 460, x1: 720, y0: 250, y1: 40 };
    function lx(l2) { return L.x0 + l2 / 9 * (L.x1 - L.x0); }
    function ly(v) { return L.y0 - (v - L.lo) / (L.hi - L.lo) * (L.y0 - L.y1); }
    function lampOct(r) { var z = r / S0; return z * z * Math.exp(-z * z / 2); }   // the lamp's light, per octave
    function glowOct(r) {                                          // the glow of the lamp, per octave
      var s = 0;
      for (var k = 0; k < K; k++) { var v = S0 * S0 + SIG[k] * SIG[k]; s += (1 / K) * r * r / v * Math.exp(-r * r / (2 * v)); }
      return s;
    }
    var axes = el("g", {}, svg);
    for (var t0 = 0; t0 <= 9; t0 += 3) {
      gridLine(axes, "M" + lx(t0) + " " + L.y1 + "V" + L.y0);
      text(axes, lx(t0), L.y0 + 18, String(Math.pow(2, t0)), { "font-size": 13, "text-anchor": "middle", "class": "t-m" });
    }
    [-0.2, -0.1, 0.05].forEach(function (v) {
      gridLine(axes, "M" + L.x0 + " " + ly(v) + "H" + L.x1);
      text(axes, L.x0 - 6, ly(v) + 4, minus(v), { "font-size": 12, "text-anchor": "end", "class": "t-m" });
    });
    axisLine(axes, "M" + L.x0 + " " + ly(0) + "H" + L.x1, 1.3);
    text(axes, L.x0 - 6, ly(0) + 4, "0", { "font-size": 12, "text-anchor": "end", "class": "t-m" });
    text(axes, (L.x0 + L.x1) / 2, L.y0 + 40, "radius r from the lamp, logarithmic", { "font-size": 13, "text-anchor": "middle", "class": "lab" });
    text(axes, L.x0, L.y1 - 10, "light gained and lost in each octave of radius", { "font-size": 13, "class": "lab" });
    text(axes, 22, (L.y0 + L.y1) / 2, "the lamp's light = 1", { "font-size": 12, "text-anchor": "middle", "class": "lab", transform: "rotate(-90 22 " + (L.y0 + L.y1) / 2 + ")" });
    // right panel: light per octave of radius, 2 pi r^2 g(r)
    var RX0 = 0, RX1 = 9, RY1 = 0.25;
    function rx(lr) { return Rp.x0 + (lr - RX0) / (RX1 - RX0) * (Rp.x1 - Rp.x0); }
    function ry(v) { return Rp.y0 - v / RY1 * (Rp.y0 - Rp.y1); }
    for (var lr = 0; lr <= 9; lr += 3) {
      gridLine(axes, "M" + rx(lr) + " " + Rp.y1 + "V" + Rp.y0);
      text(axes, rx(lr), Rp.y0 + 18, String(Math.pow(2, lr)), { "font-size": 13, "text-anchor": "middle", "class": "t-m" });
    }
    axisLine(axes, "M" + Rp.x0 + " " + Rp.y0 + "H" + Rp.x1, 1.3);
    text(axes, (Rp.x0 + Rp.x1) / 2, Rp.y0 + 40, "radius r, logarithmic", { "font-size": 13, "text-anchor": "middle", "class": "lab" });
    text(axes, Rp.x0, Rp.y1 - 10, "light in each octave of radius", { "font-size": 13, "class": "lab" });
    var plateau = 1 / (K * Math.LN2);
    for (var k = 0; k < K; k++) {
      var pts = [];
      for (var q = 0; q <= 180; q++) {
        var l2 = RX0 + (RX1 - RX0) * q / 180, r = Math.pow(2, l2), z = r / SIG[k];
        pts.push([rx(l2), ry((1 / K) * z * z * Math.exp(-z * z / 2))]);
      }
      el("path", { d: B.path(pts), "class": "s-v nf", "stroke-width": 1, opacity: 0.5 }, axes);
    }
    var sum = [];
    for (q = 0; q <= 180; q++) {
      var l3 = RX0 + (RX1 - RX0) * q / 180, r3 = Math.pow(2, l3), s3 = 0;
      for (k = 0; k < K; k++) { var z3 = r3 / SIG[k]; s3 += (1 / K) * z3 * z3 * Math.exp(-z3 * z3 / 2); }
      sum.push([rx(l3), ry(s3)]);
    }
    el("path", { d: "M" + rx(1) + " " + ry(plateau) + "H" + rx(8), "class": "s-w nf", "stroke-width": 1.2, "stroke-dasharray": "5 4", opacity: 0.8 }, axes);
    el("path", { d: B.path(sum), "class": "s-v nf", "stroke-width": 2.6 }, axes);
    text(axes, rx(4.5), ry(plateau) - 10, "an inverse-square tail: flat", { "font-size": 13, "text-anchor": "middle" });
    text(axes, rx(4.5), ry(0.02) - 4, "each level of the pyramid", { "font-size": 12, "text-anchor": "middle", "class": "t-v" });
    var curves = el("g", {}, svg), readout = root.querySelector(".readout");
    var fMove = el("path", { "class": "f-w", "fill-opacity": 0.13 }, curves);
    var pAdd = el("path", { "class": "s-m nf", "stroke-width": 2, "stroke-dasharray": "6 4" }, curves);
    var pMove = el("path", { "class": "s-w nf", "stroke-width": 2.4 }, curves);
    var labels = el("g", { "font-size": 12 }, svg);
    var leg = el("g", { "font-size": 13 }, svg);
    [["s-w", "", 2.4, "moved, (14.13)"], ["s-m", "6 4", 2, "threshold, added"]].forEach(function (r4, k4) {
      var y = ly(-0.15) + k4 * 18;
      el("path", { d: "M" + (L.x1 - 140) + " " + y + "h22", "class": r4[0] + " nf", "stroke-width": r4[2], "stroke-dasharray": r4[1] }, leg);
      text(leg, L.x1 - 112, y + 4, r4[3]);
    });
    function draw(s) {
      var b = [], c = [], lowest = [0, 0];
      for (var n = 0; n <= 300; n++) {
        var l2 = 9 * n / 300, r5 = Math.pow(2, l2), gain = s * glowOct(r5), mv = gain - s * lampOct(r5);
        b.push([lx(l2), ly(mv)]);
        c.push([lx(l2), ly(gain)]);
        if (mv < lowest[1]) lowest = [l2, mv];
      }
      pMove.setAttribute("d", B.path(b)); pAdd.setAttribute("d", B.path(c));
      fMove.setAttribute("d", B.path(b) + "L" + lx(9) + " " + ly(0) + "L" + lx(0) + " " + ly(0) + "Z");
      B.clear(labels);
      if (s > 0.02) {
        text(labels, lx(lowest[0]) + 10, ly(lowest[1]) + 4, "taken from the lamp's core", {});
        text(labels, lx(6.2), ly(s / (K * Math.LN2)) - 8, "given to the room", { "text-anchor": "middle" });
        text(labels, lx(6.2), ly(-0.05), "the two areas are equal", { "text-anchor": "middle", "class": "t-m" });
      }
      if (readout) readout.innerHTML = "Moving light, the lamp's core gives up <b>" + Math.round(100 * s) + "%</b> of its light and the room receives the same <b>" +
        Math.round(100 * s) + "%</b>: the frame's total is unchanged. The threshold bloom gives the room that light without taking it: the frame gains <b>" +
        Math.round(100 * s) + "%</b> of the lamp's light.";
    }
    B.range(root.querySelector("input"), root.querySelector("output"), function (v) { return v.toFixed(2); }, draw);
  })();

  // ---- Figure 14.8: the tone curves --------------------------------------------------------------------------------
  (function () {
    var root = document.getElementById("fig-14-8");
    if (!root) return;
    var svg = root.querySelector("svg");
    var X0 = 70, X1 = 735, Y0 = 250, Y1 = 30, LO = -7, HI = 6;
    function sx(stops) { return X0 + (stops - LO) / (HI - LO) * (X1 - X0); }
    function sy(v) { return Y0 - v * (Y0 - Y1); }
    var axes = el("g", {}, svg);
    for (var s = LO; s <= HI; s++) {
      el("path", { d: "M" + sx(s) + " " + Y1 + "V" + Y0, "class": "grid", "stroke-width": s === 0 ? 1.4 : 0.8 }, axes);
      if (s % 2 === 0) text(axes, sx(s), Y0 + 20, s > 0 ? "+" + s : minus(s), { "font-size": 14, "text-anchor": "middle", "class": "t-m" });
    }
    [0, 0.5, 1].forEach(function (v) {
      gridLine(axes, "M" + X0 + " " + sy(v) + "H" + X1);
      text(axes, X0 - 8, sy(v) + 5, String(v), { "font-size": 14, "text-anchor": "end", "class": "t-m" });
    });
    axisLine(axes, "M" + X0 + " " + Y0 + "H" + X1);
    text(axes, (X0 + X1) / 2, Y0 + 42, "stops from the metered middle grey", { "font-size": 14, "text-anchor": "middle", "class": "lab" });
    text(axes, 16, (Y0 + Y1) / 2, "display value (sRGB code)", { "font-size": 14, "text-anchor": "middle", "class": "lab", transform: "rotate(-90 16 " + (Y0 + Y1) / 2 + ")" });
    var marks = el("g", {}, svg), curves = el("g", {}, svg);
    var cmpPath = el("path", { "class": "s-m nf", "stroke-width": 2, "stroke-dasharray": "6 5" }, curves);
    var clipPath = el("path", { "class": "s-w nf", "stroke-width": 2.2, opacity: 0.85 }, curves);
    var gtPath = el("path", { "class": "s-b nf", "stroke-width": 3 }, curves);
    var legend = el("g", { "font-size": 15 }, svg);
    function key(y, cls, dash, label) {
      el("path", { d: "M" + (X0 + 14) + " " + y + "h28", "class": cls + " nf", "stroke-width": 2.6, "stroke-dasharray": dash || "" }, legend);
      return text(legend, X0 + 50, y + 5, label);
    }
    key(48, "s-b", "", "GT7");
    key(70, "s-w", "", "clip");
    var cmpKey = key(92, "s-m", "6 5", "");
    var NCELL = 133, CW = (X1 - X0) / NCELL;
    var BASES = [[1, 1, 1], [1, 0.32, 0.05], [0.05, 0.18, 1]].map(function (b) {
      var y = lum(b);
      return b.map(function (v) { return v / y; });
    });
    var ramps = el("g", {}, svg);
    function rampGroup(y, title) {
      var t = text(ramps, X0, y - 8, title, { "font-size": 15, "class": "lab" });
      var rows = [];
      for (var r = 0; r < 3; r++) {
        var cells = [];
        for (var i = 0; i < NCELL; i++) cells.push(el("rect", { x: (X0 + i * CW).toFixed(2), y: y + r * 22, width: (CW + 0.4).toFixed(2), height: 20 }, ramps));
        rows.push(cells);
      }
      return { rows: rows, title: t };
    }
    var clipRows = rampGroup(332, "Through a clip: grey, an orange and a blue, each rising in luminance").rows;
    var gtRows = rampGroup(434, "Through GT7").rows;
    var cmpGroup = rampGroup(536, "");
    var compare = "hable", ev = 0, readout = root.querySelector(".readout");
    var whites = {};
    function whiteOf(name) {
      if (!(name in whites)) whites[name] = stopsTo(function (v) { return greyOf(OPS[name].f, v); }, 0.99);
      return whites[name];
    }
    function where(v) { return Math.abs(v).toFixed(1) + " stops " + (v >= 0 ? "above" : "below"); }
    function draw() {
      B.clear(marks);
      var op = OPS[compare];
      var pw = Math.log2(1 / 0.18) - ev;
      var white = Math.log2(1.4717 / 0.18) - ev;
      [[pw, "s-w"], [white, "s-b"]].forEach(function (m) {
        if (m[0] < LO || m[0] > HI) return;
        el("path", { d: "M" + sx(m[0]) + " " + (Y1 + 2) + "V" + Y0, "class": m[1], "stroke-width": 1, "stroke-dasharray": "3 4", opacity: 0.7 }, marks);
      });
      var cp = [], gp = [], mp = [];
      for (var k = 0; k <= 260; k++) {
        var st = LO + (HI - LO) * k / 260, v = 0.18 * Math.pow(2, st + ev);
        cp.push([sx(st), sy(enc(Math.min(v, 1)))]);
        gp.push([sx(st), sy(enc(gt7([v, v, v], GT.PW)[1]))]);
        mp.push([sx(st), sy(enc(greyOf(op.f, v)))]);
      }
      clipPath.setAttribute("d", B.path(cp));
      gtPath.setAttribute("d", B.path(gp));
      cmpPath.setAttribute("d", B.path(mp));
      cmpKey.textContent = op.name;
      cmpGroup.title.textContent = "Through " + op.name;
      for (var i = 0; i < NCELL; i++) {
        var sv = 0.18 * Math.pow(2, LO + (HI - LO) * (i + 0.5) / NCELL + ev);
        for (var r = 0; r < 3; r++) {
          var c = BASES[r].map(function (b) { return b * sv; });
          clipRows[r][i].setAttribute("fill", css(clip(c)));
          gtRows[r][i].setAttribute("fill", css(gt7(c, GT.PW)));
          cmpGroup.rows[r][i].setAttribute("fill", css(op.f(c)));
        }
      }
      var g = 0.18 * Math.pow(2, ev), cw = whiteOf(compare);
      if (readout) {
        readout.innerHTML = "Middle grey shows as <b>" + (100 * Math.min(g, 1)).toFixed(1) + "%</b> of the display's white through the clip, <b>" +
          (100 * gt7([g, g, g], GT.PW)[1]).toFixed(1) + "%</b> through GT7 and <b>" + (100 * greyOf(op.f, g)).toFixed(1) + "%</b> through " + op.name +
          ". The clip turns white " + where(pw) + " middle grey; GT7 reaches white " + where(white) + " it; " + op.name + " reaches 99% of white " +
          (cw === null ? "only far beyond the plot" : where(cw - ev) + " it") + ".";
      }
    }
    B.range(root.querySelector("input[type=range]"), root.querySelector("output"),
            function (v) { return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1) + " EV"; },
            function (v) { ev = v; draw(); });
    toggles(root, "data-compare", function (name) { compare = name; draw(); });
  })();

  // ---- Figure 14.9: where a colour goes as it brightens -----------------------------------------------------------
  (function () {
    var root = document.getElementById("fig-14-9");
    if (!root) return;
    var svg = root.querySelector("svg");
    // The view zooms to the paths of the chosen colour, so that their bends can be seen.
    var PX = 46, PY = 40, W = 343, H = 359, view = { uc: 0.25, vc: 0.4, sc: 780 };
    function px(u) { return PX + W / 2 + (u - view.uc) * view.sc; }
    function py(v) { return PY + H / 2 - (v - view.vc) * view.sc; }
    var defs = el("defs", {}, svg);
    var cpth = el("clipPath", { id: "c149" }, defs);
    el("rect", { x: PX, y: PY, width: W, height: H }, cpth);
    var gAxes = el("g", {}, svg), gTri = el("g", { "clip-path": "url(#c149)" }, svg);
    var gPaths = el("g", { "clip-path": "url(#c149)" }, svg), gDots = el("g", {}, svg), gSide = el("g", {}, svg);
    var MARKS = [["R", uvXY(0.640, 0.330)], ["G", uvXY(0.300, 0.600)], ["B", uvXY(0.150, 0.060)],
                 ["yellow", uvOf([1, 1, 0])], ["cyan", uvOf([0, 1, 1])], ["magenta", uvOf([1, 0, 1])]];
    var WP = uvXY(0.3127, 0.3290);
    var COLOURS = { orange: [1, 0.32, 0.05], blue: [0.05, 0.18, 1] };
    var st = { colour: "orange", cmp: "pbrn", ev: 2.5 }, readout = root.querySelector(".readout");
    function base() { var b = COLOURS[st.colour], y = lum(b); return b.map(function (x) { return x / y; }); }
    function uvPath(f, b) {
      var pts = [];
      for (var s = -3; s <= 9.0001; s += 0.04) {
        var k = 0.18 * Math.pow(2, s), o = f(b.map(function (x) { return x * k; })), q = uvOf(o);
        if (q && lum(o) > 1e-5) pts.push(q);
      }
      return pts;
    }
    function toPx(list) { return list.map(function (q) { return [px(q[0]), py(q[1])]; }); }
    function fit(lists) {
      var u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      lists.forEach(function (l) { l.forEach(function (q) { u0 = Math.min(u0, q[0]); u1 = Math.max(u1, q[0]); v0 = Math.min(v0, q[1]); v1 = Math.max(v1, q[1]); }); });
      var du = Math.max(u1 - u0, 0.03), dv = Math.max(v1 - v0, 0.03);
      view.uc = (u0 + u1) / 2; view.vc = (v0 + v1) / 2;
      view.sc = Math.min(W / (du * 1.3), H / (dv * 1.3));
    }
    function drawFrame() {
      B.clear(gAxes); B.clear(gTri);
      var uLo = view.uc - W / 2 / view.sc, uHi = view.uc + W / 2 / view.sc, vLo = view.vc - H / 2 / view.sc, vHi = view.vc + H / 2 / view.sc;
      var span = Math.max(uHi - uLo, vHi - vLo), step = span > 0.3 ? 0.1 : span > 0.12 ? 0.05 : span > 0.05 ? 0.02 : 0.01;
      el("rect", { x: PX, y: PY, width: W, height: H, "class": "nf", stroke: "var(--plate-rule)", "stroke-width": 1 }, gAxes);
      for (var u = Math.ceil(uLo / step) * step; u <= uHi; u += step) {
        gridLine(gAxes, "M" + px(u) + " " + PY + "V" + (PY + H));
        text(gAxes, px(u), PY + H + 18, u.toFixed(2), { "font-size": 12, "text-anchor": "middle", "class": "t-m" });
      }
      for (var v = Math.ceil(vLo / step) * step; v <= vHi; v += step) {
        gridLine(gAxes, "M" + PX + " " + py(v) + "H" + (PX + W));
        text(gAxes, PX - 6, py(v) + 4, v.toFixed(2), { "font-size": 12, "text-anchor": "end", "class": "t-m" });
      }
      text(gAxes, PX + W / 2, PY + H + 38, "u′", { "font-size": 15, "text-anchor": "middle", "class": "lab" });
      text(gAxes, PX - 30, PY + 12, "v′", { "font-size": 15, "class": "lab" });
      [[[0.708, 0.292], [0.170, 0.797], [0.131, 0.046]], [[0.640, 0.330], [0.300, 0.600], [0.150, 0.060]]].forEach(function (tr, i) {
        var p = tr.map(function (q) { var a = uvXY(q[0], q[1]); return [px(a[0]), py(a[1])]; });
        el("path", { d: B.path(p) + "Z", "class": "s-m nf", "stroke-width": i ? 1.4 : 1, opacity: i ? 1 : 0.45 }, gTri);
      });
      MARKS.forEach(function (m) {
        var x = px(m[1][0]), y = py(m[1][1]);
        if (x < PX + 4 || x > PX + W - 4 || y < PY + 4 || y > PY + H - 4) return;
        el("circle", { cx: x, cy: y, r: 2.4, "class": "f-m" }, gAxes);
        text(gAxes, x + 6, y - 6, m[0], { "font-size": 12, "class": "t-m" });
      });
      var wx = px(WP[0]), wy = py(WP[1]);
      el("circle", { cx: wx, cy: wy, r: 3.4, "class": "f-w" }, gAxes);
      text(gAxes, wx + 7, wy + 15, "D65 white", { "font-size": 12, "class": "t-m" });
    }
    var SIDE = 440;
    function draw() {
      B.clear(gPaths); B.clear(gDots); B.clear(gSide);
      var b = base(), op = OPS[st.cmp];
      // a line of constant Oklab hue, from the colour toward white, at the colour's lightness
      var lab = oklab(b.map(function (x) { return x * 0.18; })), hp = [];
      for (var t = 1; t >= -0.0001; t -= 0.02) { var q0 = uvOf(fromOklab(lab[0], lab[1] * t, lab[2] * t)); if (q0) hp.push(q0); }
      var defsP = [
        { f: function (c) { return gt7Raw(c, GT.PW); }, cls: "s-b", w: 1.3, dash: "2 3", op: 0.8 },
        { f: op.f, cls: "s-m", w: 2, dash: "6 4", op: 1 },
        { f: clip, cls: "s-w", w: 1.8, dash: "", op: 0.85 },
        { f: function (c) { return gt7(c, GT.PW); }, cls: "s-b", w: 3, dash: "", op: 1 }
      ];
      var lists = defsP.map(function (d) { return uvPath(d.f, b); });
      fit(lists.concat([hp, [WP, uvOf(b)]]));
      drawFrame();
      el("path", { d: B.path(toPx(hp)), "class": "s-w nf", "stroke-width": 1.6, "stroke-dasharray": "1.5 3.5", opacity: 0.8 }, gPaths);
      defsP.forEach(function (d, i) {
        if (lists[i].length > 1) el("path", { d: B.path(toPx(lists[i])), "class": d.cls + " nf", "stroke-width": d.w, "stroke-dasharray": d.dash, opacity: d.op }, gPaths);
      });
      var start = uvOf(b);
      el("circle", { cx: px(start[0]), cy: py(start[1]), r: 4, fill: css(b.map(function (x) { return x / Math.max(b[0], b[1], b[2]); })), stroke: "var(--plate-ink)", "stroke-width": 1 }, gDots);
      var k = 0.18 * Math.pow(2, st.ev), c = b.map(function (x) { return x * k; });
      var rows = [["the colour, unexposed", null, b.map(function (x) { return x / Math.max(b[0], b[1], b[2]); })],
                  ["clip", "s-w", clip(c)], ["GT7", "s-b", gt7(c, GT.PW)], [op.name, "s-m", op.f(c)]];
      text(gSide, SIDE, 56, "at " + signed(st.ev, 1) + " stops above grey:", { "font-size": 14, "class": "lab" });
      rows.forEach(function (r, i) {
        var y = 76 + i * 50, out = r[2];
        el("rect", { x: SIDE, y: y, width: 56, height: 34, rx: 3, fill: css(out), stroke: "var(--plate-rule)" }, gSide);
        if (r[1]) el("path", { d: "M" + (SIDE + 66) + " " + (y + 10) + "h22", "class": r[1] + " nf", "stroke-width": 2.4, "stroke-dasharray": r[1] === "s-m" ? "6 4" : "" }, gSide);
        text(gSide, SIDE + (r[1] ? 96 : 66), y + 15, r[0], { "font-size": 14 });
        var hh = hsvHue(out);
        text(gSide, SIDE + 66, y + 32, hh === null ? "grey or white" : "hexcone hue " + Math.round(hh) + "°", { "font-size": 12, "class": "t-m" });
        if (r[1]) {
          var q = uvOf(out);
          if (q && lum(out) > 1e-5) el("circle", { cx: px(q[0]), cy: py(q[1]), r: 4.2, "class": r[1] === "s-m" ? "f-m" : r[1] === "s-b" ? "f-b" : "f-w", stroke: "var(--plate)", "stroke-width": 1.2 }, gDots);
        }
      });
      var ly = 290;
      [["s-b", "", 3, "GT7"], ["s-b", "2 3", 1.3, "GT7 before the clip to Rec.709"], ["s-w", "", 1.8, "clip"], ["s-m", "6 4", 2, op.name],
       ["s-w", "1.5 3.5", 1.6, "constant hue in Oklab"]].forEach(function (r, i) {
        var y = ly + i * 20;
        el("path", { d: "M" + SIDE + " " + y + "h28", "class": r[0] + " nf", "stroke-width": r[2], "stroke-dasharray": r[1] }, gSide);
        text(gSide, SIDE + 36, y + 4, r[3], { "font-size": 13 });
      });
      text(gSide, SIDE, ly + 112, "Rec.709 triangle, and Rec.2020's, faint", { "font-size": 12, "class": "t-m" });
      if (readout) {
        var h0 = hsvHue(b), hc = hsvHue(clip(c)), hg = hsvHue(gt7(c, GT.PW)), ho = hsvHue(op.f(c));
        function hs(h) { return h === null ? "none (white)" : Math.round(h) + "°"; }
        readout.innerHTML = "The " + st.colour + "'s own hexcone hue is <b>" + hs(h0) + "</b>; at this exposure the clip shows <b>" + hs(hc) +
          "</b>, GT7 <b>" + hs(hg) + "</b> and " + op.name + " <b>" + hs(ho) + "</b>.";
      }
    }
    B.range(root.querySelector("input[type=range]"), root.querySelector("output"),
            function (v) { return signed(v, 1) + " stops"; }, function (v) { st.ev = v; draw(); });
    toggles(root, "data-colour", function (n) { st.colour = n; draw(); });
    toggles(root, "data-path", function (n) { st.cmp = n; draw(); });
  })();

  // ---- Figure 14.10: GT7's curve, on log axes, for a chosen peak ----------------------------------------------------
  (function () {
    var root = document.getElementById("fig-14-10");
    if (!root) return;
    var svg = root.querySelector("svg");
    var X0 = 76, X1 = 440, Y0 = 292, Y1 = 30, XL = -1.3, XH = 1.4, YL = -1.3, YH = 1.25;
    function sx(x) { return X0 + (Math.log10(x) - XL) / (XH - XL) * (X1 - X0); }
    function sy(y) { return Y0 - (Math.log10(y) - YL) / (YH - YL) * (Y0 - Y1); }
    var axes = el("g", {}, svg);
    [0.1, 0.3, 1, 3, 10].forEach(function (t) {
      gridLine(axes, "M" + sx(t) + " " + Y1 + "V" + Y0);
      text(axes, sx(t), Y0 + 18, String(t), { "font-size": 13, "text-anchor": "middle", "class": "t-m" });
      if (Math.log10(t) <= YH) {
        gridLine(axes, "M" + X0 + " " + sy(t) + "H" + X1);
        text(axes, X0 - 6, sy(t) + 4, String(t), { "font-size": 13, "text-anchor": "end", "class": "t-m" });
      }
    });
    axisLine(axes, "M" + X0 + " " + Y0 + "H" + X1 + "M" + X0 + " " + Y0 + "V" + Y1, 1.3);
    text(axes, (X0 + X1) / 2, Y0 + 50, "input, frame-buffer units (1 = 100 cd/m²)", { "font-size": 13, "text-anchor": "middle", "class": "lab" });
    text(axes, 20, (Y0 + Y1) / 2, "output, same units", { "font-size": 13, "text-anchor": "middle", "class": "lab", transform: "rotate(-90 20 " + (Y0 + Y1) / 2 + ")" });
    var cp10 = el("clipPath", { id: "c1410" }, el("defs", {}, svg));
    el("rect", { x: X0, y: Y1, width: X1 - X0, height: Y0 - Y1 }, cp10);
    el("path", { d: "M" + sx(0.05) + " " + sy(0.05) + "L" + sx(Math.pow(10, YH)) + " " + sy(Math.pow(10, YH)), "class": "s-m nf", "stroke-width": 1.2, "stroke-dasharray": "4 5" }, axes);
    text(axes, sx(0.1) - 4, sy(0.1) - 12, "identity", { "font-size": 12, "class": "t-m", "text-anchor": "end" });
    [[0.45, "grey"], [2.5, "paper white"]].forEach(function (m) {
      el("path", { d: "M" + sx(m[0]) + " " + Y1 + "V" + Y0, "class": "s-w nf", "stroke-width": 1, "stroke-dasharray": "1 4", opacity: 0.7 }, axes);
      text(axes, sx(m[0]) + 4, Y1 + 12, m[1], { "font-size": 12, "class": "t-m" });
    });
    var g = el("g", {}, svg), readout = root.querySelector(".readout");
    // right panel: the chroma fade of (14.19)
    var R = { x0: 510, x1: 730, y0: 250, y1: 90, lo: 0.9, hi: 1.25 };
    function rx(t) { return R.x0 + (t - R.lo) / (R.hi - R.lo) * (R.x1 - R.x0); }
    function ry(t) { return R.y0 - t * (R.y0 - R.y1); }
    axisLine(axes, "M" + R.x0 + " " + R.y0 + "H" + R.x1 + "M" + R.x0 + " " + R.y0 + "V" + (R.y1 - 6), 1.3);
    gridLine(axes, "M" + R.x0 + " " + R.y1 + "H" + R.x1);
    [GT.F0, GT.F1].forEach(function (t) {
      el("path", { d: "M" + rx(t) + " " + R.y1 + "V" + R.y0, "class": "s-m", "stroke-width": 1, "stroke-dasharray": "2 4" }, axes);
      text(axes, rx(t), R.y0 + 18, String(t), { "font-size": 13, "text-anchor": "middle", "class": "t-m" });
    });
    text(axes, R.x0 - 6, R.y1 + 4, "1", { "font-size": 13, "text-anchor": "end", "class": "t-m" });
    text(axes, R.x0 - 6, R.y0 + 4, "0", { "font-size": 13, "text-anchor": "end", "class": "t-m" });
    var fade = [];
    for (var k = 0; k <= 140; k++) { var t = R.lo + (R.hi - R.lo) * k / 140; fade.push([rx(t), ry(1 - smooth(t, GT.F0, GT.F1))]); }
    el("path", { d: B.path(fade), "class": "s-w nf", "stroke-width": 2.6 }, axes);
    text(axes, R.x0, R.y1 - 22, "fraction of the input's chroma kept", { "font-size": 13, "class": "lab" });
    text(axes, (R.x0 + R.x1) / 2, R.y0 + 44, "input's intensity over the peak's", { "font-size": 13, "class": "lab", "text-anchor": "middle" });
    function draw(nits) {
      var P = nits / 100, K2 = GTK, lP = GT.LIN * P, xP = P * (GT.LIN - K2 * Math.log(GT.ALPHA)), asym = P * (GT.LIN + K2);
      B.clear(g);
      el("path", { d: "M" + X0 + " " + sy(asym) + "H" + X1, "class": "s-o nf", "stroke-width": 1.2, "stroke-dasharray": "6 5", opacity: 0.85 }, g);
      text(g, X1 - 2, sy(asym) - 6, "asymptote P(l + k)", { "font-size": 12, "class": "t-o", "text-anchor": "end" });
      el("path", { d: "M" + X0 + " " + sy(P) + "H" + X1, "class": "s-w nf", "stroke-width": 1, "stroke-dasharray": "3 5", opacity: 0.6 }, g);
      text(g, X0 + 6, sy(P) + 16, "peak P = " + P.toFixed(1), { "font-size": 12 });
      [[GT.MID, "m"], [lP, "lP"], [xP, "x"]].forEach(function (m) {
        el("path", { d: "M" + sx(m[0]) + " " + Y0 + "V" + sy(gtCurve(m[0], P)), "class": "s-m", "stroke-width": 1, "stroke-dasharray": "2 4" }, g);
        var tt = text(g, sx(m[0]), Y0 + 34, "", { "font-size": 14, "text-anchor": "middle" });
        var a = el("tspan", { "class": "m" }, tt); a.textContent = m[1];
        if (m[1] === "x") { var b2 = el("tspan", { "class": "m", "font-size": 10, dy: 4 }, tt); b2.textContent = "P"; }
      });
      var pts = [];
      for (var n = 0; n <= 400; n++) {
        var x = Math.pow(10, XL + (XH - XL) * n / 400);
        pts.push([sx(x), sy(Math.min(gtCurve(x, P), P))]);
      }
      el("path", { d: B.path(pts), "class": "s-b nf", "stroke-width": 3, "clip-path": "url(#c1410)" }, g);
      el("circle", { cx: sx(xP), cy: sy(P), r: 5, "class": "nf s-o", "stroke-width": 1.6 }, g);
      var x2 = xP / 1.6, y2 = P - GT.ALPHA * (xP - x2);
      el("path", { d: "M" + sx(x2) + " " + sy(y2) + "L" + sx(xP) + " " + sy(P), "class": "s-o", "stroke-width": 1.6 }, g);
      text(g, sx(xP) + 6, Y0 - 8, "slope α, then 0", { "font-size": 12, "class": "t-o" });
      var greyStops = Math.log2(xP / GT.PW / 0.18);
      if (readout) readout.innerHTML = "Peak <b>" + nits + " cd/m²</b>, P = " + P.toFixed(1) + ": the identity holds from 53.8 to <b>" + Math.round(100 * lP) +
        " cd/m²</b>, exposed values from 0.215 to <b>" + (lP / GT.PW).toFixed(3) + "</b> of paper white. The curve reaches the peak for an input of <b>" +
        Math.round(100 * xP) + " cd/m²</b>, " + (xP / GT.PW).toFixed(2) + " times paper white, <b>" + greyStops.toFixed(1) + " stops</b> above grey. Grey stays at " +
        (100 * gtCurve(0.45, P)).toFixed(1) + " cd/m².";
    }
    B.range(root.querySelector("input"), root.querySelector("output"), function (v) { return v + " cd/m²"; }, draw);
  })();

  // ---- Figure 14.11: dither ---------------------------------------------------------------------------------------
  (function () {
    var root = document.getElementById("fig-14-11");
    if (!root) return;
    var svg = root.querySelector("svg");
    var SW = 196, SH = 16, SCALE = 3, IX = 160, IY = 18, GAP = 10;
    // A blue-noise mask by Ulichney's void-and-cluster method, on a 64 by 64 torus.
    function voidAndCluster(n, seed) {
      var N = n * n, rnd = B.rng(seed), sg = 1.5, Kt = new Float64Array(N), E = new Float64Array(N), bits = new Uint8Array(N);
      for (var dy = 0; dy < n; dy++) for (var dx = 0; dx < n; dx++) {
        var ox = Math.min(dx, n - dx), oy = Math.min(dy, n - dy);
        Kt[dy * n + dx] = Math.exp(-(ox * ox + oy * oy) / (2 * sg * sg));
      }
      function add(p, s) {
        var qx = p % n, qy = (p / n) | 0;
        for (var y = 0; y < n; y++) {
          var ry = ((y - qy + n) % n) * n, row = y * n, x0 = (n - qx) % n;
          for (var x = 0; x < n; x++) { E[row + x] += s * Kt[ry + x0]; x0 = x0 + 1 === n ? 0 : x0 + 1; }
        }
      }
      var ones = Math.round(N * 0.1), count = 0;
      while (count < ones) { var p = Math.floor(rnd() * N); if (!bits[p]) { bits[p] = 1; add(p, 1); count++; } }
      function tightest() { var b = -1, bv = -Infinity; for (var i = 0; i < N; i++) if (bits[i] && E[i] > bv) { bv = E[i]; b = i; } return b; }
      function largestVoid() { var b = -1, bv = Infinity; for (var i = 0; i < N; i++) if (!bits[i] && E[i] < bv) { bv = E[i]; b = i; } return b; }
      for (var it = 0; it < N; it++) {
        var t = tightest(); bits[t] = 0; add(t, -1);
        var v = largestVoid();
        if (v === t) { bits[t] = 1; add(t, 1); break; }
        bits[v] = 1; add(v, 1);
      }
      var rank = new Int32Array(N), keepBits = bits.slice(), keepE = E.slice(), r = count;
      while (r > 0) { var t2 = tightest(); bits[t2] = 0; add(t2, -1); r--; rank[t2] = r; }
      bits.set(keepBits); E.set(keepE); r = count;
      while (r < N) { var v2 = largestVoid(); bits[v2] = 1; add(v2, 1); rank[v2] = r; r++; }
      var out = new Float64Array(N);
      for (var i2 = 0; i2 < N; i2++) out[i2] = (rank[i2] + 0.5) / N;
      return out;
    }
    var BN = 64, mask = null;
    function tri(u) { var w = 2 * u - 1; return (w < 0 ? -1 : 1) * (1 - Math.sqrt(1 - Math.abs(w))); }
    var KINDS = [["plain rounding", "none"], ["rectangular, white", "rect"], ["triangular, white", "tri"], ["triangular, blue", "blue"]];
    var images = [];
    KINDS.forEach(function (k, i) {
      var y = IY + i * (SH * SCALE + GAP);
      text(svg, IX - 12, y + SH * SCALE / 2 + 5, k[0], { "font-size": 14, "text-anchor": "end" });
      images.push(el("image", { x: IX, y: y, width: SW * SCALE, height: SH * SCALE, preserveAspectRatio: "none", style: "image-rendering:pixelated;image-rendering:crisp-edges" }, svg));
    });
    var canvas = document.createElement("canvas");
    canvas.width = SW; canvas.height = SH;
    var ctx = canvas.getContext ? canvas.getContext("2d") : null;
    // the plots of mean and variance
    var PA = { x0: 70, x1: 370, y0: 440, y1: 300, lo: -0.6, hi: 0.6 }, PB = { x0: 440, x1: 740, y0: 440, y1: 300, lo: 0, hi: 0.35 };
    function px(p, f) { return p.x0 + f * (p.x1 - p.x0); }
    function py(p, v) { return p.y0 - (v - p.lo) / (p.hi - p.lo) * (p.y0 - p.y1); }
    var axes = el("g", {}, svg);
    [[PA, [-0.5, 0, 0.5], "mean error, in codes"], [PB, [0, 0.0833, 0.25], "variance, in codes²"]].forEach(function (q) {
      var p = q[0];
      axisLine(axes, "M" + p.x0 + " " + p.y0 + "H" + p.x1 + "M" + p.x0 + " " + p.y0 + "V" + p.y1, 1.2);
      q[1].forEach(function (v) {
        gridLine(axes, "M" + p.x0 + " " + py(p, v) + "H" + p.x1);
        text(axes, p.x0 - 6, py(p, v) + 4, v === 0.0833 ? "1/12" : v === 0.25 ? "1/4" : minus(v), { "font-size": 12, "text-anchor": "end", "class": "t-m" });
      });
      text(axes, p.x0, p.y1 - 10, q[2], { "font-size": 13, "class": "lab" });
      text(axes, (p.x0 + p.x1) / 2, p.y0 + 20, "where the signal lies between two codes", { "font-size": 12, "class": "lab", "text-anchor": "middle" });
    });
    var gPlot = el("g", {}, svg), readout = root.querySelector(".readout");
    var leg = el("g", { "font-size": 12 }, svg);
    [["s-w", "", "no dither"], ["s-m", "6 4", "rectangular"], ["s-v", "", "triangular"]].forEach(function (r, i) {
      var x = PB.x0 + 8 + i * 98, y = PB.y1 + 12;
      el("path", { d: "M" + x + " " + y + "h20", "class": r[0] + " nf", "stroke-width": 2, "stroke-dasharray": r[1] }, leg);
      text(leg, x + 24, y + 4, r[2]);
    });
    var st = { amp: 1, frames: 1 };
    function moments(kind, a, f) {                                  // exact quadrature over the dither's density
      if (kind === "none" || a < 1e-6) { var e0 = Math.round(f) - f; return [e0, 0]; }
      var n = 1600, m = 0, s2 = 0, ws = 0;
      for (var i = 0; i < n; i++) {
        var u = (i + 0.5) / n, nu, w;
        if (kind === "rect") { nu = (u - 0.5) * a; w = 1; } else { nu = (2 * u - 1) * a; w = 1 - Math.abs(2 * u - 1); }
        var e = Math.round(f + nu) - f;
        m += w * e; s2 += w * e * e; ws += w;
      }
      m /= ws; s2 /= ws;
      return [m, s2 - m * m];
    }
    function render() {
      if (!ctx) return;
      if (!mask) mask = voidAndCluster(BN, 7);
      var rnd = B.rng(11), PHI = 0.6180339887498949;
      KINDS.forEach(function (k, idx) {
        var img = ctx.createImageData(SW, SH), acc = new Float64Array(SW * SH);
        for (var fr = 0; fr < st.frames; fr++) {
          for (var y = 0; y < SH; y++) for (var x = 0; x < SW; x++) {
            var v = 18 + 8 * (x + 0.5) / SW, nu = 0;
            if (k[1] === "rect") nu = rnd() - 0.5;
            else if (k[1] === "tri") nu = rnd() - rnd();
            else if (k[1] === "blue") { var u = mask[((y + 9 * idx) % BN) * BN + (x % BN)] + fr * PHI; nu = tri(u - Math.floor(u)); }
            acc[y * SW + x] += Math.round(v + st.amp * nu);
          }
        }
        for (var p = 0; p < SW * SH; p++) {
          var q = clamp((acc[p] / st.frames - 17) * 25.5, 0, 255);
          img.data[4 * p] = q * 0.72; img.data[4 * p + 1] = q * 0.84; img.data[4 * p + 2] = q; img.data[4 * p + 3] = 255;
        }
        ctx.putImageData(img, 0, 0);
        var url = canvas.toDataURL("image/png");
        images[idx].setAttribute("href", url);
        images[idx].setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", url);
      });
    }
    function plot() {
      B.clear(gPlot);
      var lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
      [["none", "s-w", ""], ["rect", "s-m", "6 4"], ["tri", "s-v", ""]].forEach(function (d, j) {
        var pm = [], pv = [];
        for (var i = 0; i <= 200; i++) {
          var f = i / 200, mo = moments(d[0], st.amp, f);
          pm.push([px(PA, f), py(PA, clamp(mo[0], PA.lo, PA.hi))]);
          pv.push([px(PB, f), py(PB, clamp(mo[1], PB.lo, PB.hi))]);
          if (j > 0) { lo[j - 1] = Math.min(lo[j - 1], mo[1]); hi[j - 1] = Math.max(hi[j - 1], mo[1]); }
        }
        el("path", { d: B.path(pm), "class": d[1] + " nf", "stroke-width": 2, "stroke-dasharray": d[2] }, gPlot);
        el("path", { d: B.path(pv), "class": d[1] + " nf", "stroke-width": 2, "stroke-dasharray": d[2] }, gPlot);
      });
      if (readout) readout.innerHTML = "At " + st.amp.toFixed(2) + "× the nominal width, the error's variance runs from <b>" + lo[0].toFixed(3) + "</b> to <b>" + hi[0].toFixed(3) +
        "</b> code² across the signal with the rectangular dither, and from <b>" + lo[1].toFixed(3) + "</b> to <b>" + hi[1].toFixed(3) + "</b> with the triangular one.";
    }
    function draw() { render(); plot(); }
    B.range(root.querySelector("input"), root.querySelector("output"), function (v) { return v.toFixed(2) + "×"; }, function (v) { st.amp = v; draw(); });
    toggles(root, "data-frames", function (n) { st.frames = parseInt(n, 10); render(); });
  })();

  // ---- Figure 14.12: where each curve spends its range ------------------------------------------------------------
  (function () {
    var root = document.getElementById("fig-14-12");
    if (!root) return;
    var svg = root.querySelector("svg");
    var X0 = 250, X1 = 724, LO = -4, HI = 10, Y = 30, RH = 20, STEP = 34;
    function sx(s) { return X0 + (s - LO) / (HI - LO) * (X1 - X0); }
    var rows = [
      ["clip", function (v) { return Math.min(v, 1); }],
      ["GT7, SDR", function (v) { return gtCurve(GT.PW * v, GT.PW) / GT.PW; }],
      ["GT7, 1,000 cd/m²", function (v) { return Math.min(gtCurve(GT.PW * v, 10), 10) / 10; }],
      ["Hable", function (v) { return greyOf(hable, v); }],
      ["Narkowicz's ACES fit", function (v) { return greyOf(aces, v); }],
      ["PBR Neutral", function (v) { return greyOf(pbrn, v); }],
      ["AgX", function (v) { return greyOf(agx, v); }],
      ["Hill's ACES fit", function (v) { return greyOf(hill, v); }],
      ["Reinhard", function (v) { return v / (1 + v); }]
    ];
    var axes = el("g", {}, svg);
    for (var s = LO; s <= HI; s += 2) {
      gridLine(axes, "M" + sx(s) + " " + (Y - 6) + "V" + (Y + rows.length * STEP - 8));
      text(axes, sx(s), Y + rows.length * STEP + 8, s > 0 ? "+" + s : minus(s), { "font-size": 13, "text-anchor": "middle", "class": "t-m" });
    }
    text(axes, (X0 + X1) / 2, Y + rows.length * STEP + 30, "stops from middle grey", { "font-size": 13, "text-anchor": "middle", "class": "lab" });
    var NC = 140, defs = el("defs", {}, svg);
    rows.forEach(function (r, i) {
      var y = Y + i * STEP, grey = r[1](0.18), w = stopsTo(r[1], 0.99);
      text(svg, 20, y + 14, r[0], { "font-size": 14 });
      text(svg, X0 - 10, y + 14, "grey " + (100 * grey).toFixed(1) + "%", { "font-size": 12, "class": "t-m", "text-anchor": "end" });
      var grad = el("linearGradient", { id: "g1412-" + i, x1: 0, x2: 1, y1: 0, y2: 0 }, defs);
      for (var c = 0; c <= NC; c++) {
        var v = 0.18 * Math.pow(2, LO + (HI - LO) * c / NC), d = r[1](v);
        el("stop", { offset: (c / NC).toFixed(4), "stop-color": css([d, d, d]) }, grad);
      }
      el("rect", { x: X0, y: y, width: X1 - X0, height: RH, fill: "url(#g1412-" + i + ")" }, svg);
      if (w !== null && w <= HI) {
        el("path", { d: "M" + sx(w) + " " + (y - 4) + "V" + (y + RH + 4), "class": "s-b", "stroke-width": 2.4 }, svg);
        text(svg, sx(w) + 5, y - 2, signed(w, 1), { "font-size": 11, "class": "t-b" });
      }
    });
    el("path", { d: "M" + sx(0) + " " + (Y - 8) + "V" + (Y + rows.length * STEP - 6), "class": "s-w", "stroke-width": 1, "stroke-dasharray": "2 3", opacity: 0.8 }, svg);
    text(svg, sx(0), Y - 12, "grey", { "font-size": 12, "class": "t-m", "text-anchor": "middle" });
  })();
})();
