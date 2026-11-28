/* Chapter 3: the interactive figures.
   3.2  roughness as a squash, and GGX against Beckmann on a log scale;
   3.3  the Jacobian of the half vector, a ring at theta mapped to a ring at 2 theta;
   3.4  the GGX lobe in the plane of incidence, over light or over view directions, and the first bounce split;
   3.5  the projected area (3.8), measured on a periodic profile;
   3.6  masking G1, and the joint term G2 in three configurations;
   3.7  visible-normal sampling with the full and the bounded spherical cap. */
(function () {
  "use strict";
  if (!window.Book) return;
  var B = window.Book;
  var PI = Math.PI, DEG = PI / 180;

  // ---- the model ------------------------------------------------------------------------------------------------
  // Smith Lambda for isotropic GGX, from the cosine of the direction (either side of the surface).
  function lambda(mu, a) {
    mu = Math.min(1, Math.abs(mu));
    if (mu >= 1) return 0;
    if (mu < 1e-9) mu = 1e-9;
    var t2 = (1 - mu * mu) / (mu * mu);
    return (-1 + Math.sqrt(1 + a * a * t2)) / 2;
  }
  function g1(mu, a) { return 1 / (1 + lambda(mu, a)); }
  function ggx(c, a) {
    if (c <= 0) return 0;
    var a2 = a * a, d = c * c * (a2 - 1) + 1;
    return a2 / (PI * d * d);
  }
  function beckmann(c, a) {
    if (c <= 0) return 0;
    var c2 = c * c, t2 = (1 - c2) / c2;
    return Math.exp(-t2 / (a * a)) / (PI * a * a * c2 * c2);
  }
  // log Gamma (Lanczos), for the Beta function of (3.22).
  var LZ = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  function lgamma(x) {
    if (x < 0.5) return Math.log(PI / Math.abs(Math.sin(PI * x))) - lgamma(1 - x);
    x -= 1;
    var s = LZ[0], t = x + 7.5;
    for (var i = 1; i < 9; i++) s += LZ[i] / (x + i);
    return 0.5 * Math.log(2 * PI) + (x + 0.5) * Math.log(t) - t + Math.log(s);
  }
  function beta(p, q) { return Math.exp(lgamma(p) + lgamma(q) - lgamma(p + q)); }
  function norm3(v) { var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
  function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  // A number for a readout: plain when it reads well, else m × 10^e.
  function sci(v, d) {
    if (v === 0) return "0";
    if (v >= 0.01 && v < 10000) return v.toFixed(v < 1 ? 3 : v < 10 ? 2 : v < 100 ? 1 : 0);
    var e = Math.floor(Math.log(v) / Math.LN10), m = v / Math.pow(10, e);
    return m.toFixed(d || 1) + " × 10<sup>" + (e < 0 ? "−" + (-e) : e) + "</sup>";
  }
  function pct(v) { return (100 * v).toFixed(v < 0.1 ? 1 : 0) + "%"; }
  function num(v) { return (v < -0.0005 ? "−" : "") + Math.abs(v).toFixed(3); }   // with a true minus sign, never −0.000
  function txt(parent, x, y, s, attrs) {
    var a = { x: x.toFixed ? x.toFixed(1) : x, y: y.toFixed ? y.toFixed(1) : y };
    if (attrs) Object.keys(attrs).forEach(function (k) { a[k] = attrs[k]; });
    var t = B.svg("text", a, parent);
    t.textContent = s;
    return t;
  }
  function sub(t, main, low) {   // a symbol with a subscript, inside a text element
    var m = B.svg("tspan", { "class": "m" }, t); m.textContent = main;
    var s = B.svg("tspan", { "font-size": "0.7em", dy: "4" }, t); s.textContent = low;
    var r = B.svg("tspan", { dy: "-4" }, t); r.textContent = " ";
    return t;
  }
  function line(parent, x1, y1, x2, y2, attrs) {
    var a = { d: "M" + x1.toFixed(1) + " " + y1.toFixed(1) + "L" + x2.toFixed(1) + " " + y2.toFixed(1) };
    Object.keys(attrs).forEach(function (k) { a[k] = attrs[k]; });
    return B.svg("path", a, parent);
  }

  // ---- figure 3.2: roughness is a squash -------------------------------------------------------------------------
  (function () {
    var dyn = document.getElementById("sq-dyn");
    var aIn = document.getElementById("sq-a");
    if (!dyn || !aIn) return;
    var aOut = document.getElementById("sq-a-out"), readout = document.getElementById("sq-readout");
    var CX = 195, BY = 262, A = 140;
    var PX0 = 450, PX1 = 730, PY0 = 52, PY1 = 268, L0 = -4, L1 = 3;
    function px(deg) { return PX0 + (PX1 - PX0) * deg / 90; }
    function py(v) { return PY1 - (PY1 - PY0) * (Math.log(v) / Math.LN10 - L0) / (L1 - L0); }
    function draw() {
      var a = parseFloat(aIn.value);
      aOut.textContent = "α = " + a.toFixed(2);
      B.clear(dyn);
      // the bump
      if (a < 0.995) {
        B.svg("path", { d: "M" + (CX - A) + " " + BY + "A" + A + " " + A + " 0 0 1 " + (CX + A) + " " + BY,
          "class": "s-w nf", "stroke-width": "1.1", "stroke-dasharray": "3 5", opacity: ".45" }, dyn);
        txt(dyn, CX, BY - A - 8, "α = 1", { "class": "lab", "font-size": "13", "text-anchor": "middle" });
      }
      B.svg("path", { d: "M" + (CX - A) + " " + BY + "A" + A + " " + (A * a).toFixed(2) + " 0 0 1 " + (CX + A) + " " + BY + "Z",
        "class": "f-w", "fill-opacity": ".07" }, dyn);
      B.svg("path", { d: "M" + (CX - A) + " " + BY + "A" + A + " " + (A * a).toFixed(2) + " 0 0 1 " + (CX + A) + " " + BY,
        "class": "surf", "stroke-width": "2" }, dyn);
      line(dyn, 40, BY, 350, BY, { "class": "surf", "stroke-width": "1.4", opacity: ".8" });
      var N = 13;
      for (var k = 0; k < N; k++) {
        var x = -A + 2 * A * (k + 0.5) / N, y = a * Math.sqrt(A * A - x * x);
        var nx = x, ny = y / (a * a), nl = Math.sqrt(nx * nx + ny * ny);
        nx /= nl; ny /= nl;
        line(dyn, CX + x, BY + 3, CX + x, BY + 9, { "class": "s-m", "stroke-width": "1" });
        line(dyn, CX + x, BY - y, CX + x + 34 * nx, BY - y - 34 * ny,
          { "class": "s-r", "stroke-width": "1.7", "marker-end": "url(#m32r)", opacity: ".9" });
      }
      txt(dyn, CX, BY + 28, "equal steps of projected length", { "class": "lab", "font-size": "13", "text-anchor": "middle" });
      txt(dyn, CX, BY + 46, "height × α, every slope × α", { "class": "lab", "font-size": "13", "text-anchor": "middle" });
      // the log plot
      var g = B.svg("g", { "class": "ax", "stroke-width": "1.1" }, dyn);
      B.svg("path", { d: "M" + PX0 + " " + PY0 + "V" + PY1 + "H" + PX1 }, g);
      [-4, -2, 0, 2].forEach(function (e) {
        var y = py(Math.pow(10, e));
        line(dyn, PX0 - 5, y, PX0, y, { "class": "ax", "stroke-width": "1" });
        line(dyn, PX0, y, PX1, y, { "class": "grid", "stroke-width": "1", "stroke-dasharray": "3 5" });
        var t = txt(dyn, PX0 - 9, y + 5, e === 0 ? "1" : "10", { "class": "t-m", "font-size": "13", "text-anchor": "end" });
        if (e !== 0) { var s = B.svg("tspan", { "font-size": "10", dy: "-6" }, t); s.textContent = e < 0 ? "−" + (-e) : String(e); }
      });
      [0, 30, 60, 90].forEach(function (d) {
        line(dyn, px(d), PY1, px(d), PY1 + 5, { "class": "ax", "stroke-width": "1" });
        txt(dyn, px(d), PY1 + 20, d + "°", { "class": "t-m", "font-size": "13", "text-anchor": "middle" });
      });
      txt(dyn, (PX0 + PX1) / 2, PY1 + 40, "angle of the facet normal from n", { "class": "lab", "font-size": "13", "text-anchor": "middle" });
      var gp = [], bp = [], bdone = false;
      for (var q = 0; q <= 450; q++) {
        var deg = 89.8 * q / 450, c = Math.cos(deg * DEG);
        var vg = ggx(c, a), vb = beckmann(c, a);
        gp.push([px(deg), py(Math.max(vg, 1e-4))]);
        if (!bdone) { if (vb < 1e-4) { bp.push([px(deg), py(1e-4)]); bdone = true; } else bp.push([px(deg), py(vb)]); }
      }
      B.svg("path", { d: B.path(bp), "class": "s-r nf", "stroke-width": "2", "stroke-dasharray": "6 4", opacity: ".7" }, dyn);
      B.svg("path", { d: B.path(gp), "class": "s-r nf", "stroke-width": "2.4", "stroke-linejoin": "round" }, dyn);
      var t3 = Math.atan(3 * a) / DEG;
      line(dyn, px(t3), PY0 + 4, px(t3), PY1, { "class": "s-m", "stroke-width": "1.1", "stroke-dasharray": "2 4" });
      txt(dyn, px(t3) - 5, PY0 + 14, "slope 3α", { "class": "lab", "font-size": "12", "text-anchor": "end" });
      line(dyn, 622, 106, 648, 106, { "class": "s-r", "stroke-width": "2.4" });
      txt(dyn, 654, 111, "GGX", { "class": "t-r", "font-size": "14" });
      line(dyn, 622, 126, 648, 126, { "class": "s-r", "stroke-width": "2", "stroke-dasharray": "6 4", opacity: ".7" });
      txt(dyn, 654, 131, "Beckmann", { "class": "t-r", "font-size": "14" });
      var c60 = Math.cos(60 * DEG);
      readout.innerHTML = "Both peak at <b>1/(πα²) = " + sci(1 / (PI * a * a)) + "</b> per steradian. Facets whose slope exceeds 3α = " +
        (3 * a).toFixed(2) + " (more than " + t3.toFixed(1) + "° from the normal): <b>GGX 10%</b> of the projected area, " +
        "<b>Beckmann 0.012%</b>, the same at every roughness. At 60° from the normal, GGX has D = <b>" + sci(ggx(c60, a)) +
        "</b>, Beckmann <b>" + sci(beckmann(c60, a)) + "</b>.";
    }
    aIn.addEventListener("input", draw);
    draw();
  })();

  // ---- figure 3.3: the Jacobian --------------------------------------------------------------------------------------
  (function () {
    var dyn = document.getElementById("jac-dyn");
    var tIn = document.getElementById("jac-t");
    if (!dyn || !tIn) return;
    var tOut = document.getElementById("jac-t-out"), readout = document.getElementById("jac-readout");
    var CX = 210, CY = 180, R = 128, TILT = 22 * DEG, DT = 4 * DEG, PHI0 = 35 * DEG;
    var ct = Math.cos(TILT), st = Math.sin(TILT);
    // a direction at polar angle th from the pole (up) and azimuth ph, to the screen: [x, y, depth]
    function P(th, ph) {
      var x = Math.sin(th) * Math.cos(ph), y = Math.cos(th), z = Math.sin(th) * Math.sin(ph);
      return [CX + R * x, CY - R * (y * ct - z * st), y * st + z * ct];
    }
    function ring(th, front) {   // a latitude circle, as a path of its front or back half
      var s = "", pen = false;
      for (var k = 0; k <= 96; k++) {
        var p = P(th, 2 * PI * k / 96);
        if ((p[2] >= 0) === front) { s += (pen ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); pen = true; }
        else pen = false;
      }
      return s;
    }
    // a band between two latitudes, drawn as one polygon per run of its front or back half
    function band(th0, th1, cls) {
      var n = 180, side = [];
      for (var k = 0; k <= n; k++) side.push(P((th0 + th1) / 2, 2 * PI * k / n)[2] >= 0);
      [false, true].forEach(function (front) {
        var k = 0;
        while (k < n) {
          if (side[k] !== front) { k++; continue; }
          var s = k;
          while (k < n && side[k] === front) k++;
          var outer = [], inner = [];
          for (var q = s; q <= k; q++) {
            outer.push(P(th0, 2 * PI * q / n));
            inner.push(P(th1, 2 * PI * q / n));
          }
          var pts = outer.concat(inner.reverse()).map(function (p) { return [p[0], p[1]]; });
          B.svg("path", { d: B.path(pts) + "Z", "class": cls, "fill-opacity": front ? ".8" : ".2" }, dyn);
        }
      });
    }
    function arrow(th, ph, cls, marker, label, dx, dy) {
      var p = P(th, ph);
      line(dyn, CX, CY, p[0], p[1], { "class": cls, "stroke-width": "2.2", "marker-end": "url(#" + marker + ")" });
      return p;
    }
    function draw() {
      var tdeg = parseFloat(tIn.value), th = tdeg * DEG;
      tOut.textContent = "θ = " + tdeg.toFixed(0) + "°";
      B.clear(dyn);
      B.svg("circle", { cx: CX, cy: CY, r: R, "class": "ax", "stroke-width": "1.2", opacity: ".7" }, dyn);
      [30, 60, 90, 120, 150].forEach(function (d) {
        B.svg("path", { d: ring(d * DEG, false), "class": "grid nf", "stroke-width": "1", "stroke-dasharray": "2 4" }, dyn);
        B.svg("path", { d: ring(d * DEG, true), "class": "grid nf", "stroke-width": "1" }, dyn);
      });
      band(th, th + DT, "f-r");
      band(2 * th, 2 * th + 2 * DT, "f-g");
      var pi = arrow(0, 0, "s-y", "m33y");
      var ph = arrow(th + DT / 2, PHI0, "s-r", "m33r");
      var po = arrow(2 * th + DT, PHI0, "s-g", "m33g");
      var ti = txt(dyn, pi[0] + 8, pi[1] - 4, "", { "class": "t-y", "font-size": "18" }); sub(ti, "ω", "i");
      txt(dyn, ph[0] + 8, ph[1] - 2, "h", { "class": "t-r", "font-size": "18", "font-weight": "bold" });
      var to = txt(dyn, po[0] + 8, po[1] + 6, "", { "class": "t-g", "font-size": "18" }); sub(to, "ω", "o");
      // the two solid angles, as bars
      var X0 = 440, W = 250;
      var sh = Math.sin(th + DT / 2) * DT, so = Math.sin(2 * th + DT) * 2 * DT;
      var scale = W / (Math.sin(45 * DEG + DT) * 2 * DT) * 1.0;
      txt(dyn, X0, 70, "solid angle of each ring", { "class": "lab", "font-size": "15" });
      txt(dyn, X0, 104, "half vectors, 2π sin θ dθ", { "class": "t-r", "font-size": "14" });
      B.svg("rect", { x: X0, y: 112, width: (scale * sh).toFixed(1), height: 14, rx: 2, "class": "f-r", "fill-opacity": ".85" }, dyn);
      txt(dyn, X0, 158, "reflected directions, 2π sin 2θ · 2dθ", { "class": "t-g", "font-size": "14" });
      B.svg("rect", { x: X0, y: 166, width: (scale * so).toFixed(1), height: 14, rx: 2, "class": "f-g", "fill-opacity": ".85" }, dyn);
      txt(dyn, X0, 226, "twice as wide, and 2 cos θ times as long:", { "class": "t-m", "font-size": "14" });
      var r = 4 * Math.cos(th);
      txt(dyn, X0, 256, "4 cos θ = " + r.toFixed(2), { "font-size": "22" });
      readout.innerHTML = "The ring of half vectors at θ = " + tdeg.toFixed(0) + "° reflects the light at the pole into the ring at " +
        (2 * tdeg).toFixed(0) + "°. Per unit of dθ its solid angle is 2π sin θ = <b>" + (2 * PI * Math.sin(th)).toFixed(2) +
        "</b>, the reflected ring's 4π sin 2θ = <b>" + (4 * PI * Math.sin(2 * th)).toFixed(2) + "</b>: the ratio is <b>4 cos θ = " +
        r.toFixed(3) + "</b>, so a density of half vectors becomes a density of directions divided by 4 (ω<sub>o</sub> · h).";
    }
    tIn.addEventListener("input", draw);
    draw();
  })();

  // ---- figure 3.4: the lobe ------------------------------------------------------------------------------------------
  (function () {
    var svg = document.getElementById("ggx-lobe");
    if (!svg) return;
    var dyn = document.getElementById("ggx-dyn"), grid = document.getElementById("ggx-grid");
    var aIn = document.getElementById("ggx-a"), tIn = document.getElementById("ggx-t");
    var aOut = document.getElementById("ggx-a-out"), tOut = document.getElementById("ggx-t-out");
    var tName = document.getElementById("ggx-t-name"), axis = document.getElementById("ggx-axis");
    var modeBtn = document.getElementById("ggx-mode"), logBtn = document.getElementById("ggx-log");
    var eb = document.getElementById("ggx-e"), sb = document.getElementById("ggx-s"), bb = document.getElementById("ggx-b");
    var readout = document.getElementById("ggx-readout");
    var CX = 380, CY = 330, R = 245, BX = 520, BW = 200, LMIN = -2, LMAX = 4;
    var viewMode = false, logScale = false;

    // f cos(theta_i) over light directions ti for a fixed view at to (mode 1),
    // or f over view directions ti for a fixed light at to (mode 2). Positive ti: the mirror side.
    function value(ti, to, a) {
      var ix = Math.sin(ti), iz = Math.cos(ti), ox = -Math.sin(to), oz = Math.cos(to);
      if (iz <= 1e-6 || oz <= 1e-6) return 0;
      var hx = ix + ox, hz = iz + oz, hl = Math.sqrt(hx * hx + hz * hz);
      var v = ggx(hz / hl, a) / (1 + lambda(iz, a) + lambda(oz, a)) / (4 * oz);
      return viewMode ? v / iz : v;
    }
    // The first bounce, by visible normals on a stratified spherical cap: what leaves (E), what is shadowed,
    // what goes into the surface.
    function bounce(to, a) {
      var o = [-Math.sin(to), 0, Math.cos(to)];
      var v = norm3([o[0] * a, 0, o[2]]);
      var lo = lambda(o[2], a), n = 64, e = 0, below = 0;
      for (var i = 0; i < n; i++) {
        var phi = 2 * PI * (i + 0.5) / n, cp = Math.cos(phi), sp = Math.sin(phi);
        for (var j = 0; j < n; j++) {
          var z = (1 - (j + 0.5) / n) * (1 + v[2]) - v[2];
          var s = Math.sqrt(Math.max(0, 1 - z * z));
          var m = norm3([(v[0] + s * cp) * a, (v[1] + s * sp) * a, v[2] + z]);
          var iz = 2 * dot3(o, m) * m[2] - o[2];
          if (iz <= 1e-7) { below++; continue; }
          e += (1 + lo) / (1 + lo + lambda(iz, a));
        }
      }
      e /= n * n; below /= n * n;
      return [e, Math.max(0, 1 - e - below), below];
    }
    function radius(v, vmax) {
      if (!logScale) return vmax > 0 ? R * v / vmax : 0;
      if (v <= 0) return 0;
      var l = Math.log(v) / Math.LN10;
      return R * Math.max(0, Math.min(1, (l - LMIN) / (LMAX - LMIN)));
    }
    function drawGrid() {
      B.clear(grid);
      if (!logScale) {
        B.svg("path", { d: "M" + (CX - R) + " " + CY + "A" + R + " " + R + " 0 0 1 " + (CX + R) + " " + CY,
          "class": "grid", "stroke-width": "1.2", "stroke-dasharray": "4 6" }, grid);
        B.svg("path", { d: "M" + (CX - R / 2) + " " + CY + "A" + R / 2 + " " + R / 2 + " 0 0 1 " + (CX + R / 2) + " " + CY,
          "class": "grid", "stroke-width": "1", "stroke-dasharray": "2 6" }, grid);
        return;
      }
      for (var e = LMIN + 1; e <= LMAX; e++) {
        var r = R * (e - LMIN) / (LMAX - LMIN);
        B.svg("path", { d: "M" + (CX - r) + " " + CY + "A" + r + " " + r + " 0 0 1 " + (CX + r) + " " + CY,
          "class": "grid", "stroke-width": "1", "stroke-dasharray": "3 5" }, grid);
        var lab = e === 0 ? "1" : e < 0 ? "0." + "0".repeat(-e - 1) + "1" : "1" + "0".repeat(e);
        txt(grid, CX + r, CY + 15, lab, { "class": "t-m", "font-size": "11", "text-anchor": "middle" });
      }
    }
    function draw() {
      var a = parseFloat(aIn.value), tdeg = parseFloat(tIn.value), to = tdeg * DEG;
      aOut.textContent = "α = " + a.toFixed(2);
      tOut.textContent = tdeg.toFixed(0) + "°";
      var vals = [], vmax = 0, kmax = 0;
      for (var k = -356; k <= 356; k++) {
        var v = value(k * 0.25 * DEG, to, a);
        vals.push(v);
        if (v > vmax) { vmax = v; kmax = k; }
      }
      var pts = [[CX, CY]];
      for (var q = 0; q < vals.length; q++) {
        var t = (q - 356) * 0.25 * DEG, r = radius(vals[q], vmax);
        pts.push([CX + r * Math.sin(t), CY - r * Math.cos(t)]);
      }
      pts.push([CX, CY]);
      B.clear(dyn);
      B.svg("path", { d: B.path(pts) + "Z", "class": "f-p s-p", "fill-opacity": "0.22", "stroke-width": "2",
        "stroke-linejoin": "round" }, dyn);
      var mx = Math.sin(to), mz = -Math.cos(to);
      line(dyn, CX, CY, CX + 262 * mx, CY + 262 * mz, { "class": viewMode ? "s-g" : "s-y", "stroke-width": "1.6", "stroke-dasharray": "6 5" });
      txt(dyn, CX + 272 * mx, CY + 272 * mz + 4, "mirror", { "class": viewMode ? "t-g" : "t-y", "font-size": "14",
        "text-anchor": tdeg > 70 ? "end" : "middle" });
      var pk = kmax * 0.25 * DEG, pr = radius(vmax, vmax);
      B.svg("circle", { cx: (CX + pr * Math.sin(pk)).toFixed(1), cy: (CY - pr * Math.cos(pk)).toFixed(1), r: "4.5", "class": "f-p" }, dyn);
      var vx = -Math.sin(to), vz = -Math.cos(to);
      line(dyn, CX, CY, CX + 205 * vx, CY + 205 * vz, { "class": viewMode ? "s-y" : "s-g", "stroke-width": "2.4",
        "marker-end": viewMode ? "url(#m34y)" : "url(#m34g)" });
      var vl = txt(dyn, CX + 226 * vx - 4, CY + 226 * vz + 6, "", { "class": viewMode ? "t-y" : "t-g", "font-size": "20", "text-anchor": "middle" });
      sub(vl, "ω", viewMode ? "i" : "o");
      var sp = bounce(to, a);
      eb.setAttribute("width", (BW * sp[0]).toFixed(1));
      sb.setAttribute("x", (BX + BW * sp[0]).toFixed(1));
      sb.setAttribute("width", (BW * sp[1]).toFixed(1));
      bb.setAttribute("x", (BX + BW * (sp[0] + sp[1])).toFixed(1));
      bb.setAttribute("width", (BW * sp[2]).toFixed(1));
      var pdeg = kmax * 0.25, where;
      if (Math.abs(pdeg) < 0.13) where = "at the normal";
      else if (Math.abs(pdeg - tdeg) < 0.13) where = "on the mirror direction";
      else where = (pdeg < tdeg ? "short of" : "beyond") + " the mirror direction at " + tdeg.toFixed(0) + "°";
      readout.innerHTML = "The peak is at <b>" + Math.abs(pdeg).toFixed(1) + "°</b> from the normal, " + where + "; " +
        (viewMode ? "f" : "f cos θ<sub>i</sub>") + " there is <b>" + sci(vmax) + "</b> per steradian. " +
        "First bounce, all of the light: <b>E = " + sp[0].toFixed(3) + "</b> leaves, <b>" + sp[1].toFixed(3) +
        "</b> is shadowed by a second facet, <b>" + sp[2].toFixed(3) + "</b> is reflected into the surface; the last two " +
        "are the multiple scattering chapter 4 puts back.";
    }
    modeBtn.addEventListener("click", function () {
      viewMode = !viewMode;
      modeBtn.setAttribute("aria-pressed", viewMode ? "true" : "false");
      tName.textContent = viewMode ? "Light angle" : "View angle";
      axis.textContent = viewMode ? "view directions, in the plane of incidence" : "light directions, in the plane of incidence";
      draw();
    });
    logBtn.addEventListener("click", function () {
      logScale = !logScale;
      logBtn.setAttribute("aria-pressed", logScale ? "true" : "false");
      drawGrid();
      draw();
    });
    aIn.addEventListener("input", draw);
    tIn.addEventListener("input", draw);
    drawGrid();
    draw();
  })();

  // ---- figure 3.5: the projected area, measured -----------------------------------------------------------------------
  (function () {
    var dyn = document.getElementById("proj-dyn");
    var tIn = document.getElementById("proj-t");
    if (!dyn || !tIn) return;
    var tOut = document.getElementById("proj-t-out"), readout = document.getElementById("proj-readout");
    var P = 220, X0 = 270, BY = 232, HTOP = 88;
    var XS = [0, 22, 49, 71, 100, 127, 147, 178, 198];
    var HS = [0, 32, -14, 43, -27, 11, 50, -20, 18];
    var KMIN = -4, KMAX = 4;   // periods kept for occlusion
    // vertices of the replicated profile, in surface coordinates (x right, h up); facet j joins vertex j and j + 1
    var V = [];
    for (var k = KMIN; k <= KMAX; k++)
      for (var i = 0; i < XS.length; i++) V.push([X0 + k * P + XS[i], HS[i], k, i]);
    V.push([X0 + (KMAX + 1) * P, HS[0], KMAX + 1, 0]);
    function sx(x) { return x; }
    function sy(h) { return BY - h; }
    // does the ray from point p along direction w meet any facet (other than facet skip)?
    function blocked(p, w, skip) {
      for (var j = 0; j < V.length - 1; j++) {
        if (j === skip) continue;
        var a = V[j], b = V[j + 1];
        var ex = b[0] - a[0], eh = b[1] - a[1];
        var den = w[0] * (-eh) + w[1] * ex;   // solve p + t w = a + u e
        if (Math.abs(den) < 1e-12) continue;
        var rx = a[0] - p[0], rh = a[1] - p[1];
        var t = (rx * (-eh) + rh * ex) / den, u = (w[0] * rh - w[1] * rx) / den;
        if (t > 1e-7 && u >= 0 && u <= 1) return true;
      }
      return false;
    }
    // visible parts of facet j, as [u0, u1] pieces, exact: visibility changes only where a vertex's ray crosses it
    function visible(j, w) {
      var a = V[j], b = V[j + 1], ex = b[0] - a[0], eh = b[1] - a[1];
      var len = Math.sqrt(ex * ex + eh * eh), nx = -eh / len, nh = ex / len;
      if (nx * w[0] + nh * w[1] <= 0) return null;   // turned away from w
      var us = [0, 1];
      for (var q = 0; q < V.length; q++) {
        var den = w[0] * (-eh) + w[1] * ex;
        if (Math.abs(den) < 1e-12) continue;
        var rx = a[0] - V[q][0], rh = a[1] - V[q][1];
        var u = (w[0] * rh - w[1] * rx) / den;
        if (u > 1e-9 && u < 1 - 1e-9) us.push(u);
      }
      us.sort(function (x, y) { return x - y; });
      var pieces = [];
      for (var s = 0; s < us.length - 1; s++) {
        if (us[s + 1] - us[s] < 1e-9) continue;
        var um = (us[s] + us[s + 1]) / 2, pm = [a[0] + um * ex, a[1] + um * eh];
        if (!blocked(pm, w, j)) {
          if (pieces.length && Math.abs(pieces[pieces.length - 1][1] - us[s]) < 1e-9) pieces[pieces.length - 1][1] = us[s + 1];
          else pieces.push([us[s], us[s + 1]]);
        }
      }
      return pieces;
    }
    function draw() {
      var tdeg = parseFloat(tIn.value), th = tdeg * DEG;
      tOut.textContent = "θ = " + tdeg.toFixed(0) + "°";
      var w = [-Math.sin(th), Math.cos(th)], tn = Math.tan(th);
      function proj(x, h) { return x - (HTOP - h) * tn; }
      B.clear(dyn);
      var clip = B.svg("g", { "clip-path": "url(#proj-clip)" }, dyn);
      // the solid under the profile
      var outline = [];
      for (var q = 0; q < V.length; q++) outline.push([sx(V[q][0]), sy(V[q][1])]);
      B.svg("path", { d: B.path(outline) + "L" + sx(V[V.length - 1][0]) + " 320L" + sx(V[0][0]) + " 320Z", "class": "f-w", "fill-opacity": ".06" }, clip);
      line(clip, 0, BY, 760, BY, { "class": "ax", "stroke-width": "1.1", "stroke-dasharray": "6 6", opacity: ".6" });
      var front = 0, seen = 0, smin = 1e9, smax = -1e9, shade = 0;
      for (var j = 0; j < V.length - 1; j++) {
        var k = V[j][2];
        if (k < -2 || k > 2) continue;
        var centre = k === 0, op = centre ? 1 : 0.4;
        var a = V[j], b = V[j + 1], ex = b[0] - a[0], eh = b[1] - a[1];
        var len = Math.sqrt(ex * ex + eh * eh), cosf = (-eh * w[0] + ex * w[1]) / len;
        var pieces = visible(j, w);
        if (!pieces) {
          line(clip, sx(a[0]), sy(a[1]), sx(b[0]), sy(b[1]), { "class": "s-m", "stroke-width": "1.6", opacity: (0.45 * op).toFixed(2) });
          continue;
        }
        if (centre) front += len * cosf / Math.cos(th);
        line(clip, sx(a[0]), sy(a[1]), sx(b[0]), sy(b[1]), { "class": "s-m", "stroke-width": "1.6", "stroke-dasharray": "2 3", opacity: (0.9 * op).toFixed(2) });
        shade = 1 - shade;
        for (var p = 0; p < pieces.length; p++) {
          var u0 = pieces[p][0], u1 = pieces[p][1];
          var x0 = a[0] + u0 * ex, h0 = a[1] + u0 * eh, x1 = a[0] + u1 * ex, h1 = a[1] + u1 * eh;
          line(clip, sx(x0), sy(h0), sx(x1), sy(h1), { "class": centre ? "s-g" : "surf", "stroke-width": "2.6", "stroke-linecap": "round", opacity: op });
          var s0 = proj(x0, h0), s1 = proj(x1, h1);
          line(clip, s0, sy(HTOP), s1, sy(HTOP), { "class": "s-g", "stroke-width": "7", opacity: ((shade ? 0.95 : 0.55) * (centre ? 1 : 0.4)).toFixed(2) });
          if (centre) {
            seen += s1 - s0;
            smin = Math.min(smin, s0); smax = Math.max(smax, s1);
            line(clip, sx(x0), sy(h0), s0, sy(HTOP), { "class": "s-g", "stroke-width": ".8", "stroke-dasharray": "2 3", opacity: ".45" });
            line(clip, sx(x1), sy(h1), s1, sy(HTOP), { "class": "s-g", "stroke-width": ".8", "stroke-dasharray": "2 3", opacity: ".45" });
          }
        }
      }
      // brackets: one period on the macrosurface, and what its visible facets cover above
      var yb = BY + 62;
      B.svg("path", { d: "M" + X0 + " " + (yb - 6) + "V" + yb + "H" + (X0 + P) + "V" + (yb - 6), "class": "s-w nf", "stroke-width": "1.3" }, dyn);
      txt(dyn, X0 + P / 2, yb + 18, "one period of the macrosurface", { "class": "lab", "font-size": "13", "text-anchor": "middle" });
      var yt = sy(HTOP) - 12;
      if (smax > smin) {
        B.svg("path", { d: "M" + smin.toFixed(1) + " " + (yt + 6) + "V" + yt + "H" + smax.toFixed(1) + "V" + (yt + 6), "class": "s-w nf", "stroke-width": "1.3" }, dyn);
        txt(dyn, (smin + smax) / 2, yt - 8, "its visible facets, carried along ω: " + (seen / P).toFixed(3) + " of a period",
          { "class": "lab", "font-size": "13", "text-anchor": "middle" });
      }
      var ax = 712, ay = 92;
      line(dyn, ax, ay, ax + 58 * w[0], ay - 58 * w[1], { "class": "s-g", "stroke-width": "2.2", "marker-end": "url(#m35g)" });
      txt(dyn, ax + 64 * w[0] - 4, ay - 64 * w[1] - 6, "ω", { "class": "m t-g", "font-size": "19", "text-anchor": "middle" });
      txt(dyn, 30, 30, "a periodic profile; the middle period counted", { "class": "lab", "font-size": "14" });
      var G = front > 0 ? (seen / P) / (front / P) : 1;
      readout.innerHTML = "The middle period's facets that face ω project to <b>" + (front / P).toFixed(3) +
        "</b> of a period; the visible ones to <b>" + (seen / P).toFixed(3) + "</b>, exactly the macrosurface, as (3.8) requires. " +
        "So a share <b>" + G.toFixed(3) + "</b> of the facing facets is seen: this profile's G<sub>1</sub> at " + tdeg.toFixed(0) +
        "°, and <b>" + (front / seen - 1).toFixed(3) + "</b> is its Λ.";
    }
    tIn.addEventListener("input", draw);
    draw();
  })();

  // ---- figure 3.6: masking and the joint term ---------------------------------------------------------------------------
  (function () {
    var dyn = document.getElementById("g2-dyn");
    var aIn = document.getElementById("g2-a"), tIn = document.getElementById("g2-t");
    if (!dyn || !aIn) return;
    var aOut = document.getElementById("g2-a-out"), tOut = document.getElementById("g2-t-out");
    var readout = document.getElementById("g2-readout");
    var buttons = Array.prototype.slice.call(document.querySelectorAll("#fig-3-6 button[data-mode]"));
    var mode = 0;
    var L = [60, 340], RR = [440, 720], Y0 = 250, Y1 = 50;
    function X(panel, deg) { return panel[0] + (panel[1] - panel[0]) * deg / 90; }
    function Y(v) { return Y0 - (Y0 - Y1) * v; }
    function axes(panel) {
      var g = B.svg("g", { "class": "ax", "stroke-width": "1.2" }, dyn);
      B.svg("path", { d: "M" + panel[0] + " " + Y1 + "V" + Y0 + "H" + panel[1] }, g);
      [0, 30, 60, 90].forEach(function (d) {
        line(dyn, X(panel, d), Y0, X(panel, d), Y0 + 6, { "class": "ax", "stroke-width": "1.2" });
        txt(dyn, X(panel, d), Y0 + 22, d + "°", { "class": "t-m", "font-size": "14", "text-anchor": "middle" });
      });
      [0, 0.5, 1].forEach(function (v) {
        txt(dyn, panel[0] - 10, Y(v) + 5, v === 0.5 ? "0.5" : String(v), { "class": "t-m", "font-size": "14", "text-anchor": "end" });
        if (v > 0) line(dyn, panel[0], Y(v), panel[1], Y(v), { "class": "grid", "stroke-width": "1", "stroke-dasharray": "3 5" });
      });
    }
    function curve(panel, fn, attrs) {
      var pts = [];
      for (var q = 0; q <= 180; q++) {
        var deg = 90 * q / 180;
        pts.push([X(panel, deg), Y(Math.max(0, Math.min(1, fn(Math.cos(Math.min(deg, 89.999) * DEG)))))]);
      }
      var a = { d: B.path(pts), "class": "s-o nf", "stroke-width": "2.2", "stroke-linejoin": "round" };
      Object.keys(attrs || {}).forEach(function (k) { a[k] = attrs[k]; });
      B.svg("path", a, dyn);
    }
    var forms = [
      { title: "on opposite sides of the normal", rows: [
        ["height-correlated (3.12)", {}, function (m, a) { return 1 / (1 + 2 * lambda(m, a)); }],
        ["separable G₁G₁", { "stroke-dasharray": "7 5" }, function (m, a) { return Math.pow(g1(m, a), 2); }]] },
      { title: "along one direction", rows: [
        ["exact, G₁", { "class": "s-w nf", "stroke-width": "1.6", "stroke-dasharray": "2 3" }, function (m, a) { return g1(m, a); }],
        ["height-correlated (3.12)", {}, function (m, a) { return 1 / (1 + 2 * lambda(m, a)); }],
        ["separable G₁G₁", { "stroke-dasharray": "7 5" }, function (m, a) { return Math.pow(g1(m, a), 2); }]] },
      { title: "one above, one through the surface", rows: [
        ["height-correlated (3.22)", {}, function (m, a) { var l = lambda(m, a); return beta(1 + l, 1 + l); }],
        ["separable G₁G₁", { "stroke-dasharray": "7 5" }, function (m, a) { return Math.pow(g1(m, a), 2); }],
        ["(3.12) misapplied", { "stroke-dasharray": "2 4", opacity: ".8" }, function (m, a) { return 1 / (1 + 2 * lambda(m, a)); }]] }
    ];
    function draw() {
      var a = parseFloat(aIn.value), tdeg = parseFloat(tIn.value), mu = Math.cos(Math.min(tdeg, 89.999) * DEG);
      aOut.textContent = "α = " + a.toFixed(2);
      tOut.textContent = "θ = " + tdeg.toFixed(0) + "°";
      B.clear(dyn);
      axes(L); axes(RR);
      var t1 = txt(dyn, 66, 34, "", { "class": "t-o", "font-size": "17" }); sub(t1, "G", "1");
      var t2 = txt(dyn, 446, 34, "", { "class": "t-o", "font-size": "17" }); sub(t2, "G", "2");
      var tt = B.svg("tspan", { "class": "t-m", "font-size": "14" }, t2); tt.textContent = " " + forms[mode].title;
      txt(dyn, 200, 304, "angle from the normal", { "class": "t-m", "font-size": "15", "text-anchor": "middle" });
      txt(dyn, 580, 304, "both directions at this angle", { "class": "t-m", "font-size": "15", "text-anchor": "middle" });
      [[0.1, ".3"], [0.3, ".45"], [0.6, ".6"], [1, ".75"]].forEach(function (c, i) {
        curve(L, function (m) { return g1(m, c[0]); }, { opacity: c[1], "stroke-width": "1.5" });
        line(dyn, 78, 150 + 20 * i, 100, 150 + 20 * i, { "class": "s-o", "stroke-width": "1.5", opacity: c[1] });
        txt(dyn, 106, 155 + 20 * i, "α = " + c[0], { "class": "t-m", "font-size": "13" });
      });
      curve(L, function (m) { return g1(m, a); }, { "stroke-width": "3" });
      line(dyn, 78, 230, 100, 230, { "class": "s-o", "stroke-width": "3" });
      txt(dyn, 106, 235, "α = " + a.toFixed(2) + ", chosen", { "class": "t-m", "font-size": "13" });
      var rows = forms[mode].rows, vals = [];
      rows.forEach(function (r, i) {
        curve(RR, function (m) { return r[2](m, a); }, r[1]);
        var la = { "class": r[1]["class"] || "s-o", "stroke-width": r[1]["stroke-width"] || "2.2" };
        if (r[1]["stroke-dasharray"]) la["stroke-dasharray"] = r[1]["stroke-dasharray"];
        line(dyn, 458, 186 + 20 * i, 484, 186 + 20 * i, la);
        txt(dyn, 490, 191 + 20 * i, r[0], { "class": "t-m", "font-size": "13" });
        vals.push(r[2](mu, a));
      });
      var xm = X(RR, tdeg);
      line(dyn, xm, Y1, xm, Y0, { "class": "s-m", "stroke-width": "1", "stroke-dasharray": "2 4" });
      vals.forEach(function (v) { B.svg("circle", { cx: xm.toFixed(1), cy: Y(v).toFixed(1), r: "3.5", "class": "f-o" }, dyn); });
      var xl = X(L, tdeg);
      B.svg("circle", { cx: xl.toFixed(1), cy: Y(g1(mu, a)).toFixed(1), r: "3.5", "class": "f-o" }, dyn);
      var s = "At " + tdeg.toFixed(0) + "° and α = " + a.toFixed(2) + ": Λ = " + lambda(mu, a).toFixed(3) + ", G<sub>1</sub> = <b>" +
        g1(mu, a).toFixed(3) + "</b>. ";
      s += rows.map(function (r, i) {
        return r[0].replace("G₁G₁", "G<sub>1</sub>G<sub>1</sub>").replace("G₁", "G<sub>1</sub>") + ": <b>" + vals[i].toFixed(3) + "</b>";
      }).join("; ") + ".";
      readout.innerHTML = s;
    }
    buttons.forEach(function (b) {
      b.addEventListener("click", function () {
        mode = parseInt(b.getAttribute("data-mode"), 10);
        buttons.forEach(function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
        draw();
      });
    });
    aIn.addEventListener("input", draw);
    tIn.addEventListener("input", draw);
    draw();
  })();

  // ---- figure 3.7: bounded visible-normal sampling ------------------------------------------------------------------------
  (function () {
    var dyn = document.getElementById("bv-dyn");
    var aIn = document.getElementById("bv-a"), tIn = document.getElementById("bv-t");
    if (!dyn || !aIn) return;
    var aOut = document.getElementById("bv-a-out"), tOut = document.getElementById("bv-t-out");
    var modeBtn = document.getElementById("bv-mode"), readout = document.getElementById("bv-readout");
    var bounded = false;
    var OX = 215, OY = 262, S = 92, QX = 590, QY = 262, RQ = 104;
    var rnd = B.rng(3), U = [];
    for (var i = 0; i < 400; i++) U.push([rnd(), rnd()]);
    function kBound(o, a) {
      var s = 1 + Math.sqrt(o[0] * o[0] + o[1] * o[1]), aa = Math.min(a, 1), s2 = s * s, a2 = aa * aa;
      return (1 - a2) * s2 / (s2 + a2 * o[2] * o[2]);
    }
    // one sample: the cap point c, the light direction wi
    function sample(u, o, v, a, lo) {
      var phi = 2 * PI * u[0], z = (1 - u[1]) * (1 + lo) - lo, s = Math.sqrt(Math.max(0, 1 - z * z));
      var c = [s * Math.cos(phi), s * Math.sin(phi), z];
      var m = norm3([(v[0] + c[0]) * a, (v[1] + c[1]) * a, v[2] + c[2]]);
      var d = dot3(o, m);
      return [c, [2 * d * m[0] - o[0], 2 * d * m[1] - o[1], 2 * d * m[2] - o[2]]];
    }
    function waste(o, v, a, lo) {
      var n = 100, w = 0;
      for (var i = 0; i < n; i++)
        for (var j = 0; j < n; j++)
          if (sample([(i + 0.5) / n, (j + 0.5) / n], o, v, a, lo)[1][2] <= 0) w++;
      return w / (n * n);
    }
    function draw() {
      var a = parseFloat(aIn.value), tdeg = parseFloat(tIn.value), th = tdeg * DEG;
      aOut.textContent = "α = " + a.toFixed(2);
      tOut.textContent = tdeg.toFixed(0) + "°";
      var o = [-Math.sin(th), 0, Math.cos(th)];
      var v = norm3([o[0] * a, 0, o[2]]);
      var k = kBound(o, a), lo = bounded ? k * v[2] : v[2];
      var CXs = OX + S * v[0], CYs = OY - S * v[2];
      function PX(c) { return CXs + S * c[0]; }
      function PY(c) { return CYs - S * c[2]; }
      B.clear(dyn);
      // left: the stretched configuration
      txt(dyn, 20, 26, "stretched: roughness 1, the sphere of c, from the side", { "class": "lab", "font-size": "14" });
      B.svg("circle", { cx: CXs.toFixed(1), cy: CYs.toFixed(1), r: S, "class": "grid", "stroke-width": "1.2" }, dyn);
      var xL = CXs - S * Math.sqrt(Math.max(0, 1 - lo * lo)), xR = CXs + S * Math.sqrt(Math.max(0, 1 - lo * lo)), yE = CYs + S * lo;
      if (bounded) {
        var xL0 = CXs - S * Math.sqrt(1 - v[2] * v[2]), xR0 = CXs + S * Math.sqrt(1 - v[2] * v[2]);
        B.svg("path", { d: "M" + xL.toFixed(1) + " " + yE.toFixed(1) + "A" + S + " " + S + " 0 0 0 " + xL0.toFixed(1) + " " + OY +
          "L" + xR0.toFixed(1) + " " + OY + "A" + S + " " + S + " 0 0 0 " + xR.toFixed(1) + " " + yE.toFixed(1) + "Z",
          "class": "f-m", "fill-opacity": ".16" }, dyn);
        line(dyn, xL - 22, yE, xR + 22, yE, { "class": "s-v", "stroke-width": "1.4", "stroke-dasharray": "6 4" });
        txt(dyn, xR + 26, yE + 4, "bounded edge", { "class": "t-v", "font-size": "13" });
      }
      B.svg("path", { d: "M" + xL.toFixed(1) + " " + yE.toFixed(1) + "A" + S + " " + S + " 0 1 1 " + xR.toFixed(1) + " " + yE.toFixed(1),
        "class": "s-v nf", "stroke-width": "3", "stroke-linecap": "round" }, dyn);
      line(dyn, 20, OY, 390, OY, { "class": "surf", "stroke-width": "1.8" });
      // the horizon's image
      var hz = [], hmin = 9;
      for (var q = 0; q <= 360; q++) {
        var ph = 2 * PI * q / 360, wi = [Math.cos(ph), Math.sin(ph), 0];
        var h = norm3([wi[0] + o[0], wi[1] + o[1], wi[2] + o[2]]);
        var ms = norm3([h[0] / a, h[1] / a, h[2]]), d = dot3(v, ms);
        var c = [2 * d * ms[0] - v[0], 2 * d * ms[1] - v[1], 2 * d * ms[2] - v[2]];
        hmin = Math.min(hmin, c[2]);
        hz.push([PX(c), PY(c)]);
      }
      B.svg("path", { d: B.path(hz), "class": "s-w nf", "stroke-width": "1.8", "stroke-dasharray": "5 3", opacity: ".95" }, dyn);
      // the samples
      var back = B.svg("g", {}, dyn), front = B.svg("g", {}, dyn), back2 = B.svg("g", {}, dyn), front2 = B.svg("g", {}, dyn);
      U.forEach(function (u) {
        var r = sample(u, o, v, a, lo), c = r[0], wi = r[1], ok = wi[2] > 0, fr = c[1] >= 0;
        var at = { cx: PX(c).toFixed(1), cy: PY(c).toFixed(1), r: fr ? "2.6" : "1.9" };
        if (ok) { at["class"] = "f-v"; at["fill-opacity"] = fr ? ".95" : ".45"; }
        else { at["class"] = "s-m f-plate"; at["stroke-width"] = "1.1"; at.opacity = fr ? ".95" : ".55"; }
        B.svg("circle", at, fr ? front : back);
        var at2 = { cx: (QX + RQ * wi[0]).toFixed(1), cy: (QY - RQ * wi[2]).toFixed(1), r: wi[1] >= 0 ? "2.6" : "1.9" };
        if (ok) { at2["class"] = "f-v"; at2["fill-opacity"] = wi[1] >= 0 ? ".95" : ".45"; }
        else { at2["class"] = "s-m f-plate"; at2["stroke-width"] = "1.1"; at2.opacity = wi[1] >= 0 ? ".95" : ".55"; }
        B.svg("circle", at2, wi[1] >= 0 ? front2 : back2);
      });
      // the view, and one sample's construction
      line(dyn, OX, OY, CXs, CYs, { "class": "s-g", "stroke-width": "2.4", "marker-end": "url(#m37g)" });
      txt(dyn, (OX + CXs) / 2 - 12, (OY + CYs) / 2 + 4, "v", { "class": "m t-g", "font-size": "18", "font-weight": "bold", "text-anchor": "end" });
      var hs = sample([0.06, 0.3], o, v, a, lo)[0];
      line(dyn, CXs, CYs, PX(hs), PY(hs), { "class": "s-y", "stroke-width": "2", "marker-end": "url(#m37y)" });
      txt(dyn, (CXs + PX(hs)) / 2 + 2, (CYs + PY(hs)) / 2 - 8, "c", { "class": "m t-y", "font-size": "18" });
      line(dyn, OX, OY, PX(hs), PY(hs), { "class": "s-r", "stroke-width": "1.8", "marker-end": "url(#m37r)", opacity: ".9" });
      txt(dyn, (OX + PX(hs)) / 2 + 8, (OY + PY(hs)) / 2 + 6, "m", { "class": "m t-r", "font-size": "18" });
      // right: the light directions
      line(dyn, 405, 40, 405, 370, { "class": "grid", "stroke-width": "1" });
      txt(dyn, 430, 26, "unstretched: the light directions, from the side", { "class": "lab", "font-size": "14" });
      B.svg("circle", { cx: QX, cy: QY, r: RQ, "class": "grid", "stroke-width": "1.2" }, dyn);
      B.svg("path", { d: "M" + (QX - RQ) + " " + QY + "A" + RQ + " " + RQ + " 0 0 0 " + (QX + RQ) + " " + QY + "Z", "class": "f-m", "fill-opacity": ".1" }, dyn);
      line(dyn, 425, QY, 750, QY, { "class": "surf", "stroke-width": "1.8" });
      line(dyn, QX, QY, QX - 92 * Math.sin(th), QY - 92 * Math.cos(th), { "class": "s-g", "stroke-width": "2.4", "marker-end": "url(#m37g)" });
      var wl = txt(dyn, QX - 110 * Math.sin(th) - 6, QY - 110 * Math.cos(th), "", { "class": "t-g", "font-size": "18", "text-anchor": "middle" });
      sub(wl, "ω", "o");
      line(dyn, QX, QY, QX, QY - 48, { "class": "s-w", "stroke-width": "1.4", "marker-end": "url(#m37w)", opacity: ".7" });
      txt(dyn, QX + 6, QY - 40, "n", { "font-size": "16", "font-weight": "bold" });
      txt(dyn, 430, QY + 96, "below the surface: wasted", { "class": "lab", "font-size": "13" });
      txt(dyn, 20, 380, "the dashed curve: the horizon, carried into the sphere of c", { "class": "lab", "font-size": "13" });
      var wf = waste(o, v, a, v[2]), wb = waste(o, v, a, k * v[2]);
      readout.innerHTML = "Full cap: <b>" + pct(wf) + "</b> of samples reflect below the surface. Bounded cap: lower edge at c<sub>n</sub> = −k v<sub>n</sub> = <b>" +
        num(-k * v[2]) + "</b> (k = " + k.toFixed(3) + "), the bottom of the horizon's image (" + num(hmin) + "); <b>" + pct(wb) +
        "</b> still reflect below. Showing the " + (bounded ? "bounded" : "full") + " cap.";
    }
    modeBtn.addEventListener("click", function () {
      bounded = !bounded;
      modeBtn.setAttribute("aria-pressed", bounded ? "true" : "false");
      draw();
    });
    aIn.addEventListener("input", draw);
    tIn.addEventListener("input", draw);
    draw();
  })();
})();
