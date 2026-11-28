/* Chapter 6's figures, each computed from the chapter's equations: the stack, the adding series, light trapped in a
   coat, where a coated base's light goes, the angular shape of the exact solution, the sheen lobe as a linearly
   transformed cosine, the colour of a thin film, a pane of glass, and an anisotropic highlight. Every figure lays
   itself out again for a narrow screen. */
(function () {
  "use strict";
  if (!window.Book) return;
  var B = window.Book;
  var PI = Math.PI, DEG = PI / 180;

  function $(id) { return document.getElementById(id); }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function f1(v) { return (+v).toFixed(1); }

  // ---- optics ------------------------------------------------------------------------------------------------------

  // Fresnel reflectances [s, p] of a smooth interface, from a medium into one of relative index n, at incidence cosine
  // c (n < 1 from the denser side; both are 1 past the critical angle).
  function fresnelSP(c, n) {
    var s2 = (1 - c * c) / (n * n);
    if (s2 >= 1) return [1, 1];
    var ct = Math.sqrt(1 - s2);
    var rs = (c - n * ct) / (c + n * ct), rp = (n * c - ct) / (n * c + ct);
    return [rs * rs, rp * rp];
  }
  function fresnel(c, n) { var f = fresnelSP(c, n); return 0.5 * (f[0] + f[1]); }
  // The cosine-weighted average of the Fresnel reflectance from outside.
  function fbar(n) {
    var s = 0, N = 512;
    for (var i = 0; i < N; i++) { var mu = (i + 0.5) / N; s += fresnel(mu, n) * 2 * mu / N; }
    return s;
  }
  // The coat's internal diffuse reflectance, (6.10).
  function internalK(n) { return 1 - (1 - fbar(n)) / (n * n); }

  // ---- drawing -----------------------------------------------------------------------------------------------------

  var uid = 0;
  function setup(id) {
    var fig = $(id);
    if (!fig) return null;
    return { fig: fig, svg: fig.querySelector("svg"), plate: fig.querySelector(".plate"), read: fig.querySelector(".readout") };
  }
  // A figure takes its narrow layout when its plate is narrower than this.
  function narrow(F) { var w = F.plate.clientWidth; return w > 0 && w < 560; }
  function frame(F, w, h) {
    B.clear(F.svg);
    F.svg.setAttribute("viewBox", "0 0 " + w + " " + h);
    return { defs: B.svg("defs", {}, F.svg), g: B.svg("g", {}, F.svg) };
  }
  function arrowHead(defs, cls, size) {
    var id = "a6-" + (uid++);
    var m = B.svg("marker", { id: id, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: size || 6, markerHeight: size || 6,
      orient: "auto-start-reverse" }, defs);
    B.svg("path", { d: "M0 0L10 5L0 10z", "class": cls }, m);
    return "url(#" + id + ")";
  }
  function line(g, pts, attrs) {
    var a = { d: B.path(pts) };
    for (var k in attrs) a[k] = attrs[k];
    return B.svg("path", a, g);
  }
  // Text with a little markup: *x* sets x as mathematics, _{x} and ^{x} as a subscript or a superscript.
  function tx(g, x, y, str, o) {
    o = o || {};
    var fs = o.size || 15;
    var t = B.svg("text", { x: f1(x), y: f1(y), "font-size": fs, "text-anchor": o.anchor || "start" }, g);
    if (o.cls) t.setAttribute("class", o.cls);
    if (o.fill) t.style.fill = o.fill;
    var shift = 0;
    String(str).split(/(_\{[^}]*\}|\^\{[^}]*\}|\*[^*]+\*)/).forEach(function (p) {
      if (!p) return;
      var s = B.svg("tspan", {}, t), want = 0, body = p;
      if (p.charAt(0) === "_" && p.charAt(1) === "{") {
        want = 0.32 * fs; body = p.slice(2, -1); s.setAttribute("font-size", f1(0.72 * fs));
      } else if (p.charAt(0) === "^" && p.charAt(1) === "{") {
        want = -0.42 * fs; body = p.slice(2, -1); s.setAttribute("font-size", f1(0.72 * fs));
      } else if (p.charAt(0) === "*" && p.length > 2) {
        body = p.slice(1, -1); s.setAttribute("class", "m");
      }
      if (want !== shift) { s.setAttribute("dy", f1(want - shift)); shift = want; }
      s.textContent = body;
    });
    return t;
  }
  // Axes for a plot in the box [x0, x1] x [y0, y1] (y0 at the top), with ticks.
  function axes(g, x0, x1, y0, y1, xt, yt, fs) {
    fs = fs || 13;
    line(g, [[x0, y0 - 4], [x0, y1], [x1, y1]], { "class": "ax", "stroke-width": 1.2 });
    xt.forEach(function (t) { tx(g, t[0], y1 + fs + 4, t[1], { size: fs, anchor: "middle", cls: "t-m" }); });
    yt.forEach(function (t) {
      line(g, [[x0, t[0]], [x1, t[0]]], { "class": "grid", "stroke-width": 1 });
      tx(g, x0 - 6, t[0] + 4, t[1], { size: fs, anchor: "end", cls: "t-m" });
    });
  }
  // Redraws a figure when its layout changes between wide and narrow.
  function live(F, draw) {
    var last = narrow(F);
    window.addEventListener("resize", function () {
      var n = narrow(F);
      if (n !== last) { last = n; draw(); }
    });
    draw();
  }
  function pressed(buttons, which) {
    Array.prototype.forEach.call(buttons, function (o) { o.setAttribute("aria-pressed", o === which ? "true" : "false"); });
  }
  function guard(fn) { try { fn(); } catch (e) { if (window.console) window.console.error(e); } }

  // ---- colour ------------------------------------------------------------------------------------------------------

  function cssVar(name, fallback) {
    var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  }
  function hexRGB(h) {
    h = h.replace("#", "");
    if (h.length === 3) h = h.replace(/(.)/g, "$1$1");
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function enc(v) { v = clamp(v, 0, 1); return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; }
  function dec(v) { return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  function css(lin) {
    return "rgb(" + Math.round(255 * enc(lin[0])) + "," + Math.round(255 * enc(lin[1])) + "," + Math.round(255 * enc(lin[2])) + ")";
  }
  // Into the sRGB gamut without turning the hue: a negative channel is lifted by mixing toward the colour's own
  // luminance, then a channel above 1 scales the whole colour down.
  function gamut(c) {
    var Y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    var lo = Math.min(c[0], c[1], c[2]);
    if (lo < 0) {
      if (Y <= 0) return [0, 0, 0];
      var t = Y / (Y - lo);
      c = [Y + t * (c[0] - Y), Y + t * (c[1] - Y), Y + t * (c[2] - Y)];
    }
    var hi = Math.max(c[0], c[1], c[2]);
    return hi > 1 ? [c[0] / hi, c[1] / hi, c[2] / hi] : c;
  }

  // ---- Figure 6.2: the stack, as a cross-section and as a tree -----------------------------------------------------

  guard(function () {
    var F = setup("fig-6-2");
    if (!F) return;
    var TINT = { metal: "#c3c9d4", gloss: "#dcb88f", sss: "#ee9b86", trans: "#94cde9", white: "#e6eaf2" };
    function draw() {
      var nar = narrow(F);
      var W = nar ? 380 : 760, H = nar ? 590 : 330;
      var fr = frame(F, W, H), g = fr.g, defs = fr.defs;
      var aY = arrowHead(defs, "f-y"), aB = arrowHead(defs, "f-b");
      var rnd = B.rng(62);
      var x0 = 16, x1 = nar ? 364 : 470, w = x1 - x0;
      var yC = 132, yB = 202, yE = 252;
      function X(f) { return x0 + f * w; }
      var cuts = [0, 0.24, 0.56, 0.78, 1];
      var i;

      // the base: metal, gloss over diffuse, subsurface, transmission
      var gid = "g6m-" + (uid++);
      var lg = B.svg("linearGradient", { id: gid, x1: 0, y1: 0, x2: 1, y2: 1 }, defs);
      B.svg("stop", { offset: 0, "stop-color": "#d5dae3" }, lg);
      B.svg("stop", { offset: 0.5, "stop-color": "#7f8799" }, lg);
      B.svg("stop", { offset: 1, "stop-color": "#b9bfcb" }, lg);
      B.svg("rect", { x: X(0), y: yB, width: X(cuts[1]) - X(0), height: yE - yB, fill: "url(#" + gid + ")" }, g);
      B.svg("rect", { x: X(cuts[1]), y: yB, width: X(cuts[2]) - X(cuts[1]), height: yE - yB, fill: TINT.gloss, "fill-opacity": 0.3 }, g);
      B.svg("rect", { x: X(cuts[2]), y: yB, width: X(cuts[3]) - X(cuts[2]), height: yE - yB, fill: TINT.sss, "fill-opacity": 0.28 }, g);
      B.svg("rect", { x: X(cuts[3]), y: yB, width: X(cuts[4]) - X(cuts[3]), height: yE - yB, fill: TINT.trans, "fill-opacity": 0.16 }, g);
      for (i = 0; i < 26; i++) {
        B.svg("circle", { cx: f1(X(cuts[1]) + 6 + rnd() * (X(cuts[2]) - X(cuts[1]) - 12)), cy: f1(yB + 10 + rnd() * (yE - yB - 15)),
          r: 2, fill: TINT.gloss, "fill-opacity": 0.85 }, g);
      }
      var wx = X(cuts[2]) + 0.35 * (X(cuts[3]) - X(cuts[2])), wy = yB + 3, walk = [[wx, wy]];
      for (i = 0; i < 10; i++) {
        wx = clamp(wx + (rnd() - 0.45) * 20, X(cuts[2]) + 6, X(cuts[3]) - 6);
        wy = clamp(wy + (i < 6 ? rnd() * 12 : -rnd() * 14), yB + 4, yE - 5);
        walk.push([wx, wy]);
      }
      walk.push([wx, yB + 1]);
      line(g, walk, { "class": "nf", stroke: TINT.sss, "stroke-width": 1.3 });
      line(g, [[X(0), yB], [X(1), yB]], { "class": "surf", "stroke-width": 1.4 });
      line(g, [[X(cuts[1]), yB], [X(cuts[2]), yB]], { "class": "nf", stroke: TINT.gloss, "stroke-width": 2.4 });

      // the thin film, on the whole base's interface, metal and dielectric alike
      var fid = "g6f-" + (uid++);
      // (in user space: a horizontal line has no height for a bounding-box gradient to span)
      var fg = B.svg("linearGradient", { id: fid, gradientUnits: "userSpaceOnUse", x1: X(0), y1: 0, x2: X(1), y2: 0 }, defs);
      ["#d36bd8", "#e8c35a", "#5fd18a", "#5aa8e8", "#d36bd8", "#e8c35a", "#5fd18a", "#5aa8e8", "#d36bd8"].forEach(function (c, k) {
        B.svg("stop", { offset: (k / 8).toFixed(3), "stop-color": c }, fg);
      });
      line(g, [[X(0), yB - 2.5], [X(1), yB - 2.5]], { "class": "nf", stroke: "url(#" + fid + ")", "stroke-width": 3.5 });
      tx(g, X(0.12), yB - 12, "thin film", { size: 12, anchor: "middle", cls: "t-m" });

      // the coat, covering part of the surface
      var cEnd = 0.86;
      B.svg("rect", { x: X(0), y: yC, width: X(cEnd) - X(0), height: yB - yC, "class": "f-w", "fill-opacity": 0.07 }, g);
      line(g, [[X(0), yC], [X(cEnd), yC], [X(cEnd), yB]], { "class": "surf nf", "stroke-width": 1.4 });
      tx(g, nar ? X(1) : X(cEnd), yC - 8, "coat, *w*_{C}", { size: 14, anchor: "end" });

      // the fibres, covering another part
      for (var fx = X(0.03); fx < X(0.31); fx += 5.5) {
        var tip = [fx + (rnd() - 0.5) * 12, yC - 16 - rnd() * 12];
        B.svg("path", { d: "M" + f1(fx) + " " + yC + "Q" + f1(fx + (rnd() - 0.5) * 8) + " " + f1(yC - 10) + " " + f1(tip[0]) + " " + f1(tip[1]),
          "class": "s-w nf", "stroke-width": 1, opacity: 0.55 }, g);
      }
      tx(g, X(0.01), yC - 64, "fuzz, *w*_{F}", { size: 14 });
      var fz = [X(0.15), yC - 14];
      line(g, [[X(0) + 2, yC - 40], fz], { "class": "s-y nf", "stroke-width": 1.6, "marker-end": aY });
      line(g, [fz, [X(0.28), yC - 46]], { "class": "s-b nf", "stroke-width": 1.5, opacity: 0.9, "marker-end": aB });

      // emission, beneath the coat
      [0.70, 0.76].forEach(function (f) {
        var ex = X(f), pts = [];
        for (var s = 0; s <= 1.0001; s += 0.05) pts.push([ex + 3 * Math.sin(s * 4 * PI), yB - 3 - 34 * s]);
        line(g, pts, { "class": "s-y nf", "stroke-width": 1.4, "marker-end": aY });
      });
      tx(g, X(0.73), yB - 46, "emission", { size: 12, anchor: "middle", cls: "t-y" });

      // the ray: 50 degrees outside, refracted by Snell's law into a coat of index 1.5
      var th = 50 * DEG, tht = Math.asin(Math.sin(th) / 1.5), hC = yB - yC;
      var P = [X(0.42), yC], L = (yC - 22) / Math.cos(th);
      var Q = [P[0] + hC * Math.tan(tht), yB], R = [Q[0] + hC * Math.tan(tht), yC];
      line(g, [[P[0], yC - 48], [P[0], yC + 34]], { "class": "ax", "stroke-width": 1, "stroke-dasharray": "3 3" });
      line(g, [[P[0] - L * Math.sin(th), yC - L * Math.cos(th)], P], { "class": "s-y nf", "stroke-width": 2.2, "marker-end": aY });
      line(g, [P, [P[0] + 96 * Math.sin(th), yC - 96 * Math.cos(th)]], { "class": "s-b nf", "stroke-width": 1.8, "marker-end": aB });
      line(g, [P, Q], { "class": "s-y nf", "stroke-width": 1.8, opacity: 0.85 });
      line(g, [Q, R], { "class": "s-b nf", "stroke-width": 1.8, opacity: 0.85 });
      line(g, [R, [R[0] + 96 * Math.sin(th), yC - 96 * Math.cos(th)]], { "class": "s-b nf", "stroke-width": 1.8, "marker-end": aB });
      var ra = 24;
      B.svg("path", { d: "M" + f1(P[0]) + " " + f1(yC - ra) + "A" + ra + " " + ra + " 0 0 0 " + f1(P[0] - ra * Math.sin(th)) + " " + f1(yC - ra * Math.cos(th)),
        "class": "s-m nf", "stroke-width": 1 }, g);
      B.svg("path", { d: "M" + f1(P[0]) + " " + f1(yC + ra) + "A" + ra + " " + ra + " 0 0 0 " + f1(P[0] + ra * Math.sin(tht)) + " " + f1(yC + ra * Math.cos(tht)),
        "class": "s-m nf", "stroke-width": 1 }, g);
      tx(g, P[0] - 10, yC - 30, "50°", { size: 12, anchor: "end", cls: "t-m" });
      tx(g, P[0] - 5, yC + 46, "30.7°", { size: 12, anchor: "end", cls: "t-m" });

      // the patches' names
      var names = [["metal", TINT.metal], [nar ? "gloss over|diffuse" : "gloss over diffuse", TINT.gloss], ["subsurface", TINT.sss], ["transmission", TINT.trans]];
      names.forEach(function (n, k) {
        var cx = (X(cuts[k]) + X(cuts[k + 1])) / 2;
        n[0].split("|").forEach(function (part, j) { tx(g, cx, yE + 18 + 15 * j, part, { size: nar ? 12 : 13, anchor: "middle", fill: n[1] }); });
      });

      // the tree of (6.2): each operation's second operand to its right, its first beneath it
      var tx0 = nar ? 20 : 500, ty0 = nar ? 336 : 46, dy = nar ? 40 : 42, dx = 14;
      tx(g, tx0, ty0 - 24, "the tree of (6.2)", { size: 13, cls: "t-m" });
      var rows = [["layer", "fuzz, *w*_{F}", TINT.white], ["layer", "coat, *w*_{C}", TINT.white], ["mix", "metal, *m*", TINT.metal],
        ["mix", "transmission, *w*_{T}", TINT.trans], ["mix", "subsurface, *w*_{S}", TINT.sss], ["layer", "gloss", TINT.gloss]];
      rows.forEach(function (r, k) {
        var nx = tx0 + k * dx, ny = ty0 + k * dy;
        B.svg("rect", { x: nx, y: ny - 15, width: 52, height: 22, rx: 4, "class": "ax", "stroke-width": 1.2 }, g);
        tx(g, nx + 26, ny + 1, r[0], { size: 14, anchor: "middle", cls: "lab" });
        line(g, [[nx + 52, ny - 4], [nx + 66, ny - 4]], { "class": "ax", "stroke-width": 1 });
        tx(g, nx + 71, ny + 1, r[1], { size: 14, fill: r[2] });
        if (k < rows.length - 1) line(g, [[nx + 10, ny + 7], [nx + 10, ny + dy - 4], [nx + dx, ny + dy - 4]], { "class": "ax nf", "stroke-width": 1 });
      });
      var last = rows.length - 1, lx = tx0 + last * dx + 10, ly = ty0 + last * dy + 7;
      line(g, [[lx, ly], [lx, ly + 18]], { "class": "ax", "stroke-width": 1 });
      tx(g, lx, ly + 34, "diffuse", { size: 13, anchor: "middle", fill: TINT.gloss });
    }
    live(F, draw);
  });

  // ---- Figure 6.3: the adding equation as a sum over round trips ---------------------------------------------------

  guard(function () {
    var F = setup("fig-6-3");
    if (!F) return;
    function draw() {
      var nar = narrow(F);
      var W = nar ? 380 : 760, H = nar ? 380 : 300;
      var fr = frame(F, W, H), g = fr.g;
      var aY = arrowHead(fr.defs, "f-y"), aB = arrowHead(fr.defs, "f-b");
      var yI = 110, yS = 210, x0 = nar ? 12 : 30, x1 = W - (nar ? 12 : 20);
      var dx = nar ? 66 : 100, n = nar ? 2 : 3, q = 0.45, fs = nar ? 12 : 14;
      var p0 = nar ? 78 : 140, out = 0.8 * dx;
      B.svg("rect", { x: x0, y: yS, width: x1 - x0, height: 28, "class": "f-t", "fill-opacity": 0.25 }, g);
      line(g, [[x0, yS], [x1, yS]], { "class": "s-t nf", "stroke-width": 1.6 });
      line(g, [[x0, yI], [x1, yI]], { "class": "surf", "stroke-width": 1.6 });
      line(g, [[p0 - out, 22], [p0, yI]], { "class": "s-y nf", "stroke-width": 2.2, "marker-end": aY });
      line(g, [[p0, yI], [p0 + out, 22]], { "class": "s-b nf", "stroke-width": 2, "marker-end": aB });
      tx(g, p0 + out, 14, "*R*_{12}", { size: fs, anchor: "middle", cls: "t-b" });
      var labels = ["*T*_{12}*E*_{sub}*T*_{21}", "× *R*_{21}*E*_{sub}", "× (*R*_{21}*E*_{sub})^{2}"];
      for (var k = 0; k < n; k++) {
        var P = p0 + k * dx, S = P + dx / 2, Pn = P + dx, wk = Math.pow(q, k);
        line(g, [[P, yI], [S, yS], [Pn, yI]], { "class": "s-y nf", "stroke-width": 1.8, opacity: (0.25 + 0.6 * wk).toFixed(2) });
        line(g, [[Pn, yI], [Pn + out, 22]], { "class": "s-b nf", "stroke-width": 2, opacity: (0.3 + 0.7 * wk).toFixed(2), "marker-end": aB });
        tx(g, Pn + out, 14, labels[k], { size: fs, anchor: "middle", cls: "t-b" });
        B.svg("circle", { cx: S, cy: yS, r: 3, "class": "f-t" }, g);
      }
      tx(g, p0 + n * dx + out + (nar ? 26 : 36), 34, "…", { size: 20, anchor: "middle", cls: "t-b" });
      if (nar) {
        tx(g, x0, yS + 52, "interface: *R*_{12}, *T*_{12} from above,", { size: 13, cls: "t-m" });
        tx(g, x0, yS + 70, "*R*_{21}, *T*_{21} from below", { size: 13, cls: "t-m" });
        tx(g, x0, yS + 92, "substrate: albedo *E*_{sub}", { size: 13, cls: "t-t" });
        tx(g, W / 2, 334, "*E* = *R*_{12} + *T*_{12}*E*_{sub}*T*_{21}", { size: 15, anchor: "middle" });
        tx(g, W / 2, 360, "× [1 + *R*_{21}*E*_{sub} + (*R*_{21}*E*_{sub})^{2} + …]", { size: 15, anchor: "middle" });
      } else {
        tx(g, x1, yI - 14, "interface: *R*_{12}, *T*_{12} from above", { size: 14, anchor: "end", cls: "t-m" });
        tx(g, x1, yI + 24, "*R*_{21}, *T*_{21} from below", { size: 14, anchor: "end", cls: "t-m" });
        tx(g, x1, yS + 50, "substrate, albedo *E*_{sub}", { size: 14, anchor: "end", cls: "t-t" });
        tx(g, W / 2 - 60, 286, "*E* = *R*_{12} + *T*_{12}*E*_{sub}*T*_{21} [1 + *R*_{21}*E*_{sub} + (*R*_{21}*E*_{sub})^{2} + …]", { size: 16, anchor: "middle" });
      }
    }
    live(F, draw);
  });

  // ---- Figure 6.4: light trapped in a coat ----------------------------------------------------------------------

  guard(function () {
    var F = setup("fig-6-4");
    if (!F) return;
    var input = $("eta64"), out = $("eta64o");
    // base colours, as sRGB
    var SW = [[0.78, 0.16, 0.13], [0.88, 0.47, 0.12], [0.86, 0.76, 0.22], [0.24, 0.58, 0.29], [0.16, 0.33, 0.72],
      [0.47, 0.22, 0.62], [0.5, 0.5, 0.5]];
    function draw() {
      var eta = parseFloat(input.value);
      out.textContent = eta.toFixed(2);
      var nar = narrow(F);
      var W = nar ? 380 : 760, H = nar ? 690 : 380;
      var fr = frame(F, W, H), g = fr.g;
      var aB = arrowHead(fr.defs, "f-b");
      var fb = fbar(eta), K = 1 - (1 - fb) / (eta * eta), thc = Math.asin(1 / eta), F0 = fresnel(1, eta);
      var inside = 1 / (eta * eta);

      // the slab, and one ray for each equal share of a diffuse base's light
      var sx0 = nar ? 10 : 20, sx1 = 370, yT = 120, yb = 236, hgt = yb - yT, px = (sx0 + sx1) / 2, N = 9;
      var cid = "c64-" + (uid++);
      var cp = B.svg("clipPath", { id: cid }, fr.defs);
      B.svg("rect", { x: sx0, y: 8, width: sx1 - sx0, height: yb + 30 - 8 }, cp);
      var gs = B.svg("g", { "clip-path": "url(#" + cid + ")" }, g);
      B.svg("rect", { x: sx0, y: yT, width: sx1 - sx0, height: hgt, "class": "f-w", "fill-opacity": 0.07 }, gs);
      B.svg("rect", { x: sx0, y: yb, width: sx1 - sx0, height: 30, "class": "f-t", "fill-opacity": 0.3 }, gs);
      for (var side = -1; side <= 1; side += 2) {
        for (var k = 0; k < N; k++) {
          var th = Math.asin(Math.sqrt((k + 0.5) / N)), xt = px + side * hgt * Math.tan(th);
          if (th < thc) {
            var tho = Math.asin(Math.min(1, eta * Math.sin(th))), Ft = fresnel(Math.cos(th), 1 / eta), Lo = 76;
            line(gs, [[px, yb], [xt, yT]], { "class": "s-b nf", "stroke-width": 1.6, opacity: 0.9 });
            line(gs, [[xt, yT], [xt + side * Lo * Math.sin(tho), yT - Lo * Math.cos(tho)]],
              { "class": "s-b nf", "stroke-width": 1.6, opacity: (0.3 + 0.7 * (1 - Ft)).toFixed(2), "marker-end": aB });
          } else {
            line(gs, [[px, yb], [xt, yT], [xt + side * hgt * Math.tan(th), yb]], { "class": "s-w nf", "stroke-width": 1.2, opacity: 0.38 });
          }
        }
      }
      [-1, 1].forEach(function (s) {
        line(gs, [[px, yb], [px + s * hgt * Math.tan(thc), yT]], { "class": "ax", "stroke-width": 1.2, "stroke-dasharray": "5 4" });
      });
      line(gs, [[sx0, yT], [sx1, yT]], { "class": "surf", "stroke-width": 1.6 });
      line(gs, [[sx0, yb], [sx1, yb]], { "class": "s-t nf", "stroke-width": 1.6 });
      B.svg("circle", { cx: px, cy: yb, r: 3.5, "class": "f-t" }, g);
      var ly = yb + 52;
      tx(g, sx0, ly, "inside the " + (thc / DEG).toFixed(1) + "° cone: " + Math.round(100 * inside) + "% of the light; " +
        (100 * (1 - fb) * inside).toFixed(0) + "% leaves", { size: 13, cls: "t-b" });
      tx(g, sx0, ly + 20, "outside it: " + Math.round(100 * (1 - inside)) + "%, totally reflected", { size: 13, cls: "t-m" });
      tx(g, sx0, ly + 40, "returned to the base in all: *K* = " + K.toFixed(3), { size: 13 });

      // the fraction of the base's albedo that survives, against that albedo
      var X0 = nar ? 52 : 450, X1 = nar ? 360 : 740, Y0 = nar ? 370 : 36, Y1 = nar ? 540 : 236;
      function px2(e) { return X0 + (X1 - X0) * e; }
      function py2(v) { return Y1 - (Y1 - Y0) * v; }
      axes(g, X0, X1, Y0, Y1, [[px2(0), "0"], [px2(0.5), "0.5"], [px2(1), "1"]],
        [[py2(0.25), "0.25"], [py2(0.5), "0.5"], [py2(0.75), "0.75"], [py2(1), "1"]]);
      tx(g, (X0 + X1) / 2, Y1 + 36, "base albedo *E*_{b}", { size: 14, anchor: "middle", cls: "t-m" });
      tx(g, X0 + 8, Y0 + 2, "Δ", { size: 16, cls: "t-t" });
      tx(g, X1, py2(1) - 6, "bare", { size: 12, anchor: "end", cls: "t-m" });
      var pts = [];
      for (var e = 0; e <= 1.0001; e += 0.02) pts.push([px2(e), py2((1 - K) / (1 - e * K))]);
      line(g, pts, { "class": "s-t nf", "stroke-width": 2.4 });
      var d5 = (1 - K) / (1 - 0.5 * K);
      B.svg("circle", { cx: px2(0.5), cy: py2(d5), r: 3.5, "class": "f-t" }, g);
      tx(g, px2(0.5) + 8, py2(d5) + 18, "Δ = " + d5.toFixed(2), { size: 13, cls: "t-t" });

      // colours bare and under the coat, at normal incidence, without the coat's own reflection
      var SX0 = nar ? 20 : 450, SX1 = nar ? 360 : 740, SY = nar ? 620 : 306, gap = 6;
      var sw = (SX1 - SX0 - gap * (SW.length - 1)) / SW.length;
      tx(g, SX0, SY - 10, "bare, then under the coat", { size: 13, cls: "t-m" });
      SW.forEach(function (c, j) {
        var x = SX0 + j * (sw + gap);
        var lin = c.map(dec);
        var coated = lin.map(function (v) { return (1 - F0) * v * (1 - K) / (1 - v * K); });
        B.svg("rect", { x: f1(x), y: SY, width: f1(sw), height: 26, fill: css(lin) }, g);
        B.svg("rect", { x: f1(x), y: SY + 26, width: f1(sw), height: 26, fill: css(coated) }, g);
      });
      F.read.innerHTML = "A coat of index " + eta.toFixed(2) + ": light outside the " + (thc / DEG).toFixed(1) +
        "° escape cone is totally reflected (<b>" + (100 * (1 - inside)).toFixed(1) + "%</b> of a diffuse base's light), and " +
        (100 * fb * inside).toFixed(1) + "% more is reflected inside it, so <b>K = " + K.toFixed(3) + "</b>. A base of albedo 0.5 shows <b>" +
        (0.5 * d5).toFixed(3) + "</b> through the coat.";
    }
    input.addEventListener("input", draw);
    live(F, draw);
  });

  // ---- Figure 6.5: where a coated base's light goes ---------------------------------------------------------------

  guard(function () {
    var F = setup("fig-6-5");
    if (!F) return;
    var nI = $("n65"), cI = $("c65"), eI = $("e65");
    var buttons = F.fig.querySelectorAll("button[data-mode]");
    var mode = "dark", cache = {};
    // The integrals over the inside of the coat that the exact solution needs, and the albedo-scaled model's average
    // transmittance over outside directions.
    function integrals(eta, tau) {
      var key = eta.toFixed(3) + "|" + tau.toFixed(4);
      if (cache[key]) return cache[key];
      var N = 600, eps = 0, kap = 0, tbar = 0;
      for (var i = 0; i < N; i++) {
        var mu = (i + 0.5) / N, wgt = 2 * mu / N;
        var Fi = fresnel(mu, 1 / eta), a = Math.exp(-tau / mu);
        eps += a * (1 - Fi) * wgt;
        kap += a * a * Fi * wgt;
        tbar += Math.exp(-tau / Math.sqrt(1 - (1 - mu * mu) / (eta * eta))) * wgt;
      }
      return (cache[key] = { eps: eps, kap: kap, tbar: tbar, K: internalK(eta) });
    }
    function split(m, mu, eta, tau, rho, I) {
      var Fo = fresnel(mu, eta);
      var To = Math.exp(-tau / Math.sqrt(1 - (1 - mu * mu) / (eta * eta)));
      var base;
      if (m === "scale") base = (1 - Fo) * To * I.tbar * rho;
      else if (m === "dark") base = (1 - Fo) * To * I.tbar * rho * (1 - I.K) / (1 - rho * I.K * Math.exp(-2 * tau));
      else base = (1 - Fo) * To * rho * I.eps / (1 - rho * I.kap);
      return [Fo, base];
    }
    function draw() {
      var eta = parseFloat(nI.value), col = parseFloat(cI.value), rho = parseFloat(eI.value);
      $("n65o").textContent = eta.toFixed(2);
      $("c65o").textContent = col.toFixed(2);
      $("e65o").textContent = rho.toFixed(2);
      var tau = -0.5 * Math.log(col), I = integrals(eta, tau);
      var nar = narrow(F);
      var W = nar ? 380 : 760, H = nar ? 440 : 340;
      var fr = frame(F, W, H), g = fr.g;
      var X0 = nar ? 50 : 76, X1 = nar ? 364 : 590, Y0 = 24, Y1 = nar ? 260 : 270;
      function px(d) { return X0 + (X1 - X0) * d / 90; }
      function py(v) { return Y1 - (Y1 - Y0) * v; }
      var lo = [], mid = [], top = [], ex = [];
      for (var d = 0; d <= 90; d += 1) {
        var mu = Math.cos(Math.min(d, 89.9) * DEG);
        var s = split(mode, mu, eta, tau, rho, I), e = split("exact", mu, eta, tau, rho, I);
        lo.push([px(d), py(s[0])]);
        mid.push([px(d), py(s[0] + s[1])]);
        ex.push([px(d), py(e[0] + e[1])]);
      }
      var base = [[px(0), py(0)]].concat(lo, [[px(90), py(0)]]);
      B.svg("path", { d: B.path(base) + "Z", "class": "f-w", "fill-opacity": 0.5 }, g);
      B.svg("path", { d: B.path(lo.concat(mid.slice().reverse())) + "Z", "class": "f-t", "fill-opacity": 0.72 }, g);
      B.svg("path", { d: B.path(mid.concat([[px(90), py(1)], [px(0), py(1)]])) + "Z", "class": "f-m", "fill-opacity": 0.2 }, g);
      axes(g, X0, X1, Y0, Y1, [[px(0), "0°"], [px(30), "30°"], [px(60), "60°"], [px(90), "90°"]],
        [[py(0.25), "0.25"], [py(0.5), "0.5"], [py(0.75), "0.75"], [py(1), "1"]]);
      line(g, mid, { "class": "s-t nf", "stroke-width": 1.6 });
      if (mode !== "exact") line(g, ex, { "class": "s-w nf", "stroke-width": 2, "stroke-dasharray": "6 5" });
      tx(g, (X0 + X1) / 2, Y1 + 38, "angle of view, *θ*_{o}", { size: 14, anchor: "middle", cls: "t-m" });
      var LX = nar ? X0 : 612, LY = nar ? Y1 + 62 : 60;
      function slot(k) { return nar ? [LX + (k % 2) * 160, LY + Math.floor(k / 2) * 24] : [LX, LY + 26 * k]; }
      var leg = [["f-w", 0.5, "the coat reflects"], ["f-t", 0.72, "the base returns"], ["f-m", 0.2, "absorbed"]];
      leg.forEach(function (l, k) {
        var s = slot(k);
        B.svg("rect", { x: s[0], y: s[1] - 11, width: 14, height: 14, "class": l[0], "fill-opacity": l[1] }, g);
        tx(g, s[0] + 20, s[1] + 1, l[2], { size: 13, cls: "t-m" });
      });
      var es = slot(3);
      line(g, [[es[0], es[1] - 4], [es[0] + 14, es[1] - 4]], { "class": "s-w nf", "stroke-width": 2, "stroke-dasharray": "4 3" });
      tx(g, es[0] + 20, es[1] + 1, "exact total", { size: 13, cls: "t-m" });
      var s0 = split(mode, 1, eta, tau, rho, I), e0 = split("exact", 1, eta, tau, rho, I);
      F.read.innerHTML = "At normal incidence the coat reflects <b>" + (100 * s0[0]).toFixed(1) + "%</b>, the base returns <b>" +
        (100 * s0[1]).toFixed(1) + "%</b> through it, and <b>" + (100 * (1 - s0[0] - s0[1])).toFixed(1) +
        "%</b> is absorbed. The exact solution reflects <b>" + (100 * (e0[0] + e0[1])).toFixed(1) + "%</b> in all.";
    }
    [nI, cI, eI].forEach(function (el) { el.addEventListener("input", draw); });
    Array.prototype.forEach.call(buttons, function (b) {
      b.addEventListener("click", function () { mode = b.getAttribute("data-mode"); pressed(buttons, b); draw(); });
    });
    live(F, draw);
  });

  // ---- Figure 6.6: the angular shape of the exact solution ----------------------------------------------------------

  guard(function () {
    var F = setup("fig-6-6");
    if (!F) return;
    function draw() {
      var nar = narrow(F);
      var W = nar ? 380 : 760, H = nar ? 560 : 300;
      var fr = frame(F, W, H), g = fr.g;
      var eta = 1.5, fb = fbar(eta), F0 = fresnel(1, eta);
      var cx = nar ? 190 : 210, cy = nar ? 226 : 262, R = nar ? 168 : 210;
      line(g, [[cx - R - 8, cy], [cx + R + 8, cy]], { "class": "surf", "stroke-width": 1.4 });
      [30, 60, 80].forEach(function (a) {
        [-1, 1].forEach(function (s) {
          line(g, [[cx, cy], [cx + s * R * Math.sin(a * DEG), cy - R * Math.cos(a * DEG)]], { "class": "grid", "stroke-width": 1 });
        });
        tx(g, cx + (R + 6) * Math.sin(a * DEG), cy - (R + 6) * Math.cos(a * DEG), a + "°", { size: 12, cls: "t-m", anchor: "start" });
      });
      line(g, [[cx, cy], [cx, cy - R - 4]], { "class": "ax", "stroke-dasharray": "4 4" });
      // the BRDF over the light's direction, both scaled alike: weighted by the cosine they have the same integral
      var s = 0.92 * R / (1 - F0), exact = [], scaled = [];
      for (var d = -90; d <= 90; d += 0.5) {
        var th = d * DEG, c = Math.cos(th), Fi = c > 1e-6 ? fresnel(c, eta) : 1;
        var re = s * (1 - Fi), ra = s * (1 - fb);
        exact.push([cx + re * Math.sin(th), cy - re * c]);
        scaled.push([cx + ra * Math.sin(th), cy - ra * c]);
      }
      line(g, scaled, { "class": "s-w nf", "stroke-width": 2, "stroke-dasharray": "6 5" });
      line(g, exact, { "class": "s-t nf", "stroke-width": 2.6 });
      var lx = nar ? 12 : 16;
      tx(g, lx, 22, "exact, (6.11)", { size: 14, cls: "t-t" });
      tx(g, lx, 42, "albedo scaled, with darkening", { size: 14, cls: "t-m" });
      line(g, [[lx + (nar ? 214 : 214), 37], [lx + 244, 37]], { "class": "s-w nf", "stroke-width": 2, "stroke-dasharray": "5 4" });
      tx(g, cx, cy + 20, "direction of the light", { size: 13, anchor: "middle", cls: "t-m" });

      var X0 = nar ? 52 : 470, X1 = nar ? 360 : 740, Y0 = nar ? 300 : 30, Y1 = nar ? 500 : 236;
      function px(a) { return X0 + (X1 - X0) * a / 90; }
      function py(v) { return Y1 - (Y1 - Y0) * v / 1.2; }
      axes(g, X0, X1, Y0, Y1, [[px(0), "0°"], [px(30), "30°"], [px(60), "60°"], [px(90), "90°"]],
        [[py(0.4), "0.4"], [py(0.8), "0.8"], [py(1.2), "1.2"]]);
      line(g, [[X0, py(1)], [X1, py(1)]], { "class": "ax", "stroke-width": 1, "stroke-dasharray": "4 4" });
      var ratio = [];
      for (var a = 0; a <= 90; a += 0.5) {
        var ca = Math.cos(a * DEG);
        ratio.push([px(a), py((1 - (ca > 1e-6 ? fresnel(ca, eta) : 1)) / (1 - fb))]);
      }
      line(g, ratio, { "class": "s-t nf", "stroke-width": 2.4 });
      [0, 60, 80].forEach(function (a) {
        var v = (1 - fresnel(Math.cos(a * DEG), eta)) / (1 - fb);
        B.svg("circle", { cx: px(a), cy: py(v), r: 3.5, "class": "f-t" }, g);
        tx(g, px(a) + (a === 80 ? -8 : 6), py(v) + (a === 0 ? -10 : a === 80 ? 4 : -10), v.toFixed(3),
          { size: 13, cls: "t-t", anchor: a === 80 ? "end" : "start" });
      });
      tx(g, (X0 + X1) / 2, Y1 + 36, "angle of the light, *θ*_{i}", { size: 14, anchor: "middle", cls: "t-m" });
      tx(g, X0 + 10, py(0.3), "exact over albedo scaled, (6.12)", { size: 13, cls: "t-m" });
    }
    live(F, draw);
  });

  // ---- Figure 6.7: the sheen lobe as a linearly transformed cosine ------------------------------------------------

  guard(function () {
    var F = setup("fig-6-7");
    if (!F) return;
    var aI = $("a67"), bI = $("b67");
    var N = 420, golden = 0.6180339887, cosPts = [];
    for (var i = 0; i < N; i++) {
      var u1 = (i + 0.5) / N, u2 = (i * golden) % 1, r = Math.sqrt(u1), ph = 2 * PI * u2;
      cosPts.push([r * Math.cos(ph), r * Math.sin(ph), Math.sqrt(1 - u1)]);
    }
    // (6.18): w = M^-1 omega, D = w_z a^2 / (pi |w|^4).
    function D(x, y, z, a, b) {
      var wx = a * x + b * z, wy = a * y, wz = z;
      if (wz <= 0) return 0;
      var l2 = wx * wx + wy * wy + wz * wz;
      return wz * a * a / (PI * l2 * l2);
    }
    var plate = hexRGB(cssVar("--plate", "#1c2230")), pink = hexRGB(cssVar("--p-pink", "#ee8bc4"));
    function ramp(t) {
      var c = t < 0.7 ? [0, 1, 2].map(function (k) { return plate[k] + (pink[k] - plate[k]) * t / 0.7; })
        : [0, 1, 2].map(function (k) { return pink[k] + (255 - pink[k]) * (t - 0.7) / 0.3; });
      return c;
    }
    function draw() {
      var a = parseFloat(aI.value), b = parseFloat(bI.value);
      $("a67o").textContent = a.toFixed(2);
      $("b67o").textContent = b.toFixed(2);
      var nar = narrow(F);
      var W = nar ? 380 : 760, H = nar ? 632 : 330;
      var fr = frame(F, W, H), g = fr.g;

      // the integral over the hemisphere, and where D peaks
      var NM = 300, NP = 160, sum = 0, best = 0, bestMu = 1;
      for (var im = 0; im < NM; im++) {
        var mu = (im + 0.5) / NM, st = Math.sqrt(1 - mu * mu);
        for (var ip = 0; ip < NP; ip++) {
          var p = 2 * PI * (ip + 0.5) / NP, v = D(st * Math.cos(p), st * Math.sin(p), mu, a, b);
          sum += v;
          if (v > best) { best = v; bestMu = mu; }
        }
      }
      sum *= (1 / NM) * (2 * PI / NP);

      // a slice through the plane of the view's azimuth
      var cx = nar ? 190 : 196, cy = nar ? 236 : 268, R = nar ? 168 : 176;
      line(g, [[cx - R - 6, cy], [cx + R + 6, cy]], { "class": "surf", "stroke-width": 1.4 });
      B.svg("path", { d: "M" + (cx - R) + " " + cy + "A" + R + " " + R + " 0 0 1 " + (cx + R) + " " + cy, "class": "grid nf", "stroke-width": 1 }, g);
      line(g, [[cx, cy], [cx, cy - R]], { "class": "ax", "stroke-dasharray": "4 4" });
      var sl = [], dmax = 0, d;
      for (d = -90; d <= 90; d += 0.5) {
        var th = d * DEG, val = D(Math.sin(th), 0, Math.cos(th), a, b);
        sl.push([th, val]);
        if (val > dmax) dmax = val;
      }
      var cosc = [], lobe = [];
      sl.forEach(function (e) {
        var rr = 0.92 * R * e[1] / dmax, rc = 0.92 * R * Math.cos(e[0]);
        lobe.push([cx + rr * Math.sin(e[0]), cy - rr * Math.cos(e[0])]);
        cosc.push([cx + rc * Math.sin(e[0]), cy - rc * Math.cos(e[0])]);
      });
      line(g, cosc, { "class": "s-m nf", "stroke-width": 1.5, "stroke-dasharray": "5 4" });
      B.svg("path", { d: B.path(lobe) + "Z", "class": "s-p f-p", "fill-opacity": 0.2, "stroke-width": 2.2 }, g);
      tx(g, cx - R, cy + 22, "away", { size: 12, cls: "t-m" });
      tx(g, cx + R, cy + 22, "toward the view", { size: 12, anchor: "end", cls: "t-m" });
      tx(g, nar ? 12 : 16, 22, "slice: *D* (pink), the cosine (dashed)", { size: 13, cls: "t-m" });

      // the hemisphere from above, in an equal-area projection, with transformed cosine samples
      var hx = nar ? 190 : 560, hy = nar ? 444 : 160, HR = nar ? 150 : 140, n = 180;
      var cv = document.createElement("canvas");
      cv.width = n; cv.height = n;
      var ctx = cv.getContext("2d"), img = ctx.createImageData(n, n), px, py, k;
      var vals = new Float32Array(n * n), vmax = 0;
      for (py = 0; py < n; py++) {
        for (px = 0; px < n; px++) {
          var u = (px + 0.5) / n * 2 - 1, vv = 1 - (py + 0.5) / n * 2, rho2 = u * u + vv * vv;
          if (rho2 > 1) { vals[py * n + px] = -1; continue; }
          var muz = 1 - rho2, s2 = Math.sqrt(Math.max(0, 1 - muz * muz)), rr2 = Math.sqrt(rho2) || 1;
          var dv = D(s2 * u / rr2, s2 * vv / rr2, muz, a, b);
          vals[py * n + px] = dv;
          if (dv > vmax) vmax = dv;
        }
      }
      for (k = 0; k < n * n; k++) {
        var o = 4 * k;
        if (vals[k] < 0) { img.data[o + 3] = 0; continue; }
        var c = ramp(Math.pow(vals[k] / vmax, 0.55));
        img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      B.svg("image", { href: cv.toDataURL(), x: hx - HR, y: hy - HR, width: 2 * HR, height: 2 * HR }, g);
      B.svg("circle", { cx: hx, cy: hy, r: HR, "class": "ax nf", "stroke-width": 1.2 }, g);
      cosPts.forEach(function (q) {
        var wx = (q[0] - b * q[2]) / a, wy = q[1] / a, wz = q[2], l = Math.sqrt(wx * wx + wy * wy + wz * wz);
        wx /= l; wy /= l; wz /= l;
        var rr = HR * Math.sqrt(Math.max(0, 1 - wz)), h = Math.sqrt(wx * wx + wy * wy) || 1;
        B.svg("circle", { cx: f1(hx + rr * wx / h), cy: f1(hy - rr * wy / h), r: 1.5, "class": "f-v", opacity: 0.9 }, g);
      });
      if (Math.abs(b) < 0.005 && a < Math.sqrt(3) / 2) {
        var ms = a / Math.sqrt(3 * (1 - a * a));
        B.svg("circle", { cx: hx, cy: hy, r: f1(HR * Math.sqrt(1 - ms)), "class": "s-w nf", "stroke-width": 1, "stroke-dasharray": "3 4", opacity: 0.7 }, g);
      }
      B.svg("circle", { cx: hx, cy: hy, r: 2.5, "class": "f-w" }, g);
      tx(g, hx + HR + 4, hy + 4, nar ? "→" : "→ view", { size: 13, cls: "t-m" });
      tx(g, hx, hy + HR + 18, "the hemisphere from above; rim = horizon", { size: 12, anchor: "middle", cls: "t-m" });

      F.read.innerHTML = "Numerically, <b>∫D dω = " + sum.toFixed(3) + "</b> over the hemisphere. D peaks <b>" +
        (Math.acos(bestMu) / DEG).toFixed(0) + "°</b> from the normal, where it is <b>" + (best / D(0, 0, 1, a, b)).toFixed(1) +
        "</b> times its value at the normal.";
    }
    [aI, bI].forEach(function (el) { el.addEventListener("input", draw); });
    live(F, draw);
  });

  // ---- Figure 6.8: the colour of a thin film ----------------------------------------------------------------------

  guard(function () {
    var F = setup("fig-6-8");
    if (!F) return;
    var dI = $("d68"), tI = $("t68"), buttons = F.fig.querySelectorAll("button[data-case]");
    var CASES = {
      soap: { n1: 1, n2: 1.33, n3: 1, gain: 6, name: "A soap film of index 1.33 in air" },
      glass: { n1: 1, n2: 2.0, n3: 1.5, gain: 2.5, name: "A film of index 2.0 on glass of index 1.5" },
      coat: { n1: 1.5, n2: 2.0, n3: 1.5, gain: 6, name: "The same film under a coat of index 1.5 (the film's own reflection)" }
    };
    var which = "soap", DMAX = 3000, NCOL = 240;

    // The CIE 1931 colour-matching functions (Wyman, Sloan and Shirley's multi-lobe fit) under a 6504 K blackbody,
    // every 2 nm.
    function lobe(l, mu, s1, s2) { var t = (l - mu) / (l < mu ? s1 : s2); return Math.exp(-0.5 * t * t); }
    function cmf(l) {
      return [
        1.056 * lobe(l, 599.8, 37.9, 31.0) + 0.362 * lobe(l, 442.0, 16.0, 26.7) - 0.065 * lobe(l, 501.1, 20.4, 26.2),
        0.821 * lobe(l, 568.8, 46.9, 40.5) + 0.286 * lobe(l, 530.9, 16.3, 31.1),
        1.217 * lobe(l, 437.0, 11.8, 36.0) + 0.681 * lobe(l, 459.0, 26.0, 13.8)
      ];
    }
    function planck(l) { var lm = l * 1e-9; return 1 / (Math.pow(lm, 5) * (Math.exp(1.4388e-2 / (lm * 6504)) - 1)); }
    var LAM = [], WT = [[], [], []], SUM = [0, 0, 0];
    for (var l = 380; l <= 780; l += 2) {
      var c = cmf(l), p = planck(l);
      LAM.push(l);
      for (var j = 0; j < 3; j++) { WT[j].push(c[j] * p); SUM[j] += c[j] * p; }
    }
    var YN = SUM[1];
    function toRGB(v) {
      return [3.2404542 * v[0] - 1.5371385 * v[1] - 0.4985314 * v[2],
        -0.9692660 * v[0] + 1.8760108 * v[1] + 0.0415560 * v[2],
        0.0556434 * v[0] - 0.2040259 * v[1] + 1.0572252 * v[2]];
    }
    // The transform of each band's sensitivity, re-expressed in wavenumber, at optical path x (nm): [re, im] for X, Y,
    // Z, 1 at x = 0. In wavelength it is the sum of the weights times exp(-2 pi i x / lambda).
    var tcache = {};
    function transform(x) {
      var key = x.toFixed(2);
      if (tcache[key]) return tcache[key];
      var o = [[0, 0], [0, 0], [0, 0]];
      for (var i = 0; i < LAM.length; i++) {
        var ph = 2 * PI * x / LAM[i], cs = Math.cos(ph), sn = Math.sin(ph);
        for (var j = 0; j < 3; j++) { o[j][0] += WT[j][i] * cs; o[j][1] -= WT[j][i] * sn; }
      }
      for (j = 0; j < 3; j++) { o[j][0] /= SUM[j]; o[j][1] /= SUM[j]; }
      return (tcache[key] = o);
    }
    // The amplitude coefficients of the two interfaces for each polarisation, and the film's cosine. The angle is
    // the one outside, in air; under a coat the light reaches the film refracted.
    function interfaces(angle, k) {
      var sa = Math.sin(angle * DEG), s1 = sa / k.n1, c1 = Math.sqrt(1 - s1 * s1);
      var s2 = sa / k.n2, c2 = Math.sqrt(1 - s2 * s2), s3 = sa / k.n3, c3 = Math.sqrt(Math.max(0, 1 - s3 * s3));
      var n1 = k.n1, n2 = k.n2, n3 = k.n3;
      return {
        c2: c2,
        pol: [[(n1 * c1 - n2 * c2) / (n1 * c1 + n2 * c2), (n2 * c2 - n3 * c3) / (n2 * c2 + n3 * c3)],
          [(n2 * c1 - n1 * c2) / (n2 * c1 + n1 * c2), (n3 * c2 - n2 * c3) / (n3 * c2 + n2 * c3)]]
      };
    }
    function airy(r12, r23, delta) {
      var a = r12 * r23, cd = Math.cos(delta);
      return (r12 * r12 + r23 * r23 + 2 * a * cd) / (1 + a * a + 2 * a * cd);
    }
    function R(f, opd, lam) {
      var dl = 2 * PI * opd / lam;
      return 0.5 * (airy(f.pol[0][0], f.pol[0][1], dl) + airy(f.pol[1][0], f.pol[1][1], dl));
    }
    function exact(f, d, spec) {
      var opd = 2 * CASES[which].n2 * d * f.c2, v = [0, 0, 0];
      for (var i = 0; i < LAM.length; i++) {
        var r = R(f, opd, LAM[i]);
        if (spec) spec.push(r);
        for (var j = 0; j < 3; j++) v[j] += r * WT[j][i];
      }
      return toRGB([v[0] / YN, v[1] / YN, v[2] / YN]);
    }
    function naive(f, d) {
      var opd = 2 * CASES[which].n2 * d * f.c2;
      return [R(f, opd, 630), R(f, opd, 532), R(f, opd, 465)];
    }
    // (6.25) with orders m = 1 and 2, the transforms computed from the same functions.
    function fourier(f, d, orders) {
      var opd = 2 * CASES[which].n2 * d * f.c2, v = [0, 0, 0], S = [];
      for (var m = 1; m <= orders; m++) S.push(transform(m * opd));
      f.pol.forEach(function (rr) {
        var R12 = rr[0] * rr[0], R23 = rr[1] * rr[1], T = 1 - R12;
        var Rs = T * T * R23 / (1 - R12 * R23), phi = rr[0] * rr[1] < 0 ? 0 : PI;
        for (var j = 0; j < 3; j++) {
          var x = R12 + Rs;
          for (var m = 1; m <= orders; m++) {
            var cm = Math.pow(R12 * R23, m / 2) * (Rs - T), s = S[m - 1][j];
            x += 2 * cm * (Math.cos(m * phi) * s[0] + Math.sin(m * phi) * s[1]);
          }
          v[j] += 0.5 * x * SUM[j] / YN;
        }
      });
      return toRGB(v);
    }
    function shown(rgb) { var k = CASES[which].gain; return css(gamut([rgb[0] * k, rgb[1] * k, rgb[2] * k])); }
    function stripURL(fn) {
      var cv = document.createElement("canvas");
      cv.width = NCOL; cv.height = 1;
      var ctx = cv.getContext("2d");
      for (var i = 0; i < NCOL; i++) { ctx.fillStyle = shown(fn((i + 0.5) / NCOL * DMAX)); ctx.fillRect(i, 0, 1, 1); }
      return cv.toDataURL();
    }
    var strips = null, stripKey = "";
    var env = null;   // the transforms' moduli, for the Fourier panel
    function draw() {
      var d = parseFloat(dI.value), ang = parseFloat(tI.value), k = CASES[which];
      $("d68o").textContent = Math.round(d) + " nm";
      $("t68o").textContent = Math.round(ang) + "°";
      var f = interfaces(ang, k);
      var key = which + "|" + ang;
      if (key !== stripKey) {
        stripKey = key;
        strips = [stripURL(function (x) { return naive(f, x); }), stripURL(function (x) { return exact(f, x); }),
          stripURL(function (x) { return fourier(f, x, 2); })];
      }
      if (!env) {
        env = [];
        for (var e = 0; e <= 100; e++) {
          var t = transform(40 * e);
          env.push([40 * e, t.map(function (q) { return Math.sqrt(q[0] * q[0] + q[1] * q[1]); })]);
        }
      }
      var nar = narrow(F);
      var W = nar ? 380 : 760, H = nar ? 1000 : 540;
      var fr = frame(F, W, H), g = fr.g;
      var aB = arrowHead(fr.defs, "f-b"), aW = arrowHead(fr.defs, "f-w", 5);

      // the three strips against thickness
      var SX0 = nar ? 12 : 150, SX1 = nar ? 368 : 740, sh = nar ? 26 : 30;
      var rows = nar ? [44, 100, 156] : [34, 74, 114];
      var names = ["three wavelengths", "spectral, exact", "Belcour–Barla, m ≤ 2"];
      rows.forEach(function (y, i) {
        B.svg("image", { href: strips[i], x: SX0, y: y, width: SX1 - SX0, height: sh, preserveAspectRatio: "none" }, g);
        if (nar) tx(g, SX0, y - 6, names[i], { size: 13, cls: "t-m" });
        else tx(g, SX0 - 10, y + sh / 2 + 5, names[i], { size: 13, anchor: "end", cls: "t-m" });
      });
      var ty = rows[2] + sh + 18;
      [0, 500, 1000, 1500, 2000, 2500, 3000].forEach(function (t) {
        var x = SX0 + (SX1 - SX0) * t / DMAX;
        line(g, [[x, rows[2] + sh], [x, rows[2] + sh + 4]], { "class": "ax", "stroke-width": 1 });
        tx(g, x, ty, t === 0 ? "0" : (t / 1000) + (t === 3000 ? " µm" : ""), { size: 12, anchor: t === 3000 ? "end" : "middle", cls: "t-m" });
      });
      var xm = SX0 + (SX1 - SX0) * d / DMAX;
      line(g, [[xm, rows[0] - (nar ? 0 : 4)], [xm, rows[2] + sh + 4]], { "class": "s-w", "stroke-width": 2 });
      if (!nar) B.svg("path", { d: "M" + f1(xm - 6) + " " + (rows[0] - 12) + "L" + f1(xm + 6) + " " + (rows[0] - 12) + "L" + f1(xm) + " " + (rows[0] - 3) + "Z", "class": "f-w" }, g);

      // the spectrum at this thickness
      var spec = [], ex = exact(f, d, spec), nv = naive(f, d), bb = fourier(f, d, 2);
      var rmax = 0.05;
      spec.forEach(function (r) { if (r > rmax) rmax = r; });
      rmax = [0.05, 0.1, 0.2, 0.3, 0.5, 1].filter(function (v) { return v >= rmax - 1e-9; })[0];
      var P0 = nar ? [52, 360, 236, 390] : [60, 280, 222, 380];   // x0, x1, y0, y1
      tx(g, P0[0] - 40, P0[2] - 14, "reflectance against wavelength", { size: 13, cls: "t-m" });
      function sxp(lam) { return P0[0] + (P0[1] - P0[0]) * (lam - 380) / 400; }
      function syp(r) { return P0[3] - (P0[3] - P0[2]) * Math.min(r, rmax) / rmax; }
      axes(g, P0[0], P0[1], P0[2], P0[3], [[sxp(400), "400"], [sxp(500), "500"], [sxp(600), "600"], [sxp(700), "700 nm"]],
        [[syp(rmax / 2), String(+(rmax / 2).toFixed(3))], [syp(rmax), String(rmax)]], 12);
      line(g, spec.map(function (r, i) { return [sxp(LAM[i]), syp(r)]; }), { "class": "s-p nf", "stroke-width": 2 });

      // the Airy sum at 550 nm, s-polarised, as arrows added tip to tail
      var pc = nar ? [190, 548] : [436, 304], pr = nar ? 92 : 80;
      tx(g, pc[0], nar ? 440 : 208, "the Airy sum, 550 nm, s", { size: 13, anchor: "middle", cls: "t-m" });
      var r12 = f.pol[0][0], r23 = f.pol[0][1], dl = 2 * PI * 2 * k.n2 * d * f.c2 / 550;
      var terms = [[r12, 0]], tot = Math.abs(r12);
      for (var m = 1; m <= 8; m++) {
        var amp = (1 - r12 * r12) * r23 * Math.pow(-r12 * r23, m - 1);
        if (Math.abs(amp) < 1e-4) break;
        terms.push([amp * Math.cos(m * dl), amp * Math.sin(m * dl)]);
        tot += Math.abs(amp);
      }
      var sc = pr / Math.max(tot, 0.05);
      line(g, [[pc[0] - pr - 6, pc[1]], [pc[0] + pr + 6, pc[1]]], { "class": "grid", "stroke-width": 1 });
      line(g, [[pc[0], pc[1] - pr - 6], [pc[0], pc[1] + pr + 6]], { "class": "grid", "stroke-width": 1 });
      var zx = 0, zy = 0;
      terms.forEach(function (t, i) {
        var ax = pc[0] + sc * zx, ay = pc[1] - sc * zy;
        zx += t[0]; zy += t[1];
        var bx = pc[0] + sc * zx, by = pc[1] - sc * zy;
        if (Math.hypot(bx - ax, by - ay) > 2) {
          line(g, [[ax, ay], [bx, by]], { "class": "s-b nf", "stroke-width": 1.8, opacity: (i === 0 ? 1 : Math.max(0.35, 0.9 - 0.15 * i)).toFixed(2), "marker-end": aB });
        }
      });
      if (Math.hypot(zx, zy) * sc > 3) line(g, [pc, [pc[0] + sc * zx, pc[1] - sc * zy]], { "class": "s-w nf", "stroke-width": 2.4, "marker-end": aW });
      B.svg("circle", { cx: pc[0], cy: pc[1], r: 2.5, "class": "f-w" }, g);
      tx(g, pc[0], pc[1] + pr + 24, "|*r*|^{2} = " + (zx * zx + zy * zy).toFixed(4), { size: 13, anchor: "middle" });

      // the transforms, with the orders m · OPD marked
      var opd = 2 * k.n2 * d * f.c2, XM = 4000;
      var P2 = nar ? [52, 360, 714, 850] : [560, 740, 222, 380];
      tx(g, P2[0] - (nar ? 40 : 6), P2[2] - 14, "transforms, against path", { size: 13, cls: "t-m" });
      function fxp(x) { return P2[0] + (P2[1] - P2[0]) * x / XM; }
      function fyp(v) { return P2[3] - (P2[3] - P2[2]) * v; }
      axes(g, P2[0], P2[1], P2[2], P2[3], [[fxp(0), "0"], [fxp(2000), "2"], [fxp(4000), "4 µm"]], [[fyp(0.5), "0.5"], [fyp(1), "1"]], 12);
      [[0, "s-m", "2 3"], [2, "s-m", "6 3"], [1, "s-w", "none"]].forEach(function (b) {
        line(g, env.map(function (e) { return [fxp(e[0]), fyp(e[1][b[0]])]; }), { "class": b[1] + " nf", "stroke-width": b[0] === 1 ? 2 : 1.4, "stroke-dasharray": b[2] });
      });
      if (opd > XM) tx(g, P2[1], P2[2] + 34, "m=1 at " + (opd / 1000).toFixed(1) + " µm →", { size: 12, anchor: "end", cls: "t-p" });
      for (m = 1; m <= 3; m++) {
        var xo = m * opd;
        if (xo > XM) continue;
        var tm = transform(xo)[1], vm = Math.sqrt(tm[0] * tm[0] + tm[1] * tm[1]);
        line(g, [[fxp(xo), fyp(0)], [fxp(xo), fyp(vm)]], { "class": "s-p", "stroke-width": 1.4 });
        B.svg("circle", { cx: fxp(xo), cy: fyp(vm), r: 3.5, "class": "f-p" }, g);
        tx(g, fxp(xo) + 4, fyp(vm) - 6, "m=" + m, { size: 12, cls: "t-p" });
      }
      tx(g, P2[1], P2[2] + 16, "ȳ solid; x̄, z̄ dashed", { size: 11, anchor: "end", cls: "t-m" });

      // the three colours
      var SWY = nar ? 900 : 446, sw = nar ? 100 : 110, sg = nar ? 18 : 30, swx = nar ? 12 : 150;
      [[nv, "three wavelengths"], [ex, "spectral"], [bb, "m ≤ 2"]].forEach(function (s, i) {
        var x = swx + i * (sw + sg);
        B.svg("rect", { x: x, y: SWY, width: sw, height: 52, rx: 3, fill: shown(s[0]) }, g);
        tx(g, x + sw / 2, SWY + 70, s[1], { size: 12, anchor: "middle", cls: "t-m" });
      });
      if (!nar) tx(g, 740, SWY + 20, "shown " + k.gain + "× brighter;", { size: 12, anchor: "end", cls: "t-m" });
      if (!nar) tx(g, 740, SWY + 38, "out-of-gamut colours desaturated", { size: 12, anchor: "end", cls: "t-m" });
      var Y = 0.2126 * ex[0] + 0.7152 * ex[1] + 0.0722 * ex[2], diff = 0;
      for (var q = 0; q < 3; q++) diff = Math.max(diff, Math.abs(bb[q] - ex[q]));
      F.read.innerHTML = k.name + ", " + Math.round(d) + " nm thick, seen at " + Math.round(ang) + "°, reflects <b>" + (100 * Y).toFixed(1) +
        "%</b> of white light. The two-order sum differs from the spectral integral by at most <b>" + diff.toExponential(1) +
        "</b> in any channel. Colours shown " + k.gain + " times brighter.";
    }
    [dI, tI].forEach(function (el) { el.addEventListener("input", draw); });
    Array.prototype.forEach.call(buttons, function (b) {
      b.addEventListener("click", function () { which = b.getAttribute("data-case"); pressed(buttons, b); draw(); });
    });
    live(F, draw);
  });

  // ---- Figure 6.9: a pane of glass ----------------------------------------------------------------------------------

  guard(function () {
    var F = setup("fig-6-9");
    if (!F) return;
    var tI = $("ta69"), eta = 1.5;
    // (6.26) for one polarisation's face reflectance R and one crossing's transmittance Ta.
    function slab(R, Ta) { var d = 1 - R * R * Ta * Ta; return [R + (1 - R) * (1 - R) * R * Ta * Ta / d, (1 - R) * (1 - R) * Ta / d]; }
    function pane(mu, ta0) {
      var sp = fresnelSP(mu, eta), mut = Math.sqrt(1 - (1 - mu * mu) / (eta * eta)), Ta = Math.pow(ta0, 1 / mut);
      var a = slab(sp[0], Ta), b = slab(sp[1], Ta);
      return [0.5 * (a[0] + b[0]), 0.5 * (a[1] + b[1]), 0.5 * (sp[0] + sp[1])];
    }
    function draw() {
      var ta0 = parseFloat(tI.value);
      $("ta69o").textContent = ta0.toFixed(2);
      var nar = narrow(F);
      var W = nar ? 380 : 760, H = nar ? 380 : 300;
      var fr = frame(F, W, H), g = fr.g;
      var X0 = nar ? 50 : 76, X1 = nar ? 364 : 590, Y0 = 24, Y1 = nar ? 250 : 240;
      function px(d) { return X0 + (X1 - X0) * d / 90; }
      function py(v) { return Y1 - (Y1 - Y0) * v; }
      var rs = [], ts = [], r1 = [], band = [];
      for (var d = 0; d <= 90; d += 0.5) {
        var v = pane(Math.cos(Math.min(d, 89.95) * DEG), ta0);
        rs.push([px(d), py(v[0])]); ts.push([px(d), py(v[1])]); r1.push([px(d), py(v[2])]);
        band.push([px(d), py(1 - v[0])]);
      }
      B.svg("path", { d: B.path(ts.concat(band.slice().reverse())) + "Z", "class": "f-m", "fill-opacity": 0.22 }, g);
      axes(g, X0, X1, Y0, Y1, [[px(0), "0°"], [px(30), "30°"], [px(60), "60°"], [px(90), "90°"]],
        [[py(0.25), "0.25"], [py(0.5), "0.5"], [py(0.75), "0.75"], [py(1), "1"]]);
      line(g, r1, { "class": "s-b nf", "stroke-width": 1.4, "stroke-dasharray": "5 4" });
      line(g, rs, { "class": "s-b nf", "stroke-width": 2.4 });
      line(g, ts, { "class": "s-w nf", "stroke-width": 2.4 });
      tx(g, (X0 + X1) / 2, Y1 + 36, "angle of incidence", { size: 14, anchor: "middle", cls: "t-m" });
      var LX = nar ? X0 : 612, LY = nar ? Y1 + 64 : 60;
      var leg = [["s-b", "none", "the pane reflects, *R*_{s}"], ["s-b", "5 4", "one face reflects, *R*"], ["s-w", "none", "the pane transmits, *T*_{s}"]];
      leg.forEach(function (l, k) {
        var x = nar ? LX + (k % 2) * 160 : LX, y = nar ? LY + Math.floor(k / 2) * 24 : LY + 26 * k;
        line(g, [[x, y - 4], [x + 16, y - 4]], { "class": l[0] + " nf", "stroke-width": 2.2, "stroke-dasharray": l[1] });
        tx(g, x + 22, y + 1, l[2], { size: 13, cls: "t-m" });
      });
      var ay = nar ? LY + 24 : LY + 78, ax0 = nar ? LX + 160 : LX;
      B.svg("rect", { x: ax0, y: ay - 11, width: 16, height: 14, "class": "f-m", "fill-opacity": 0.22 }, g);
      tx(g, ax0 + 22, ay + 1, "absorbed", { size: 13, cls: "t-m" });
      var v0 = pane(1, ta0);
      F.read.innerHTML = "At normal incidence the pane reflects <b>" + (100 * v0[0]).toFixed(1) + "%</b> and transmits <b>" +
        (100 * v0[1]).toFixed(1) + "%</b>; one face alone reflects " + (100 * v0[2]).toFixed(1) + "%.";
    }
    tI.addEventListener("input", draw);
    live(F, draw);
  });

  // ---- Figure 6.10: an anisotropic highlight --------------------------------------------------------------------------

  guard(function () {
    var F = setup("fig-6-10");
    if (!F) return;
    var aI = $("an610"), rI = $("r610"), buttons = F.fig.querySelectorAll("button[data-field]");
    var field = "straight", LAMP = [-0.42, 0.38, 0.95], F0 = 0.91, EXPO = 0.5, AMB = 0.12;
    function shade(n, ax, ay, at, ab) {
      var cv = document.createElement("canvas");
      cv.width = n; cv.height = n;
      var ctx = cv.getContext("2d"), img = ctx.createImageData(n, n);
      for (var py = 0; py < n; py++) {
        for (var px = 0; px < n; px++) {
          var o = 4 * (py * n + px);
          var x = (px + 0.5) / n * 2 - 1, y = 1 - (py + 0.5) / n * 2;
          if (x * x + y * y > 1) { img.data[o + 3] = 0; continue; }
          // the light, the eye straight above, and the half vector
          var lx = LAMP[0] - x, ly = LAMP[1] - y, lz = LAMP[2], d2 = lx * lx + ly * ly + lz * lz, ll = Math.sqrt(d2);
          lx /= ll; ly /= ll; lz /= ll;
          var hx = lx, hy = ly, hz = lz + 1, hl = Math.sqrt(hx * hx + hy * hy + hz * hz);
          hx /= hl; hy /= hl; hz /= hl;
          // the tangent: fixed for straight grooves, along the radius for circular ones
          var tx0, ty0;
          if (field === "straight") { tx0 = ax; ty0 = ay; }
          else { var rr = Math.sqrt(x * x + y * y) || 1; tx0 = x / rr; ty0 = y / rr; }
          var bx = -ty0, by = tx0;
          var ht = hx * tx0 + hy * ty0, hb = hx * bx + hy * by;
          var q = ht * ht / (at * at) + hb * hb / (ab * ab) + hz * hz;
          var D = 1 / (PI * at * ab * q * q);
          var lt = lx * tx0 + ly * ty0, lb = lx * bx + ly * by;
          var lam = (-1 + Math.sqrt(1 + (at * at * lt * lt + ab * ab * lb * lb) / (lz * lz))) / 2;
          var L = D * F0 / (1 + lam) / (4 * d2) + AMB;
          var v = 1 - Math.exp(-EXPO * L);
          var col = [0.92 * v, 0.93 * v, 0.95 * v];
          img.data[o] = Math.round(255 * enc(col[0]));
          img.data[o + 1] = Math.round(255 * enc(col[1]));
          img.data[o + 2] = Math.round(255 * enc(col[2]));
          img.data[o + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      return cv.toDataURL();
    }
    function draw() {
      var an = parseFloat(aI.value), r = parseFloat(rI.value);
      $("an610o").textContent = an.toFixed(2);
      $("r610o").textContent = r.toFixed(2);
      var at = r * r * Math.sqrt(2 / (1 + (1 - an) * (1 - an))), ab = (1 - an) * at;
      var nar = narrow(F);
      var W = nar ? 380 : 760, H = nar ? 640 : 330;
      var fr = frame(F, W, H), g = fr.g;
      var cx = nar ? 190 : 186, cy = nar ? 172 : 165, R = 150;
      // straight grooves run along x, so the tangent, across them, is y
      B.svg("image", { href: shade(260, 0, 1, Math.max(at, 1e-3), Math.max(ab, 1e-3)), x: cx - R, y: cy - R, width: 2 * R, height: 2 * R }, g);
      var cid = "c610-" + (uid++);
      var cp = B.svg("clipPath", { id: cid }, fr.defs);
      B.svg("circle", { cx: cx, cy: cy, r: R }, cp);
      var gg = B.svg("g", { "clip-path": "url(#" + cid + ")", opacity: 0.16 }, g);
      var s;
      if (field === "straight") { for (s = -R; s <= R; s += 9) line(gg, [[cx - R, cy + s], [cx + R, cy + s]], { "class": "s-w", "stroke-width": 0.8 }); }
      else { for (s = 9; s <= R; s += 9) B.svg("circle", { cx: cx, cy: cy, r: s, "class": "s-w nf", "stroke-width": 0.8 }, gg); }
      B.svg("circle", { cx: cx, cy: cy, r: R, "class": "ax nf", "stroke-width": 1.2 }, g);
      var lpx = cx + R * LAMP[0], lpy = cy - R * LAMP[1];
      B.svg("circle", { cx: lpx, cy: lpy, r: 6, "class": "s-y nf", "stroke-width": 1.6 }, g);
      tx(g, lpx + 8, lpy - 8, "lamp, above", { size: 12, cls: "t-y" });

      // the distribution of slopes
      var ex = nar ? 190 : 560, ey = nar ? 470 : 160, sc = 300, hk = Math.sqrt(Math.SQRT2 - 1);
      var Lx = 130;
      for (s = -Lx; s <= Lx; s += 12) line(g, [[ex - Lx, ey + s], [ex + Lx, ey + s]], { "class": "grid", "stroke-width": 1 });
      line(g, [[ex, ey + Lx + 6], [ex, ey - Lx - 6]], { "class": "s-r nf", "stroke-width": 1.4, "marker-end": arrowHead(fr.defs, "f-r") });
      line(g, [[ex - Lx - 6, ey], [ex + Lx + 6, ey]], { "class": "ax nf", "stroke-width": 1.2 });
      tx(g, ex + 6, ey - Lx - 2, "*t*, across the grooves", { size: 13, cls: "t-r" });
      tx(g, ex + Lx + 4, ey + 18, "*b*, along them", { size: 13, anchor: "end", cls: "t-m" });
      B.svg("ellipse", { cx: ex, cy: ey, rx: f1(Math.min(Lx, sc * ab * hk)), ry: f1(Math.min(Lx, sc * at * hk)), "class": "s-r f-r", "fill-opacity": 0.18, "stroke-width": 2 }, g);
      tx(g, ex, ey + Lx + 26, "slopes, half-maximum contour", { size: 12, anchor: "middle", cls: "t-m" });
      F.read.innerHTML = "α<sub>t</sub> = <b>" + at.toFixed(3) + "</b>, α<sub>b</sub> = <b>" + ab.toFixed(3) + "</b>, and α<sub>t</sub>² + α<sub>b</sub>² = <b>" +
        (at * at + ab * ab).toFixed(4) + "</b> = 2r⁴ at every anisotropy." + (field === "circular" ? " The slope panel shows the frame at one point: the tangent runs along the radius." : "");
    }
    [aI, rI].forEach(function (el) { el.addEventListener("input", draw); });
    Array.prototype.forEach.call(buttons, function (b) {
      b.addEventListener("click", function () { field = b.getAttribute("data-field"); pressed(buttons, b); draw(); });
    });
    live(F, draw);
  });
})();
