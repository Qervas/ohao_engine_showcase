/* Chapter 12's interactive figures.
   12.4  Five reads of a texel's four stored numbers, against the irradiance of the light that made them.
   12.5  Two texels blended: the stored moments against the parameters of a non-linear model.
   12.7  A probe cell beside a wall, with DDGI's weights switched on and off.
   12.8  Occlusion by a moving crate: one factor, a cone, and the open set itself.
   Every irradiance is irradiance over pi. All lights lie in the x-z plane or are symmetric about it, so every
   moment has no y component and every vector is drawn in that plane. */
(function () {
  "use strict";
  if (!window.Book) return;
  var B = window.Book;
  var PI = Math.PI;
  var RAD = PI / 180;

  function deg(v) { return (v < 0 ? "−" : "") + Math.abs(Math.round(v)) + "°"; }
  function num(v) { return (v < 0 ? "−" : "") + Math.abs(v).toFixed(2); }
  function rel(v, ex) {
    if (Math.abs(ex) < 1e-6) return "";
    var p = Math.round(100 * (v - ex) / ex);
    return " (" + (p > 0 ? "+" : p < 0 ? "−" : "±") + Math.abs(p) + "%)";
  }
  function text(parent, x, y, s, attrs) {
    var a = { x: x, y: y, "font-size": 14, "class": "t-m" };
    if (attrs) Object.keys(attrs).forEach(function (k) { a[k] = attrs[k]; });
    var t = B.svg("text", a, parent);
    t.textContent = s;
    return t;
  }
  // A range input bound to an output; returns a function that refreshes the output after a programmatic change.
  function bindRange(input, output, format, draw) {
    function show() { if (output) output.textContent = format(parseFloat(input.value)); }
    input.addEventListener("input", function () { show(); draw(); });
    show();
    return show;
  }
  function arrowHead(parent, x0, y0, x1, y1, cls, size) {
    var dx = x1 - x0, dy = y1 - y0, l = Math.sqrt(dx * dx + dy * dy);
    if (l < 1e-6) return;
    var ux = dx / l, uy = dy / l, s = size || 8;
    var p = [[x1, y1], [x1 - s * ux + 0.5 * s * uy, y1 - s * uy - 0.5 * s * ux], [x1 - s * ux - 0.5 * s * uy, y1 - s * uy + 0.5 * s * ux]];
    B.svg("path", { d: B.path(p) + "Z", "class": cls }, parent);
  }

  // ---- the reads of a texel's moments (bc, bx, bz), at a normal (nx, nz) in the texel's frame -------------------
  function hhdFit(bc, bx, bz) {
    var iz = Math.max(bz, 0), q = 2 * bc - iz;
    var disc = q * q - 3 * (bc * bc - (bx * bx + bz * bz));
    var raw = (q - Math.sqrt(Math.max(disc, 0))) / 3;
    var ca = Math.min(Math.max(raw, 0), iz);
    var cdx = bx, cdz = bz - ca;
    return { ca: ca, cdx: cdx, cdz: cdz, cd: Math.sqrt(cdx * cdx + cdz * cdz), raw: raw, clamped: raw > iz + 1e-9 };
  }
  var READS = {
    hhd: function (m, nx, nz) {
      var f = m.fit;
      return f.ca * (1 + nz) / 2 + Math.max(0, nx * f.cdx + nz * f.cdz);
    },
    hlsh: function (m, nx, nz) {
      return m.bz * nz + (3 * m.bc / 8 - m.bz / 4) * (1 - nz) + m.bx * nx / 2;
    },
    sh: function (m, nx, nz) { return m.bc / 4 + (m.bx * nx + m.bz * nz) / 2; },
    geo: function (m, nx, nz) {
      var lb = Math.sqrt(m.bx * m.bx + m.bz * m.bz);
      if (lb < 1e-9) return m.bc / 4;
      var r = Math.min(lb / m.bc, 1), p = 1 + 2 * r, a = (1 - r) / (1 + r);
      var q = 0.5 * (1 + (m.bx * nx + m.bz * nz) / lb);
      return m.bc / 4 * (a + (1 - a) * (p + 1) * Math.pow(Math.max(q, 0), p));
    },
    vec: function (m, nx, nz) { return Math.max(0, m.bx * nx + m.bz * nz); }
  };

  // ==== Figure 12.4: the moments explorer ==========================================================================
  (function explorer() {
    var svg = document.getElementById("mx-plot");
    if (!svg) return;
    var elev = document.getElementById("mx-elev"), share = document.getElementById("mx-share");
    var tilt = document.getElementById("mx-tilt"), readout = document.getElementById("mx-readout");
    var kindButtons = document.querySelectorAll("#fig-12-4 button[data-kind]");
    var kind = "sun";

    // The sky's irradiance over pi at each tilt, for a sky of radiance 0.5 + cos(theta), integrated once.
    var T0 = -80, T1 = 80, skyE = [];
    (function integrate() {
      var nt = 60, np = 120, cells = [];
      for (var i = 0; i < nt; i++) {
        var th = (i + 0.5) * (PI / 2) / nt, dth = (PI / 2) / nt;
        for (var j = 0; j < np; j++) {
          var ph = (j + 0.5) * 2 * PI / np;
          cells.push([Math.sin(th) * Math.cos(ph), Math.cos(th), (0.5 + Math.cos(th)) * Math.sin(th) * dth * (2 * PI / np)]);
        }
      }
      for (var t = T0; t <= T1; t++) {
        var nx = Math.sin(t * RAD), nz = Math.cos(t * RAD), s = 0;
        for (var k = 0; k < cells.length; k++) {
          var d = nx * cells[k][0] + nz * cells[k][1];
          if (d > 0) s += cells[k][2] * d;
        }
        skyE.push(s / PI);
      }
    })();

    // The light: a sky of total share 1 - sigma plus a source carrying sigma, each normalised so that bc = 2.
    function model() {
      var e = parseFloat(elev.value) * RAD, sigma = parseFloat(share.value), s0 = 1 - sigma;
      var m = { kind: kind, e: e, sigma: sigma, s0: s0, bc: 2 };
      m.bx = kind === "sun" ? 2 * sigma * Math.cos(e) : 0;
      m.bz = 7 / 6 * s0 + 2 * sigma * Math.sin(e);
      m.fit = hhdFit(m.bc, m.bx, m.bz);
      return m;
    }
    function ringE(m, t) {
      var A = Math.abs(Math.sin(t) * Math.cos(m.e)), Bz = Math.cos(t) * Math.sin(m.e), I;
      if (A <= Bz) I = 2 * PI * Bz;
      else if (A <= -Bz) I = 0;
      else { var p0 = Math.acos(-Bz / A); I = 2 * (Bz * p0 + A * Math.sin(p0)); }
      return m.sigma / PI * I;
    }
    function exact(m, tdeg) {
      var t = tdeg * RAD, sky = m.s0 * skyE[Math.round(tdeg) - T0];
      if (m.kind === "sun") return sky + 2 * m.sigma * Math.max(0, Math.sin(t + m.e));
      if (m.kind === "two") return sky + m.sigma * (Math.max(0, Math.sin(t + m.e)) + Math.max(0, Math.sin(m.e - t)));
      return sky + ringE(m, t);
    }
    function read(name, m, tdeg) { return READS[name](m, Math.sin(tdeg * RAD), Math.cos(tdeg * RAD)); }

    // ---- drawing -----------------------------------------------------------------------------------------------
    var X0 = 350, X1 = 740, Y0 = 390, Y1 = 100, VMIN = -0.4, VMAX = 2.2;
    function sx(t) { return X0 + (X1 - X0) * (t - T0) / (T1 - T0); }
    function sy(v) { return Y0 + (Y1 - Y0) * (v - VMIN) / (VMAX - VMIN); }
    var frame = B.svg("g", null, svg);
    [0, 0.5, 1, 1.5, 2].forEach(function (v) {
      B.svg("path", { d: "M" + X0 + " " + sy(v) + "H" + X1, "class": v === 0 ? "ax" : "grid", "stroke-width": 1 }, frame);
      text(frame, X0 - 8, sy(v) + 5, String(v), { "text-anchor": "end" });
    });
    [-60, -30, 0, 30, 60].forEach(function (t) {
      B.svg("path", { d: "M" + sx(t) + " " + Y0 + "V" + (Y0 + 6), "class": "ax", "stroke-width": 1 }, frame);
      text(frame, sx(t), Y0 + 23, deg(t), { "text-anchor": "middle" });
    });
    B.svg("path", { d: "M" + X0 + " " + (Y1 - 8) + "V" + Y0, "class": "ax", "stroke-width": 1.2 }, frame);
    text(frame, (X0 + X1) / 2, Y0 + 46, "tilt of the shading normal (toward +x, the sun's side)", { "font-size": 15, "text-anchor": "middle" });
    text(frame, X0 - 34, Y1 - 18, "irradiance / π", { "font-size": 15 });

    var STYLE = {
      exact: { label: "exact (12.2)", cls: "s-w", w: 2.6 },
      hhd: { label: "hemisphere + highlight", cls: "s-b", w: 2.6 },
      hlsh: { label: "HLSH", cls: "s-g", w: 2, dash: "10 5" },
      sh: { label: "SH L1", cls: "s-v", w: 2, dash: "4 4" },
      geo: { label: "Geomerics", cls: "s-p", w: 2, dash: "8 3 2 3" },
      vec: { label: "vector", cls: "s-o", w: 2, dash: "2 4" }
    };
    var ORDER = ["hhd", "hlsh", "sh", "geo", "vec"];
    ["exact", "hhd", "hlsh", "sh", "geo", "vec"].forEach(function (k, i) {
      var lx = [320, 452, 652][i % 3], ly = 26 + 24 * Math.floor(i / 3), s = STYLE[k];
      var a = { d: "M" + lx + " " + ly + "h26", "class": s.cls + " nf", "stroke-width": s.w };
      if (s.dash) a["stroke-dasharray"] = s.dash;
      B.svg("path", a, frame);
      text(frame, lx + 32, ly + 5, s.label);
    });

    // the sketch: the texel's hemisphere, the light, the stored moments and the model fitted to them
    var SX = 160, SY = 330, SR = 122, K = 48;
    B.svg("path", { d: "M" + (SX - SR) + " " + SY + "A" + SR + " " + SR + " 0 0 1 " + (SX + SR) + " " + SY,
      "class": "ax", "stroke-width": 1, "stroke-dasharray": "4 5" }, frame);
    B.svg("path", { d: "M" + (SX - SR - 24) + " " + SY + "H" + (SX + SR + 24), "class": "surf", "stroke-width": 1.6 }, frame);
    B.svg("path", { d: "M" + (SX - 2 * K) + " " + SY + "A" + 2 * K + " " + 2 * K + " 0 0 1 " + (SX + 2 * K) + " " + SY,
      "class": "s-w nf", "stroke-width": 1, "stroke-dasharray": "3 4", opacity: 0.6 }, frame);
    var rl = text(frame, SX - 2 * K + 4, SY + 18, "radius ", { "font-size": 13 });
    B.svg("tspan", { "class": "m" }, rl).textContent = "b";
    B.svg("tspan", { "font-size": 10, dy: 3 }, rl).textContent = "c";
    B.svg("path", { d: "M" + SX + " " + SY + "V" + (SY - SR - 26), "class": "s-w", "stroke-width": 1, opacity: 0.45 }, frame);
    var nvl = text(frame, SX + 6, SY - SR - 18, "n", { "font-size": 16, "font-weight": "bold", "class": "" });
    B.svg("tspan", { "font-size": 11, dy: 4, "font-weight": "normal" }, nvl).textContent = "v";
    var dyn = B.svg("g", null, svg);

    function curve(fn) {
      var pts = [];
      for (var t = T0; t <= T1; t++) pts.push([sx(t), sy(Math.max(VMIN, Math.min(VMAX, fn(t))))]);
      return B.path(pts);
    }

    function draw() {
      var m = model(), t = parseFloat(tilt.value);
      B.clear(dyn);
      // the sky, as a band of brightness around the hemisphere
      if (m.s0 > 0.001) {
        for (var a = -88; a < 88; a += 8) {
          var a0 = a * RAD, a1 = (a + 8) * RAD, rr = SR + 9;
          var L = (0.5 + Math.cos((a + 4) * RAD)) / 1.5;
          B.svg("path", { d: "M" + (SX + rr * Math.sin(a0)) + " " + (SY - rr * Math.cos(a0)) + "A" + rr + " " + rr + " 0 0 1 " +
            (SX + rr * Math.sin(a1)) + " " + (SY - rr * Math.cos(a1)), "class": "s-b nf", "stroke-width": 7,
            opacity: (0.15 + 0.75 * L) * Math.min(1, m.s0 * 1.6) }, dyn);
        }
      }
      // the source
      var R2 = SR + 9, srcR = 3 + 8 * Math.sqrt(m.sigma);
      if (m.sigma > 0.001) {
        if (m.kind === "sun" || m.kind === "two") {
          B.svg("circle", { cx: SX + R2 * Math.cos(m.e), cy: SY - R2 * Math.sin(m.e), r: srcR * (m.kind === "two" ? 0.75 : 1), "class": "f-y" }, dyn);
          if (m.kind === "two") B.svg("circle", { cx: SX - R2 * Math.cos(m.e), cy: SY - R2 * Math.sin(m.e), r: srcR * 0.75, "class": "f-y" }, dyn);
        } else {
          var rx = R2 * Math.cos(m.e);
          B.svg("ellipse", { cx: SX, cy: SY - R2 * Math.sin(m.e), rx: rx, ry: Math.max(3, 0.2 * rx), "class": "s-y nf",
            "stroke-width": 1 + 1.6 * m.sigma, opacity: 0.95 }, dyn);
        }
      }
      // the stored first moment, and the model's decomposition b = Ca nv + Cd d
      var f = m.fit, bxp = SX + K * m.bx, bzp = SY - K * m.bz, cap = SY - K * f.ca;
      B.svg("path", { d: "M" + SX + " " + SY + "V" + cap, "class": "s-b", "stroke-width": 4, "stroke-linecap": "round" }, dyn);
      if (f.cd > 0.02) {
        B.svg("path", { d: "M" + SX + " " + cap + "L" + bxp + " " + bzp, "class": "s-b", "stroke-width": 2.4 }, dyn);
        arrowHead(dyn, SX, cap, bxp, bzp, "f-b", 9);
        // label the highlight on the side of its segment away from b
        var ddx = bxp - SX, ddy = bzp - cap, dl0 = Math.sqrt(ddx * ddx + ddy * ddy), px = -ddy / dl0, py = ddx / dl0;
        if (px * (bxp - SX) + py * (bzp - SY) > 0) { px = -px; py = -py; }
        var dl = text(dyn, SX + ddx / 2 + 16 * px, cap + ddy / 2 + 16 * py + 5, "C", { "class": "t-b m", "font-size": 15, "text-anchor": "middle" });
        B.svg("tspan", { "font-size": 10, dy: 3 }, dl).textContent = "d";
        var dd = B.svg("tspan", { dy: -3, "font-weight": "bold", "class": "t-b" }, dl);
        dd.textContent = "d";
        dd.setAttribute("font-style", "normal");
      }
      if (f.ca > 0.05) {
        var cl = text(dyn, SX - 8, (SY + cap) / 2 + 5, "C", { "class": "t-b m", "font-size": 15, "text-anchor": "end" });
        B.svg("tspan", { "font-size": 10, dy: 3 }, cl).textContent = "a";
      }
      B.svg("path", { d: "M" + SX + " " + SY + "L" + bxp + " " + bzp, "class": "s-w", "stroke-width": 2.4 }, dyn);
      arrowHead(dyn, SX, SY, bxp, bzp, "f-w", 10);
      text(dyn, bxp + 8, bzp - 6, "b", { "font-size": 17, "font-weight": "bold", "class": "" });
      if (f.clamped) {
        var ct = text(dyn, 18, 64, "clamped: ", { "class": "t-o", "font-size": 14 });
        B.svg("tspan", { "class": "m" }, ct).textContent = "C";
        B.svg("tspan", { "font-size": 10, dy: 3 }, ct).textContent = "a";
        B.svg("tspan", { dy: -3 }, ct).textContent = " held at ";
        B.svg("tspan", { "class": "m" }, ct).textContent = "I";
        B.svg("tspan", { "font-size": 10, dy: 3 }, ct).textContent = "z";
      }
      // the tilted normal
      var tr = t * RAD;
      B.svg("path", { d: "M" + SX + " " + SY + "L" + (SX + 96 * Math.sin(tr)) + " " + (SY - 96 * Math.cos(tr)), "class": "s-o", "stroke-width": 2.4 }, dyn);
      arrowHead(dyn, SX, SY, SX + 96 * Math.sin(tr), SY - 96 * Math.cos(tr), "f-o", 9);
      text(dyn, SX + 108 * Math.sin(tr), SY - 108 * Math.cos(tr) + 5, "n", { "font-size": 16, "font-weight": "bold", "class": "t-o", "text-anchor": "middle" });
      B.svg("rect", { x: SX - 8, y: SY - 3, width: 16, height: 6, "class": "f-w" }, dyn);
      text(dyn, 18, 40, m.kind === "sun" ? "a sky and a sun" : m.kind === "two" ? "a sky and two windows" : "a sky and a ring of light",
        { "class": "lab", "font-size": 15 });

      // the curves
      ORDER.slice().reverse().forEach(function (k) {
        var s = STYLE[k], a = { d: curve(function (tt) { return read(k, m, tt); }), "class": s.cls + " nf", "stroke-width": s.w };
        if (s.dash) a["stroke-dasharray"] = s.dash;
        B.svg("path", a, dyn);
      });
      B.svg("path", { d: curve(function (tt) { return exact(m, tt); }), "class": "s-w nf", "stroke-width": 2.6, opacity: 0.95 }, dyn);
      B.svg("path", { d: "M" + sx(t) + " " + Y1 + "V" + Y0, "class": "s-o", "stroke-width": 1, "stroke-dasharray": "3 5", opacity: 0.7 }, dyn);
      var ex = exact(m, t);
      [["exact", ex]].concat(ORDER.map(function (k) { return [k, read(k, m, t)]; })).forEach(function (p) {
        if (p[1] >= VMIN && p[1] <= VMAX) B.svg("circle", { cx: sx(t), cy: sy(p[1]), r: 3.6, "class": STYLE[p[0]].cls.replace("s-", "f-") }, dyn);
      });

      // the error over all tilts from -75 to 75 degrees, relative to the light's own size
      var err = {}, den = 0;
      ORDER.forEach(function (k) { err[k] = 0; });
      for (var tt = -75; tt <= 75; tt++) {
        var e0 = exact(m, tt);
        den += e0 * e0;
        ORDER.forEach(function (k) { var d = read(k, m, tt) - e0; err[k] += d * d; });
      }
      var hl = Math.atan2(f.cdz, f.cdx) / RAD;
      readout.innerHTML = "Stored: b<sub>c</sub> <b>" + num(m.bc) + "</b>, |<b>b</b>| <b>" + num(Math.sqrt(m.bx * m.bx + m.bz * m.bz)) +
        "</b>, I<sub>z</sub> <b>" + num(m.bz) + "</b>. Fitted: C<sub>a</sub> <b>" + num(f.ca) + "</b>, C<sub>d</sub> <b>" + num(f.cd) +
        "</b>" + (f.cd > 0.02 ? ", highlight " + deg(hl) + " above the horizon" : "") + (f.clamped ? " (C<sub>a</sub> clamped)" : "") + ".<br>" +
        "At " + deg(t) + ": exact <b>" + num(ex) + "</b>; " + ORDER.map(function (k) {
          var v = read(k, m, t);
          return STYLE[k].label + " <b>" + num(v) + "</b>" + rel(v, ex);
        }).join("; ") + ".<br>Error over every tilt from −75° to 75°: " + ORDER.map(function (k) {
          return STYLE[k].label + " <b>" + Math.round(100 * Math.sqrt(err[k] / den)) + "%</b>";
        }).join(", ") + ".";
    }

    var showElev = bindRange(elev, document.getElementById("mx-elev-out"), deg, draw);
    var showShare = bindRange(share, document.getElementById("mx-share-out"), function (v) { return Math.round(v * 100) + "%"; }, draw);
    bindRange(tilt, document.getElementById("mx-tilt-out"), deg, draw);
    var DEFAULTS = { sun: [40, 0.5], two: [30, 1], ring: [10, 1] };
    Array.prototype.forEach.call(kindButtons, function (b) {
      b.addEventListener("click", function () {
        kind = b.getAttribute("data-kind");
        Array.prototype.forEach.call(kindButtons, function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
        elev.value = DEFAULTS[kind][0];
        share.value = DEFAULTS[kind][1];
        showElev(); showShare(); draw();
      });
    });
    draw();
  })();

  // ==== Figure 12.5: blending two texels ===========================================================================
  (function blend() {
    var svg = document.getElementById("bl-plot");
    if (!svg) return;
    var elev = document.getElementById("bl-elev"), tilt = document.getElementById("bl-tilt"), tin = document.getElementById("bl-t");
    var readout = document.getElementById("bl-readout");
    var H = 0.3, SIG = 1.4;     // each texel: a uniform hemisphere light of radiance H and a sun adding SIG to bc

    function truth(e, t, nx, nz) {
      var sA = Math.max(0, nx * Math.cos(e) + nz * Math.sin(e)), sB = Math.max(0, -nx * Math.cos(e) + nz * Math.sin(e));
      return H * (1 + nz) / 2 + SIG * ((1 - t) * sA + t * sB);
    }
    function moments(e, t, nx, nz) {
      var m = { bc: 2 * H + SIG, bx: SIG * Math.cos(e) * (1 - 2 * t), bz: H + SIG * Math.sin(e) };
      m.fit = hhdFit(m.bc, m.bx, m.bz);
      return READS.hhd(m, nx, nz);
    }
    function blendedDir(e, t) {
      var dx = Math.cos(e) * (1 - 2 * t), dz = Math.sin(e), l = Math.sqrt(dx * dx + dz * dz);
      return [dx / l, dz / l];
    }
    function params(e, t, nx, nz) {
      var d = blendedDir(e, t);
      return H * (1 + nz) / 2 + SIG * Math.max(0, nx * d[0] + nz * d[1]);
    }
    function irradz(e, t, nx, nz) {
      var iz = H + SIG * Math.sin(e), ratio = H / iz, d = blendedDir(e, t);   // both texels share Iz and the ratio
      var ca = ratio * iz, cd = (iz - ca) / d[1];
      return ca * (1 + nz) / 2 + cd * Math.max(0, nx * d[0] + nz * d[1]);
    }
    var LINES = [
      { f: truth, cls: "s-w", w: 2.6, label: "the blended light" },
      { f: moments, cls: "s-b", w: 2.6, label: "moments blended, then solved" },
      { f: params, cls: "s-o", w: 2, dash: "6 4", label: "parameters blended" },
      { f: irradz, cls: "s-v", w: 2, dash: "2 4", label: "IrradZ parameters blended" }
    ];

    var P = [{ x0: 70, x1: 350, title: "at the texel's normal" }, { x0: 450, x1: 730, title: "at the tilted normal" }];
    var Y0 = 380, Y1 = 205, VMAX = 2.0;
    function py(v) { return Y0 + (Y1 - Y0) * Math.min(v, VMAX) / VMAX; }
    var frame = B.svg("g", null, svg);
    P.forEach(function (p) {
      [0, 0.5, 1, 1.5, 2].forEach(function (v) {
        B.svg("path", { d: "M" + p.x0 + " " + py(v) + "H" + p.x1, "class": v === 0 ? "ax" : "grid", "stroke-width": 1 }, frame);
        text(frame, p.x0 - 7, py(v) + 5, String(v), { "text-anchor": "end" });
      });
      B.svg("path", { d: "M" + p.x0 + " " + (Y1 - 6) + "V" + Y0, "class": "ax", "stroke-width": 1.2 }, frame);
      text(frame, p.x0, Y0 + 20, "A", { "text-anchor": "middle" });
      text(frame, p.x1, Y0 + 20, "B", { "text-anchor": "middle" });
      text(frame, (p.x0 + p.x1) / 2, Y0 + 20, "blend t", { "text-anchor": "middle" });
      p.label = text(frame, p.x0 + 4, Y1 - 14, p.title, { "font-size": 15 });
    });
    LINES.forEach(function (l, i) {
      var lx = [24, 166, 384, 540][i], ly = 162;
      var a = { d: "M" + lx + " " + ly + "h24", "class": l.cls + " nf", "stroke-width": l.w };
      if (l.dash) a["stroke-dasharray"] = l.dash;
      B.svg("path", a, frame);
      text(frame, lx + 30, ly + 5, l.label, { "font-size": 13 });
    });
    var dyn = B.svg("g", null, svg);

    function hemi(g, cx, cy, r, e, wA, wB, tdeg, label) {
      B.svg("path", { d: "M" + (cx - r) + " " + cy + "A" + r + " " + r + " 0 0 1 " + (cx + r) + " " + cy, "class": "s-b nf", "stroke-width": 5, opacity: 0.35 }, g);
      B.svg("path", { d: "M" + (cx - r - 14) + " " + cy + "H" + (cx + r + 14), "class": "surf", "stroke-width": 1.4 }, g);
      if (wA > 0.01) B.svg("circle", { cx: cx + (r + 6) * Math.cos(e), cy: cy - (r + 6) * Math.sin(e), r: 2 + 7 * Math.sqrt(wA), "class": "f-y" }, g);
      if (wB > 0.01) B.svg("circle", { cx: cx - (r + 6) * Math.cos(e), cy: cy - (r + 6) * Math.sin(e), r: 2 + 7 * Math.sqrt(wB), "class": "f-y" }, g);
      var tr = tdeg * RAD;
      B.svg("path", { d: "M" + cx + " " + cy + "V" + (cy - r + 4), "class": "s-w", "stroke-width": 1.2, opacity: 0.6 }, g);
      B.svg("path", { d: "M" + cx + " " + cy + "L" + (cx + (r - 6) * Math.sin(tr)) + " " + (cy - (r - 6) * Math.cos(tr)), "class": "s-o", "stroke-width": 2 }, g);
      B.svg("rect", { x: cx - 6, y: cy - 2.5, width: 12, height: 5, "class": "f-w" }, g);
      text(g, cx, cy + 22, label, { "text-anchor": "middle", "class": "lab", "font-size": 14 });
    }

    function draw() {
      var e = parseFloat(elev.value) * RAD, tdeg = parseFloat(tilt.value), t = parseFloat(tin.value);
      var nx = Math.sin(tdeg * RAD), nz = Math.cos(tdeg * RAD);
      B.clear(dyn);
      hemi(dyn, 130, 120, 70, e, 1, 0, tdeg, "texel A");
      hemi(dyn, 380, 120, 70, e, 1 - t, t, tdeg, "a fetch between them, t = " + t.toFixed(2));
      hemi(dyn, 630, 120, 70, e, 0, 1, tdeg, "texel B");
      P[1].label.textContent = "at the normal tilted " + deg(tdeg);
      P.forEach(function (p, pi) {
        var qx = pi === 0 ? 0 : nx, qz = pi === 0 ? 1 : nz;
        LINES.slice().reverse().forEach(function (l) {
          var pts = [];
          for (var i = 0; i <= 100; i++) { var u = i / 100; pts.push([p.x0 + (p.x1 - p.x0) * u, py(l.f(e, u, qx, qz))]); }
          var a = { d: B.path(pts), "class": l.cls + " nf", "stroke-width": l.w };
          if (l.dash) a["stroke-dasharray"] = l.dash;
          B.svg("path", a, dyn);
        });
        var xm = p.x0 + (p.x1 - p.x0) * t;
        B.svg("path", { d: "M" + xm + " " + Y1 + "V" + Y0, "class": "s-o", "stroke-width": 1, "stroke-dasharray": "3 5", opacity: 0.7 }, dyn);
        LINES.forEach(function (l) { B.svg("circle", { cx: xm, cy: py(l.f(e, t, qx, qz)), r: 3.4, "class": l.cls.replace("s-", "f-") }, dyn); });
      });
      function row(qx, qz) {
        var ex = truth(e, t, qx, qz);
        return "the light <b>" + num(ex) + "</b>; moments <b>" + num(moments(e, t, qx, qz)) + "</b>" + rel(moments(e, t, qx, qz), ex) +
          "; parameters <b>" + num(params(e, t, qx, qz)) + "</b>" + rel(params(e, t, qx, qz), ex) +
          "; IrradZ <b>" + num(irradz(e, t, qx, qz)) + "</b>" + rel(irradz(e, t, qx, qz), ex);
      }
      readout.innerHTML = "At t = " + t.toFixed(2) + ", at the texel's normal: " + row(0, 1) + ".<br>At the normal tilted " + deg(tdeg) + ": " + row(nx, nz) + ".";
    }
    bindRange(elev, document.getElementById("bl-elev-out"), deg, draw);
    bindRange(tilt, document.getElementById("bl-tilt-out"), deg, draw);
    bindRange(tin, document.getElementById("bl-t-out"), function (v) { return v.toFixed(2); }, draw);
    draw();
  })();

  // ==== Figure 12.7: probe weights beside a wall ===================================================================
  (function probes() {
    var svg = document.getElementById("pl-plot");
    if (!svg) return;
    var px = document.getElementById("pl-x"), pw = document.getElementById("pl-wall"), readout = document.getElementById("pl-readout");
    var fig = document.getElementById("fig-12-7");
    var on = { backface: true, visibility: true, cube: true, crush: true, bias: true };
    var sharp = 50, WIDE = 4;

    // The scene, in units of the probe spacing: a thin floor, a wall standing on it, a room boundary, a crawl space.
    var FLOOR_TOP = 0.22, FLOOR_BOT = 0.205, WALL_HALF = 0.035;
    var PROBES = [
      { x: 0, y: 1, E: 1, name: "upper left (bright room)" },
      { x: 1, y: 1, E: 0, name: "upper right (dark room)" },
      { x: 0, y: 0, E: 0, name: "lower left (under the floor)" },
      { x: 1, y: 0, E: 0, name: "lower right (under the floor)" }
    ];
    var NDIR = 720, boxes = [];
    function build(xw) {
      boxes = [
        [-1.2, FLOOR_BOT, 2.2, FLOOR_TOP], [xw - WALL_HALF, FLOOR_TOP, xw + WALL_HALF, 1.9], [-1.2, 1.9, 2.2, 2.1],
        [-1.2, -1.0, 2.2, -0.8], [-1.4, -1.0, -1.2, 2.1], [2.2, -1.0, 2.4, 2.1]
      ];
      PROBES.forEach(function (p) {
        p.D = new Float64Array(NDIR);
        for (var k = 0; k < NDIR; k++) {
          var a = 2 * PI * (k + 0.5) / NDIR;
          p.D[k] = cast(p.x, p.y, Math.cos(a), Math.sin(a));
        }
      });
    }
    function cast(ox, oy, dx, dy) {
      var best = 1e9;
      for (var i = 0; i < boxes.length; i++) {
        var b = boxes[i], t0 = -1e9, t1 = 1e9;
        if (Math.abs(dx) < 1e-12) { if (ox < b[0] || ox > b[2]) continue; }
        else { var a0 = (b[0] - ox) / dx, a1 = (b[2] - ox) / dx; t0 = Math.max(t0, Math.min(a0, a1)); t1 = Math.min(t1, Math.max(a0, a1)); }
        if (Math.abs(dy) < 1e-12) { if (oy < b[1] || oy > b[3]) continue; }
        else { var c0 = (b[1] - oy) / dy, c1 = (b[3] - oy) / dy; t0 = Math.max(t0, Math.min(c0, c1)); t1 = Math.min(t1, Math.max(c0, c1)); }
        if (t0 <= t1 && t0 > 1e-9 && t0 < best) best = t0;
      }
      return best;
    }
    // The distance moments a probe's map holds in a direction: its rays weighted by a cosine kernel of the given power.
    function moments(p, ang) {
      var s = 0, m1 = 0, m2 = 0, ca = Math.cos(ang), sa = Math.sin(ang);
      for (var k = 0; k < NDIR; k++) {
        var a = 2 * PI * (k + 0.5) / NDIR, c = Math.cos(a) * ca + Math.sin(a) * sa;
        if (c <= 0) continue;
        var w = Math.pow(c, sharp);
        s += w; m1 += w * p.D[k]; m2 += w * p.D[k] * p.D[k];
      }
      return [m1 / s, m2 / s];
    }
    var VIEW = [0, 1];           // toward the viewer, who looks straight down at the floor
    function weights(x) {
      var y = FLOOR_TOP, bx = x, by = y;
      if (on.bias) {
        var vx = 0.2 * 0 + 0.8 * VIEW[0], vy = 0.2 * 1 + 0.8 * VIEW[1], vl = Math.sqrt(vx * vx + vy * vy);
        bx += 0.12 * vx / vl; by += 0.12 * vy / vl;
      }
      var out = [], sum = 0, sumTri = 0;
      PROBES.forEach(function (p) {
        var tri = (1 - Math.abs(x - p.x)) * (1 - Math.abs(y - p.y));
        var tx = p.x - x, ty = p.y - y, tl = Math.sqrt(tx * tx + ty * ty);
        var back = on.backface ? Math.pow((1 + ty / tl) / 2, 2) + 0.2 : 1;
        var qx = bx - p.x, qy = by - p.y, d = Math.sqrt(qx * qx + qy * qy), mo = moments(p, Math.atan2(qy, qx));
        var mu = mo[0], v2 = Math.abs(mo[1] - mu * mu), cheb = 1;
        if (d > mu) { cheb = v2 / (v2 + (d - mu) * (d - mu)); if (on.cube) cheb = cheb * cheb * cheb; }
        var vis = on.visibility ? cheb : 1;
        var w = Math.max(1e-6, back * vis);
        var crushed = w;
        if (on.crush && w < 0.2) crushed = w * w * w / 0.04;
        var total = crushed * tri;
        out.push({ p: p, tri: tri, back: back, vis: vis, w: total, mu: mu, sigma: Math.sqrt(v2), d: d, cheb: cheb });
        sum += total; sumTri += tri;
      });
      var E = 0, Etri = 0;
      out.forEach(function (o) { o.share = o.w / sum; E += o.share * o.p.E; Etri += o.tri / sumTri * o.p.E; });
      return { list: out, E: E, Etri: Etri, bx: bx, by: by };
    }

    // ---- drawing -----------------------------------------------------------------------------------------------
    function X(x) { return 70 + 210 * x; }
    function Y(y) { return 262 - 210 * y; }
    var stat = B.svg("g", null, svg), dyn = B.svg("g", null, svg);
    var GX0 = 70, GX1 = 720, GY0 = 560, GY1 = 410;
    function gx(x) { return GX0 + (GX1 - GX0) * x; }
    function gy(v) { return GY0 + (GY1 - GY0) * v; }

    function drawStatic(xw) {
      B.clear(stat);
      B.svg("rect", { x: X(-0.3), y: Y(FLOOR_TOP), width: X(1.32) - X(-0.3), height: Y(FLOOR_BOT) - Y(FLOOR_TOP) + 1, "class": "f-m", opacity: 0.8 }, stat);
      B.svg("rect", { x: X(xw - WALL_HALF), y: Y(1.22), width: X(xw + WALL_HALF) - X(xw - WALL_HALF), height: Y(FLOOR_TOP) - Y(1.22), "class": "f-m", opacity: 0.7 }, stat);
      B.svg("rect", { x: X(-0.3), y: Y(FLOOR_BOT), width: X(1.32) - X(-0.3), height: Y(-0.2) - Y(FLOOR_BOT), "class": "f-m", opacity: 0.08 }, stat);
      text(stat, X(0.5), Y(-0.15), "the space under the floor", { "class": "lab", "font-size": 13, "text-anchor": "middle" });
      text(stat, X(xw) , Y(1.22) - 6, "a wall", { "text-anchor": "middle", "font-size": 13 });
      text(stat, X(0.02), Y(1.17), "a bright room", { "class": "lab", "font-size": 13 });
      text(stat, X(0.98), Y(1.17), "a dark room", { "class": "lab", "font-size": 13, "text-anchor": "end" });
      // the plot of the floor's irradiance
      [0, 0.5, 1].forEach(function (v) {
        B.svg("path", { d: "M" + GX0 + " " + gy(v) + "H" + GX1, "class": v === 0 ? "ax" : "grid", "stroke-width": 1 }, stat);
        text(stat, GX0 - 8, gy(v) + 5, String(v), { "text-anchor": "end" });
      });
      text(stat, GX0, GY1 - 14, "the floor's irradiance", { "font-size": 15 });
      B.svg("path", { d: "M" + gx(0) + " " + gy(1) + "H" + gx(xw - WALL_HALF) + "M" + gx(xw + WALL_HALF) + " " + gy(0) + "H" + gx(1),
        "class": "s-w nf", "stroke-width": 2.4 }, stat);
      B.svg("rect", { x: gx(xw - WALL_HALF), y: GY1 - 4, width: gx(xw + WALL_HALF) - gx(xw - WALL_HALF), height: GY0 - GY1 + 4, "class": "f-m", opacity: 0.35 }, stat);
      [["the light", "s-w", null, 2.4], ["trilinear weights alone", "s-m", "5 4", 1.8], ["with the weights switched on", "s-b", null, 2.6]].forEach(function (l, i) {
        var lx = [250, 360, 540][i], ly = GY1 - 19;
        var a = { d: "M" + lx + " " + ly + "h22", "class": l[1] + " nf", "stroke-width": l[3] };
        if (l[2]) a["stroke-dasharray"] = l[2];
        B.svg("path", a, stat);
        text(stat, lx + 27, ly + 5, l[0], { "font-size": 13 });
      });
    }

    function draw() {
      var x = parseFloat(px.value), xw = parseFloat(pw.value);
      if (x > xw - WALL_HALF && x < xw + WALL_HALF) x = x < xw ? xw - WALL_HALF - 0.005 : xw + WALL_HALF + 0.005;
      B.clear(dyn);
      var r = weights(x);
      // rays from each probe to the lookup point, as wide as the probe's share
      r.list.forEach(function (o) {
        B.svg("path", { d: "M" + X(o.p.x) + " " + Y(o.p.y) + "L" + X(r.bx) + " " + Y(r.by), "class": o.p.E > 0 ? "s-y" : "s-m",
          "stroke-width": 0.8 + 5 * o.share, opacity: 0.25 + 0.75 * o.share, "stroke-dasharray": o.share < 0.05 ? "3 4" : "none" }, dyn);
      });
      r.list.forEach(function (o, i) {
        B.svg("circle", { cx: X(o.p.x), cy: Y(o.p.y), r: 10, "class": o.p.E > 0 ? "f-y" : "f-m", opacity: o.p.E > 0 ? 1 : 0.55 }, dyn);
        B.svg("circle", { cx: X(o.p.x), cy: Y(o.p.y), r: 10, "class": "s-w nf", "stroke-width": 1, opacity: 0.6 }, dyn);
        text(dyn, X(o.p.x) + (o.p.x ? 14 : -14), Y(o.p.y) + (o.p.y ? -10 : 18), String(i + 1), { "text-anchor": o.p.x ? "start" : "end", "font-size": 13 });
      });
      B.svg("path", { d: "M" + X(x) + " " + Y(FLOOR_TOP) + "V" + (Y(FLOOR_TOP) - 34), "class": "s-w", "stroke-width": 1.6 }, dyn);
      arrowHead(dyn, X(x), Y(FLOOR_TOP), X(x), Y(FLOOR_TOP) - 34, "f-w", 7);
      B.svg("circle", { cx: X(x), cy: Y(FLOOR_TOP), r: 4.5, "class": "f-w" }, dyn);
      if (on.bias) B.svg("circle", { cx: X(r.bx), cy: Y(r.by), r: 3.5, "class": "s-o nf", "stroke-width": 1.6 }, dyn);

      // the table of weights
      var TX = 404, TY = 40;
      text(dyn, TX, TY, "probe", { "font-size": 13 });
      text(dyn, TX + 54, TY, "trilinear", { "font-size": 13 });
      text(dyn, TX + 116, TY, "backface", { "font-size": 13 });
      text(dyn, TX + 180, TY, "visibility", { "font-size": 13 });
      text(dyn, TX + 250, TY, "share", { "font-size": 13 });
      r.list.forEach(function (o, i) {
        var yy = TY + 26 + 26 * i;
        text(dyn, TX + 14, yy, String(i + 1), { "font-size": 14, "class": o.p.E > 0 ? "t-y" : "t-m" });
        text(dyn, TX + 54, yy, o.tri.toFixed(2), { "font-size": 14, "class": "" });
        text(dyn, TX + 116, yy, on.backface ? o.back.toFixed(2) : "–", { "font-size": 14, "class": "" });
        text(dyn, TX + 180, yy, on.visibility ? o.vis.toFixed(2) : "–", { "font-size": 14, "class": "" });
        B.svg("rect", { x: TX + 250, y: yy - 11, width: Math.max(1, 50 * o.share), height: 13, "class": "f-b", opacity: 0.9 }, dyn);
        text(dyn, TX + 306, yy, Math.round(100 * o.share) + "%", { "font-size": 14, "class": "" });
      });
      // the Chebyshev bound of the probe across the wall from the point
      var acrossIdx = x < xw ? 1 : 0, o = r.list[acrossIdx];
      var CX0 = 420, CX1 = 730, CY0 = 345, CY1 = 210, DMAX = 1.6;
      function cx(d) { return CX0 + (CX1 - CX0) * d / DMAX; }
      function cy(w) { return CY0 + (CY1 - CY0) * w; }
      B.svg("path", { d: "M" + CX0 + " " + CY1 + "V" + CY0 + "H" + CX1, "class": "ax nf", "stroke-width": 1.1 }, dyn);
      text(dyn, CX0, CY1 - 12, "visibility of probe " + (acrossIdx + 1) + ", across the wall", { "font-size": 13 });
      text(dyn, CX0 - 6, cy(1) + 5, "1", { "text-anchor": "end", "font-size": 13 });
      text(dyn, CX0 - 6, cy(0) + 5, "0", { "text-anchor": "end", "font-size": 13 });
      var pts = [];
      for (var i = 0; i <= 160; i++) {
        var d = DMAX * i / 160, w = 1;
        if (d > o.mu) { w = o.sigma * o.sigma / (o.sigma * o.sigma + (d - o.mu) * (d - o.mu)); if (on.cube) w = w * w * w; }
        pts.push([cx(d), cy(w)]);
      }
      B.svg("path", { d: B.path(pts), "class": "s-v nf", "stroke-width": 2.2 }, dyn);
      if (o.mu < DMAX) {
        B.svg("path", { d: "M" + cx(o.mu) + " " + CY1 + "V" + CY0, "class": "s-v", "stroke-width": 1, "stroke-dasharray": "3 4" }, dyn);
        text(dyn, cx(o.mu), CY0 + 16, "μ", { "class": "m t-v", "text-anchor": "middle", "font-size": 15 });
      }
      if (o.d < DMAX) {
        B.svg("path", { d: "M" + cx(o.d) + " " + CY1 + "V" + CY0, "class": "s-o", "stroke-width": 1.4 }, dyn);
        text(dyn, cx(o.d), CY0 + 16, "d", { "class": "m t-o", "text-anchor": "middle", "font-size": 15 });
      }
      text(dyn, CX1, CY1 + 4, "μ " + o.mu.toFixed(2) + ", σ " + o.sigma.toFixed(3) + ", d " + o.d.toFixed(2), { "text-anchor": "end", "font-size": 13 });

      // the floor's irradiance with and without the weights
      var cur = [], tri = [];
      for (var k = 0; k <= 260; k++) {
        var u = k / 260;
        if (u > xw - WALL_HALF && u < xw + WALL_HALF) { cur.push(null); tri.push(null); continue; }
        var q = weights(u);
        cur.push([gx(u), gy(q.E)]); tri.push([gx(u), gy(q.Etri)]);
      }
      function seg(arr) {
        var s = "", pen = false;
        arr.forEach(function (p) {
          if (!p) { pen = false; return; }
          s += (pen ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); pen = true;
        });
        return s;
      }
      B.svg("path", { d: seg(tri), "class": "s-m nf", "stroke-width": 1.8, "stroke-dasharray": "5 4" }, dyn);
      B.svg("path", { d: seg(cur), "class": "s-b nf", "stroke-width": 2.6 }, dyn);
      B.svg("path", { d: "M" + gx(x) + " " + GY1 + "V" + GY0, "class": "s-o", "stroke-width": 1, "stroke-dasharray": "3 5" }, dyn);
      B.svg("circle", { cx: gx(x), cy: gy(r.E), r: 4, "class": "f-b" }, dyn);
      var truth = x < xw ? 1 : 0;
      readout.innerHTML = "At the point: the light <b>" + truth.toFixed(2) + "</b>; trilinear weights alone <b>" + r.Etri.toFixed(2) +
        "</b>; with the weights switched on <b>" + r.E.toFixed(2) + "</b>. The kernel of each distance texel is cos<sup>" + sharp + "</sup>.";
    }

    var lastWall = null;
    function update() {
      var xw = parseFloat(pw.value);
      if (xw !== lastWall) { build(xw); drawStatic(xw); lastWall = xw; }
      draw();
    }
    bindRange(px, document.getElementById("pl-x-out"), function (v) { return v.toFixed(2); }, update);
    bindRange(pw, document.getElementById("pl-wall-out"), function (v) { return v.toFixed(2); }, update);
    Array.prototype.forEach.call(fig.querySelectorAll("button[data-term]"), function (b) {
      b.addEventListener("click", function () {
        var k = b.getAttribute("data-term");
        on[k] = !on[k];
        b.setAttribute("aria-pressed", on[k] ? "true" : "false");
        draw();
      });
    });
    Array.prototype.forEach.call(fig.querySelectorAll("button[data-kernel]"), function (b) {
      b.addEventListener("click", function () {
        sharp = b.getAttribute("data-kernel") === "wide" ? WIDE : 50;
        Array.prototype.forEach.call(fig.querySelectorAll("button[data-kernel]"), function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
        draw();
      });
    });
    update();
  })();

  // ==== Figure 12.8: occlusion by a moving crate ====================================================================
  (function occlusion() {
    var svg = document.getElementById("ao-plot");
    if (!svg) return;
    var dist = document.getElementById("ao-dist"), readout = document.getElementById("ao-readout");
    var fig = document.getElementById("fig-12-8");
    var lightK = 0.9;   // radiance 1 + k x, x toward the crate: k > 0 light from behind it, k < 0 from the open side

    // the hemisphere, as cells
    var cells = [];
    (function () {
      var nt = 90, np = 180;
      for (var i = 0; i < nt; i++) {
        var th = (i + 0.5) * (PI / 2) / nt, dth = (PI / 2) / nt;
        for (var j = 0; j < np; j++) {
          var ph = (j + 0.5) * 2 * PI / np;
          var x = Math.sin(th) * Math.cos(ph), y = Math.sin(th) * Math.sin(ph), z = Math.cos(th);
          cells.push([x, y, z, Math.tan(th) * Math.cos(ph), Math.sin(th) * dth * (2 * PI / np)]);
        }
      }
    })();
    // A long crate of unit height, its near face at distance r along +x: a direction is blocked when it would meet
    // the face below the crate's top, that is when tan(theta) cos(phi) > r.
    function solve(r) {
      var V = 0, bx = 0, bz = 0, Eref = 0, E0 = 0;
      cells.forEach(function (c) {
        var L = 1 + lightK * c[0], w = c[2] * c[4];
        E0 += L * w;
        if (c[3] > r) return;
        V += w; bx += c[0] * w; bz += c[2] * w; Eref += L * w;
      });
      V /= PI; Eref /= PI; E0 /= PI;
      var th = Math.atan2(bx, bz), ax = Math.sin(th), az = Math.cos(th);
      var s2 = Math.min(1, V / Math.cos(th)), alpha = Math.asin(Math.sqrt(s2)), ca = Math.cos(alpha), Econe = 0;
      cells.forEach(function (c) { if (ax * c[0] + az * c[2] >= ca) Econe += (1 + lightK * c[0]) * c[2] * c[4]; });
      Econe /= PI;
      return { V: V, theta: th, alpha: alpha, E0: E0, Eref: Eref, Econe: Econe, Ev: V * E0, valid: alpha + Math.abs(th) <= PI / 2 + 1e-6 };
    }

    var PXs = 175, PYs = 230, U = 60;      // the point, and pixels per crate height
    var dyn = B.svg("g", null, svg);
    function draw() {
      var r = parseFloat(dist.value), s = solve(r);
      B.clear(dyn);
      // the light, as a band over the hemisphere
      for (var a = -88; a < 88; a += 8) {
        var a0 = a * RAD, a1 = (a + 8) * RAD, rr = 150, L = 1 + lightK * Math.sin((a + 4) * RAD);
        B.svg("path", { d: "M" + (PXs + rr * Math.sin(a0)) + " " + (PYs - rr * Math.cos(a0)) + "A" + rr + " " + rr + " 0 0 1 " +
          (PXs + rr * Math.sin(a1)) + " " + (PYs - rr * Math.cos(a1)), "class": "s-b nf", "stroke-width": 6, opacity: 0.12 + 0.4 * L }, dyn);
      }
      // the cone of open directions about the bent normal
      var R = 128, th = s.theta, al = s.alpha;
      var e0 = th - al, e1 = th + al;
      B.svg("path", { d: "M" + PXs + " " + PYs + "L" + (PXs + R * Math.sin(e0)) + " " + (PYs - R * Math.cos(e0)) + "A" + R + " " + R + " 0 0 1 " +
        (PXs + R * Math.sin(e1)) + " " + (PYs - R * Math.cos(e1)) + "Z", "class": "f-o s-o", "fill-opacity": 0.14, "stroke-width": 1.3 }, dyn);
      B.svg("path", { d: "M" + PXs + " " + PYs + "L" + (PXs + 100 * Math.sin(th)) + " " + (PYs - 100 * Math.cos(th)), "class": "s-o", "stroke-width": 2.2 }, dyn);
      arrowHead(dyn, PXs, PYs, PXs + 100 * Math.sin(th), PYs - 100 * Math.cos(th), "f-o", 9);
      text(dyn, PXs + 104 * Math.sin(th) - 6, PYs - 104 * Math.cos(th) - 6, "bent normal", { "class": "t-o", "font-size": 14, "text-anchor": "end" });
      B.svg("path", { d: "M" + PXs + " " + PYs + "V" + (PYs - 136), "class": "s-w", "stroke-width": 1.6 }, dyn);
      arrowHead(dyn, PXs, PYs, PXs, PYs - 136, "f-w", 8);
      text(dyn, PXs + 8, PYs - 126, "n", { "font-size": 17, "font-weight": "bold", "class": "" });
      // the crate
      var cx0 = PXs + U * r;
      B.svg("rect", { x: cx0, y: PYs - U, width: 50, height: U, "class": "f-m s-w", "fill-opacity": 0.4, "stroke-width": 1, "stroke-opacity": 0.5 }, dyn);
      text(dyn, cx0 + 25, PYs - U - 8, "what moves", { "text-anchor": "middle", "font-size": 13, "class": "t-m" });
      B.svg("path", { d: "M14 " + PYs + "H420", "class": "surf", "stroke-width": 1.6 }, dyn);
      B.svg("circle", { cx: PXs, cy: PYs, r: 4.5, "class": "f-w" }, dyn);
      if (!s.valid) text(dyn, 14, 30, "the cone crosses the horizon", { "class": "t-o", "font-size": 13 });
      // three bars: one factor, the cone, the open set itself; and the unoccluded light
      var BY = 268, BW = 300, BX = 70, vmax = Math.max(1.5, s.E0) * 1.05;
      function bx(v) { return BX + BW * v / vmax; }
      [["V × E", s.Ev, "f-m"], ["cone", s.Econe, "f-o"], ["open set", s.Eref, "f-w"]].forEach(function (b, i) {
        var yy = BY + 22 * i;
        text(dyn, BX - 8, yy + 12, b[0], { "text-anchor": "end", "font-size": 13 });
        B.svg("rect", { x: BX, y: yy, width: Math.max(1, bx(b[1]) - BX), height: 15, "class": b[2], opacity: 0.85 }, dyn);
        text(dyn, bx(b[1]) + 6, yy + 12, num(b[1]), { "font-size": 13, "class": "" });
      });
      B.svg("path", { d: "M" + bx(s.E0) + " " + (BY - 4) + "V" + (BY + 66), "class": "s-b", "stroke-width": 1.4, "stroke-dasharray": "3 3" }, dyn);
      text(dyn, bx(s.E0) + 4, BY + 78, "no crate", { "font-size": 12, "class": "t-b" });
      // markers on the band factors of a cone centred on n, at this alpha
      var c = Math.cos(s.alpha), ax = 450 + 280 * (s.alpha / RAD) / 90;
      [Math.sin(s.alpha) * Math.sin(s.alpha), 1 - c * c * c, 1 + 2 * c * c - 3 * c * c * c * c].forEach(function (v) {
        B.svg("circle", { cx: ax, cy: 270 - 157.1 * v, r: 4.5, "class": "f-o" }, dyn);
      });
      B.svg("path", { d: "M" + ax + " 40V270", "class": "s-o", "stroke-width": 1, "stroke-dasharray": "3 4", opacity: 0.8 }, dyn);
      readout.innerHTML = "V <b>" + s.V.toFixed(2) + "</b>; bent normal <b>" + deg(s.theta / RAD) + "</b> from n; cone half-angle <b>" +
        deg(s.alpha / RAD) + "</b>. Irradiance / π: no crate <b>" + num(s.E0) + "</b>; V × E <b>" + num(s.Ev) + "</b>" + rel(s.Ev, s.Eref) +
        "; cone <b>" + num(s.Econe) + "</b>" + rel(s.Econe, s.Eref) + "; the open set <b>" + num(s.Eref) + "</b>.";
    }
    bindRange(dist, document.getElementById("ao-dist-out"), function (v) { return v.toFixed(2) + " × its height"; }, draw);
    Array.prototype.forEach.call(fig.querySelectorAll("button[data-light]"), function (b) {
      b.addEventListener("click", function () {
        lightK = parseFloat(b.getAttribute("data-light"));
        Array.prototype.forEach.call(fig.querySelectorAll("button[data-light]"), function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
        draw();
      });
    });
    draw();
  })();
})();
