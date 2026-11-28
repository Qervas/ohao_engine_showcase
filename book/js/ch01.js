/* Chapter 1's interactive figures.
   Figure 1.6: Nusselt's analogue for a sphere light. The sphere fills a cone of half-angle ts about a direction at
   the angle b from the normal; the cone is a cap on the unit hemisphere, and the irradiance is L times the area of
   the cap's orthographic shadow on the base disk. The shadow's boundary is the projection of the cap's rim where
   the rim is above the horizon, closed along the disk's rim where it is not; its area is found by the shoelace sum.
   Figure 1.7: a pixel looks through a lens at a wall; the footprint grows as s^2, the aperture's solid angle seen
   from the wall shrinks as 1/s^2.
   Figure 1.10: metamerism. Daylight (CIE D65) and three Gaussian LED lines, weighted to the same X, Y, Z, light a
   surface whose reflectance is a smooth curve; the reflected colour is integrated against the CIE 1931 functions
   and shown beside what an RGB product gives. */
(function () {
  "use strict";
  var B = window.Book;
  if (!B) return;
  var DEG = Math.PI / 180;

  function label(parent, x, y, html, attrs) {
    var a = { x: x.toFixed(1), y: y.toFixed(1) };
    if (attrs) Object.keys(attrs).forEach(function (k) { a[k] = attrs[k]; });
    var t = B.svg("text", a, parent);
    t.innerHTML = html;
    return t;
  }
  function fx(v, n) { return v.toFixed(n === undefined ? 1 : n); }

  // CIE 1931 2° colour-matching functions and CIE illuminant D65, 380 to 780 nm in steps of 5 nm (CIE data, as
  // published by the CVRL and the CIE).
  var CMF_X = [0.001368,0.002236,0.004243,0.00765,0.01431,0.02319,0.04351,0.07763,0.1344,0.2148,0.2839,0.3285,0.3483,0.3481,0.3362,0.3187,0.2908,0.2511,0.1954,0.1421,0.09564,0.05795,0.03201,0.0147,0.0049,0.0024,0.0093,0.0291,0.06327,0.1096,0.1655,0.2257,0.2904,0.3597,0.4334,0.5121,0.5945,0.6784,0.7621,0.8425,0.9163,0.9786,1.026,1.057,1.062,1.046,1.003,0.9384,0.8544,0.7514,0.6424,0.5419,0.4479,0.3608,0.2835,0.2187,0.1649,0.1212,0.0874,0.0636,0.04677,0.0329,0.0227,0.01584,0.01136,0.008111,0.00579,0.004109,0.002899,0.002049,0.00144,0.0009999,0.0006901,0.000476,0.0003323,0.0002348,0.0001662,0.0001174,8.308e-05,5.871e-05,4.151e-05];
  var CMF_Y = [3.9e-05,6.4e-05,0.00012,0.000217,0.000396,0.00064,0.00121,0.00218,0.004,0.0073,0.0116,0.01684,0.023,0.0298,0.038,0.048,0.06,0.0739,0.09098,0.1126,0.139,0.1693,0.208,0.2586,0.323,0.4073,0.503,0.6082,0.71,0.7932,0.862,0.9149,0.954,0.9803,0.995,1,0.995,0.9786,0.952,0.9154,0.87,0.8163,0.757,0.6949,0.631,0.5668,0.503,0.4412,0.381,0.321,0.265,0.217,0.175,0.1382,0.107,0.0816,0.061,0.04458,0.032,0.0232,0.017,0.01192,0.00821,0.005723,0.004102,0.002929,0.002091,0.001484,0.001047,0.00074,0.00052,0.0003611,0.0002492,0.0001719,0.00012,8.48e-05,6e-05,4.24e-05,3e-05,2.12e-05,1.499e-05];
  var CMF_Z = [0.00645,0.01055,0.02005,0.03621,0.06785,0.1102,0.2074,0.3713,0.6456,1.039,1.386,1.623,1.747,1.783,1.772,1.744,1.669,1.528,1.288,1.042,0.813,0.6162,0.4652,0.3533,0.272,0.2123,0.1582,0.1117,0.07825,0.05725,0.04216,0.02984,0.0203,0.0134,0.00875,0.00575,0.0039,0.00275,0.0021,0.0018,0.00165,0.0014,0.0011,0.001,0.0008,0.0006,0.00034,0.00024,0.00019,0.0001,5e-05,3e-05,2e-05,1e-05,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];
  var D65 = [49.98,52.31,54.65,68.70,82.75,87.12,91.49,92.46,93.43,90.06,86.68,95.77,104.86,110.94,117.01,117.41,117.81,116.34,114.86,115.39,115.92,112.37,108.81,109.08,109.35,108.58,107.80,106.30,104.79,106.24,107.69,106.05,104.41,104.22,104.05,102.02,100.00,98.17,96.33,96.06,95.79,92.24,88.69,89.35,90.01,89.80,89.60,88.65,87.70,85.49,83.29,83.49,83.70,81.86,80.03,80.12,80.21,81.25,82.28,80.28,78.28,74.00,69.72,70.67,71.61,72.98,74.35,67.98,61.60,65.74,69.89,72.49,75.09,69.34,63.59,55.01,46.42,56.61,66.81,65.09,63.38];

  // ---- figure 1.6: Nusselt's analogue for a sphere light ---------------------------------------------------------
  (function () {
    var root = document.getElementById("nus-fig");
    if (!root) return;
    var dyn = document.getElementById("nus-dyn");
    var its = document.getElementById("nus-ts"), ib = document.getElementById("nus-b");
    var readout = document.getElementById("nus-readout");
    var X0 = [58, 300], H0 = [388, 300], T0 = [640, 192], R = 100;
    var pts = [], seed = 7;

    // The cap's rim, a circle on the unit sphere: c(t) = cos(ts) a + sin(ts) (cos t u + sin t v).
    function rim(ts, b, t) {
      var ct = Math.cos(ts), st = Math.sin(ts), cb = Math.cos(b), sb = Math.sin(b);
      return [ct * sb + st * cb * Math.cos(t), st * Math.sin(t), ct * cb - st * sb * Math.cos(t)];
    }
    function shadow(ts, b) {
      var n = 360, i, t, p, poly = [], ell = [];
      for (i = 0; i <= n; i++) { p = rim(ts, b, 2 * Math.PI * i / n); ell.push([p[0], p[1]]); }
      if (b + ts <= Math.PI / 2 + 1e-9) return { poly: ell, ell: ell, state: "above" };
      if (b - ts >= Math.PI / 2 - 1e-9) return { poly: [], ell: ell, state: "below" };
      var c0 = Math.cos(ts) * Math.cos(b) / (Math.sin(ts) * Math.sin(b));
      var t0 = Math.acos(Math.max(-1, Math.min(1, c0)));
      for (i = 0; i <= n; i++) {
        t = t0 + (2 * Math.PI - 2 * t0) * i / n;
        p = rim(ts, b, t);
        poly.push([p[0], p[1]]);
      }
      var p0 = rim(ts, b, t0), f0 = Math.atan2(p0[1], p0[0]);
      for (i = 1; i < n; i++) {
        var f = -f0 + 2 * f0 * i / n;
        poly.push([Math.cos(f), Math.sin(f)]);
      }
      return { poly: poly, ell: ell, state: "cross" };
    }
    function area(poly) {
      var s = 0;
      for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) s += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
      return Math.abs(s) / 2;
    }
    function inCap(p, ts, b) {
      var z = Math.sqrt(Math.max(0, 1 - p[0] * p[0] - p[1] * p[1]));
      return p[0] * Math.sin(b) + z * Math.cos(b) >= Math.cos(ts);
    }
    function dir(o, a, len) { return [o[0] + len * Math.sin(a), o[1] - len * Math.cos(a)]; }
    function arc(o, r, a0, a1) {
      var q = [], k, m = 48;
      for (k = 0; k <= m; k++) q.push(dir(o, a0 + (a1 - a0) * k / m, r));
      return B.path(q);
    }

    function draw() {
      var ts = parseFloat(its.value) * DEG, b = parseFloat(ib.value) * DEG;
      var s = Math.sin(ts);
      B.clear(dyn);

      // (a) the scene
      // Any sphere with r/d = sin(ts) fills the same cone; draw one that fits the panel.
      var D = Math.min(175, 55 / s), r = D * s, c = dir(X0, b, D), tl = Math.sqrt(D * D - r * r);
      var e1 = dir(X0, b - ts, tl), e2 = dir(X0, b + ts, tl);
      B.svg("path", { d: B.path([X0, e1, c, e2]) + "Z", "class": "f-y", "fill-opacity": "0.1" }, dyn);
      B.svg("circle", { cx: fx(c[0]), cy: fx(c[1]), r: fx(r * 1.45 + 6), fill: "url(#glow6)" }, dyn);
      B.svg("circle", { cx: fx(c[0]), cy: fx(c[1]), r: fx(r), "class": "f-y", "fill-opacity": "0.92" }, dyn);
      B.svg("path", { d: B.path([X0, e1]) + B.path([X0, e2]), "class": "s-y", "stroke-width": "1.4" }, dyn);
      B.svg("path", { d: B.path([X0, c]), "class": "ax", "stroke-width": "1.2", "stroke-dasharray": "5 4" }, dyn);
      if (r > 16) {
        B.svg("path", { d: B.path([c, e1]), stroke: "#1c2230", "stroke-width": "2" }, dyn);
        var rm = [(c[0] + e1[0]) / 2, (c[1] + e1[1]) / 2];
        label(dyn, rm[0] + 6, rm[1] + 4, "r", { "class": "m", "font-size": "17", style: "fill:#1c2230" });
        label(dyn, c[0] - 6, c[1] + 22, "L", { "class": "m", "font-size": "19", style: "fill:#1c2230" });
      }
      var dm = dir(X0, b, D * 0.45);
      label(dyn, dm[0] + 8 * Math.cos(b), dm[1] + 8 * Math.sin(b) + 14, "d", { "class": "m", "font-size": "18" });
      // what lies below the horizon is hidden from x
      B.svg("rect", { x: "8", y: fx(X0[1]), width: "250", height: "48", "class": "f-plate", "fill-opacity": "0.8" }, dyn);
      B.svg("path", { d: "M10 " + X0[1] + "H255", "class": "ax", "stroke-width": "1.2", "stroke-dasharray": "4 4" }, dyn);
      B.svg("path", { d: "M" + (X0[0] - 34) + " " + X0[1] + "H" + (X0[0] + 34), "class": "surf", "stroke-width": "2" }, dyn);
      B.svg("circle", { cx: X0[0], cy: X0[1], r: "4", "class": "f-w" }, dyn);
      label(dyn, X0[0], X0[1] + 24, "x", { "font-size": "18", "font-weight": "bold", "text-anchor": "middle" });
      B.svg("path", { d: B.path([X0, [X0[0], X0[1] - 78]]), "class": "s-w", "stroke-width": "1.8", "marker-end": "url(#ah6)" }, dyn);
      label(dyn, X0[0] - 10, X0[1] - 68, "n", { "font-size": "18", "font-weight": "bold", "text-anchor": "end" });
      if (b > 8 * DEG) {
        B.svg("path", { d: arc(X0, 26, 0, b), "class": "s-o nf", "stroke-width": "1.8" }, dyn);
        var lb = dir(X0, b / 2, 38);
        label(dyn, lb[0], lb[1] + 5, "β", { "class": "m t-o", "font-size": "16", "text-anchor": "middle" });
      }
      label(dyn, 255, X0[1] + 20, "below the horizon", { "class": "t-m", "font-size": "13", "text-anchor": "end" });

      // (b) Nusselt's hemisphere, in section
      var a1 = b - ts, a2 = b + ts, top = Math.min(a2, Math.PI / 2);
      B.svg("path", { d: "M" + (H0[0] - 116) + " " + H0[1] + "H" + (H0[0] + 116), "class": "surf", "stroke-width": "1.5" }, dyn);
      B.svg("path", { d: "M" + (H0[0] - R) + " " + H0[1] + "A" + R + " " + R + " 0 0 1 " + (H0[0] + R) + " " + H0[1], "class": "surf nf", "stroke-width": "1.4", opacity: "0.6" }, dyn);
      B.svg("path", { d: B.path([H0, [H0[0], H0[1] - R - 26]]), "class": "s-w", "stroke-width": "1.6", "marker-end": "url(#ah6)" }, dyn);
      var w = [H0], k;
      for (k = 0; k <= 32; k++) w.push(dir(H0, a1 + (a2 - a1) * k / 32, R));
      B.svg("path", { d: B.path(w) + "Z", "class": "f-y", "fill-opacity": "0.16" }, dyn);
      B.svg("path", { d: B.path([H0, dir(H0, a1, R + 24)]) + B.path([H0, dir(H0, a2, R + 24)]), "class": "s-y", "stroke-width": "1.1", opacity: "0.7" }, dyn);
      B.svg("path", { d: B.path([H0, dir(H0, b, R)]), "class": "ax", "stroke-width": "1.1", "stroke-dasharray": "4 4" }, dyn);
      // theta_s, between the cone's axis and its far edge while that edge is above the horizon, else its near edge
      var far = a2 <= 80 * DEG, ra = 50;
      B.svg("path", { d: far ? arc(H0, ra, b, a2) : arc(H0, ra, a1, b), "class": "s-o nf", "stroke-width": "1.8" }, dyn);
      var lt = dir(H0, far ? b + ts / 2 : b - ts / 2, ra + 15);
      label(dyn, lt[0], lt[1] + 5, "θ<tspan font-size=\"11\" dy=\"4\" font-style=\"normal\">s</tspan>", { "class": "m t-o", "font-size": "16", "text-anchor": "middle" });
      if (a2 > Math.PI / 2) B.svg("path", { d: arc(H0, R, Math.max(a1, Math.PI / 2), a2), "class": "ax nf", "stroke-width": "3", "stroke-dasharray": "3 4" }, dyn);
      var lo = Math.sin(a1), hi = Math.sin(top);
      if (a1 < Math.PI / 2) {
        B.svg("path", { d: arc(H0, R, a1, top), "class": "s-y nf", "stroke-width": "7", "stroke-linecap": "round" }, dyn);
        var pa = dir(H0, a1, R), pb = dir(H0, top, R);
        B.svg("path", { d: "M" + fx(pa[0]) + " " + fx(pa[1]) + "V" + H0[1] + "M" + fx(pb[0]) + " " + fx(pb[1]) + "V" + H0[1], "class": "s-o", "stroke-width": "1.2", "stroke-dasharray": "4 4" }, dyn);
        B.svg("path", { d: "M" + fx(H0[0] + R * lo) + " " + H0[1] + "H" + fx(H0[0] + R * hi), "class": "s-o", "stroke-width": "6", "stroke-linecap": "round" }, dyn);
        var cm = dir(H0, (a1 + top) / 2, R + 18);
        label(dyn, cm[0], cm[1], "cap", { "class": "t-y", "font-size": "14", "text-anchor": "middle" });
        label(dyn, H0[0] + R * lo - 8, H0[1] + 20, "shadow", { "class": "t-o", "font-size": "14", "text-anchor": "end" });
      }

      // (c) the base, from above
      var sh = shadow(ts, b), A = area(sh.poly);
      B.svg("circle", { cx: T0[0], cy: T0[1], r: R, "class": "f-w s-w", "fill-opacity": "0.06", "stroke-width": "1.4" }, dyn);
      function toScreen(p) { return [T0[0] + R * p[0], T0[1] - R * p[1]]; }
      if (sh.poly.length) B.svg("path", { d: B.path(sh.poly.map(toScreen)) + "Z", "class": "f-o s-o", "fill-opacity": "0.45", "stroke-width": "1.6" }, dyn);
      if (sh.state !== "above" && Math.cos(b) > 0) B.svg("path", { d: B.path(sh.ell.map(toScreen)) + "Z", "class": "s-o nf", "stroke-width": "1.4", "stroke-dasharray": "4 4", opacity: "0.9" }, dyn);
      B.svg("path", { d: "M" + T0[0] + " " + T0[1] + "h" + (-R), "class": "ax", "stroke-width": "1", "stroke-dasharray": "3 4" }, dyn);
      label(dyn, T0[0] - R / 2, T0[1] - 6, "1", { "class": "t-m", "font-size": "14", "text-anchor": "middle" });
      label(dyn, T0[0], T0[1] + R + 26, "toward the sphere →", { "class": "t-m", "font-size": "13", "text-anchor": "middle" });
      var hits = 0;
      pts.forEach(function (p) {
        var inside = inCap(p, ts, b);
        if (inside) hits++;
        var q = toScreen(p);
        B.svg("circle", { cx: fx(q[0]), cy: fx(q[1]), r: "2", "class": inside ? "f-y" : "f-m", "fill-opacity": inside ? "1" : "0.55" }, dyn);
      });

      var exact = A / Math.PI, formula = s * s * Math.cos(b);
      var msg;
      if (sh.state === "above") {
        msg = "The whole sphere is above the horizon. The shadow’s area ÷ π, which is E/πL: <b>" + exact.toFixed(4) +
          "</b>. Equation (1.8), sin²θ<sub>s</sub> cos β: <b>" + formula.toFixed(4) + "</b>.";
      } else if (sh.state === "cross") {
        msg = "The sphere crosses the horizon. The clipped shadow’s area ÷ π, which is E/πL: <b>" + exact.toFixed(4) +
          "</b>. Equation (1.8), " + (Math.cos(b) > 0 ? "the dashed ellipse, " : "") +
          "which counts the cap below the horizon as negative light: <b>" + formula.toFixed(4) + "</b>.";
      } else {
        msg = "The whole sphere is below the horizon and lights nothing: E = 0.";
      }
      if (pts.length) {
        msg += " Of " + pts.length + " points uniform on the disk, " + hits + " lift into the cap: <b>" +
          (hits / pts.length).toFixed(3) + "</b>.";
      }
      readout.innerHTML = msg;
    }

    document.getElementById("nus-sample").addEventListener("click", function () {
      var rnd = B.rng(seed++);
      for (var i = 0; i < 400; i++) {
        var u = Math.sqrt(rnd()), f = 2 * Math.PI * rnd();
        pts.push([u * Math.cos(f), u * Math.sin(f)]);
      }
      if (pts.length > 4000) pts = pts.slice(pts.length - 4000);
      draw();
    });
    document.getElementById("nus-clear").addEventListener("click", function () { pts = []; draw(); });
    B.range(its, document.getElementById("nus-ts-o"), function (v) { return v.toFixed(0) + "°"; }, draw);
    B.range(ib, document.getElementById("nus-b-o"), function (v) { return v.toFixed(0) + "°"; }, draw);
  })();

  // ---- figure 1.7: what a pixel sees of a wall ------------------------------------------------------------------
  (function () {
    var root = document.getElementById("cam-fig");
    if (!root) return;
    var dyn = document.getElementById("cam-dyn");
    var is = document.getElementById("cam-s");
    var bSky = document.getElementById("cam-sky"), bLamp = document.getElementById("cam-lamp");
    var readout = document.getElementById("cam-readout");
    var lamp = false;
    var AX = 175, LX = 104, SX = 44, F = 60, AP = 40, PY = AX - 10, PP = 4, K = 36;
    var P0 = 560, P1 = 738, PT = 64, PB = 256;

    function enc(v) {
      v = Math.max(0, Math.min(1, v));
      return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
    }
    function px(s) { return P0 + Math.log(s) / Math.log(10) * (P1 - P0); }
    function py(v) { return PB - (Math.log(v) / Math.log(10) + 2) / 2.3 * (PB - PT); }

    function draw() {
      var s = parseFloat(is.value);
      B.clear(dyn);
      var wx = LX + K * s;
      var slope = (AX - PY) / (LX - SX);
      var yc = AX + slope * (wx - LX), h = PP * (wx - LX) / F;
      var rel = lamp ? 1 / (s * s) : 1;

      // the wall, shaded by its radiance
      var g = Math.round(255 * 0.82 * enc(lamp ? rel : 0.55));
      B.svg("rect", { x: fx(wx), y: "40", width: "16", height: "236", fill: "rgb(" + g + "," + g + "," + (g + 4 > 255 ? 255 : g + 4) + ")" }, dyn);
      B.svg("path", { d: "M" + fx(wx) + " 40V276", "class": "surf", "stroke-width": "1.6" }, dyn);
      label(dyn, wx + 8, 32, "wall", { "class": "t-m", "font-size": "14", "text-anchor": "middle" });
      // the field: what one pixel sees, through the lens's centre
      B.svg("path", { d: B.path([[SX, PY - PP], [LX, AX], [wx, yc + h], [wx, yc - h], [LX, AX], [SX, PY + PP]]) + "Z", "class": "f-o", "fill-opacity": "0.28" }, dyn);
      B.svg("path", { d: "M" + fx(wx) + " " + fx(yc - h) + "V" + fx(yc + h), "class": "s-o", "stroke-width": "6", "stroke-linecap": "round" }, dyn);
      // the aperture, seen from the middle of that patch, and the bundle it sends to the pixel
      B.svg("path", { d: B.path([[wx, yc], [LX, AX - AP], [LX, AX + AP]]) + "Z", "class": "f-b", "fill-opacity": "0.16" }, dyn);
      B.svg("path", { d: B.path([[LX, AX - AP], [wx, yc], [LX, AX + AP]]), "class": "s-b nf", "stroke-width": "1.2" }, dyn);
      B.svg("path", { d: B.path([[LX, AX - AP], [SX, PY], [LX, AX + AP]]) + "Z", "class": "f-b", "fill-opacity": "0.3" }, dyn);
      // camera
      B.svg("path", { d: "M" + SX + " " + (AX - 62) + "V" + (AX + 62), "class": "surf", "stroke-width": "3" }, dyn);
      B.svg("path", { d: "M" + SX + " " + (PY - PP) + "V" + (PY + PP), "class": "s-w", "stroke-width": "7" }, dyn);
      B.svg("ellipse", { cx: LX, cy: AX, rx: "6", ry: AP, "class": "surf nf", "stroke-width": "1.4", opacity: "0.8" }, dyn);
      B.svg("path", { d: "M" + LX + " " + (AX - AP - 18) + "V" + (AX - AP) + "M" + LX + " " + (AX + AP) + "V" + (AX + AP + 18), "class": "ax", "stroke-width": "3" }, dyn);
      label(dyn, SX, AX + 84, "sensor", { "class": "t-m", "font-size": "14", "text-anchor": "middle" });
      label(dyn, LX, AX + 84, "lens", { "class": "t-m", "font-size": "14", "text-anchor": "middle" });
      label(dyn, SX - 8, PY + 5, "pixel", { "class": "t-m", "font-size": "13", "text-anchor": "end" });
      // the lamp
      if (lamp) {
        var lp = [LX + 4, AX - 96];
        B.svg("path", { d: B.path([lp, [wx, 44]]) + B.path([lp, [wx, 272]]), "class": "s-y", "stroke-width": "1", opacity: "0.5" }, dyn);
        B.svg("circle", { cx: lp[0], cy: lp[1], r: "14", fill: "url(#glow7)" }, dyn);
        B.svg("circle", { cx: lp[0], cy: lp[1], r: "5", "class": "f-y" }, dyn);
        label(dyn, lp[0] - 12, lp[1] + 5, "lamp", { "class": "t-y", "font-size": "14", "text-anchor": "end" });
      }
      // the distance
      B.svg("path", { d: "M" + LX + " 300H" + fx(wx) + "M" + LX + " 294V306M" + fx(wx) + " 294V306", "class": "ax", "stroke-width": "1.1" }, dyn);
      label(dyn, (LX + wx) / 2, 320, "<tspan class=\"m\">s</tspan> = " + s.toFixed(1) + " m", { "font-size": "15", "text-anchor": "middle" });

      // the plot: the pixel's value against distance
      var e;
      for (e = -2; e <= 0; e++) {
        B.svg("path", { d: "M" + P0 + " " + fx(py(Math.pow(10, e))) + "H" + P1, "class": "grid", "stroke-width": "1" }, dyn);
        label(dyn, P0 - 8, py(Math.pow(10, e)) + 5, ["0.01", "0.1", "1"][e + 2], { "class": "t-m", "font-size": "13", "text-anchor": "end" });
      }
      B.svg("path", { d: "M" + P0 + " " + PB + "H" + P1, "class": "ax", "stroke-width": "1.2" }, dyn);
      [1, 2, 5, 10].forEach(function (v) {
        B.svg("path", { d: "M" + fx(px(v)) + " " + PB + "v6", "class": "ax", "stroke-width": "1.1" }, dyn);
        label(dyn, px(v), PB + 22, String(v), { "class": "t-m", "font-size": "13", "text-anchor": "middle" });
      });
      label(dyn, P1, PB + 42, "distance, m", { "class": "t-m", "font-size": "13", "text-anchor": "end" });
      label(dyn, P0 - 30, 40, "the pixel’s value", { "class": "t-m", "font-size": "14" });
      var sky = [], lam = [], i, v;
      for (i = 0; i <= 60; i++) { v = Math.pow(10, i / 60); sky.push([px(v), py(1)]); lam.push([px(v), py(1 / (v * v))]); }
      B.svg("path", { d: B.path(sky), "class": "s-b nf", "stroke-width": lamp ? "1.4" : "3", opacity: lamp ? "0.45" : "1" }, dyn);
      B.svg("path", { d: B.path(lam), "class": "s-y nf", "stroke-width": lamp ? "3" : "1.4", opacity: lamp ? "1" : "0.45" }, dyn);
      B.svg("circle", { cx: fx(px(s)), cy: fx(py(1)), r: lamp ? "3" : "5", "class": "f-b" }, dyn);
      B.svg("circle", { cx: fx(px(s)), cy: fx(py(1 / (s * s))), r: lamp ? "5" : "3", "class": "f-y" }, dyn);
      label(dyn, P1, py(1) - 10, "lit by the sky", { "class": "t-b", "font-size": "13", "text-anchor": "end" });
      label(dyn, px(1.12), py(0.025), "by a lamp: 1/<tspan class=\"m\">s</tspan><tspan font-size=\"10\" dy=\"-6\">2</tspan>", { "class": "t-y", "font-size": "13" });

      var msg = "The patch the pixel sees: × <b>" + (s * s).toFixed(1) + "</b> its area at 1 m. The aperture’s solid angle from the wall: × <b>" +
        (1 / (s * s)).toFixed(3) + "</b>. Their product: <b>1</b>. ";
      msg += lamp ? "The lamp’s irradiance on the wall falls as 1/s², and the wall’s radiance with it, so the pixel reads <b>" + rel.toFixed(3) + "</b> of its value at 1 m."
        : "The wall’s radiance is the same at every distance, and so is the pixel’s value: <b>1.000</b> of its value at 1 m.";
      readout.innerHTML = msg;
    }
    function mode(m) {
      lamp = m;
      bSky.setAttribute("aria-pressed", m ? "false" : "true");
      bLamp.setAttribute("aria-pressed", m ? "true" : "false");
      draw();
    }
    var defs = B.svg("defs", null, dyn.parentNode);
    var gr = B.svg("radialGradient", { id: "glow7" }, defs);
    B.svg("stop", { offset: "0", "stop-color": "#f2cd5c", "stop-opacity": ".6" }, gr);
    B.svg("stop", { offset: "1", "stop-color": "#f2cd5c", "stop-opacity": "0" }, gr);
    bSky.addEventListener("click", function () { mode(false); });
    bLamp.addEventListener("click", function () { mode(true); });
    B.range(is, document.getElementById("cam-s-o"), function (v) { return v.toFixed(1) + " m"; }, draw);
  })();

  // ---- figure 1.10: metamerism ------------------------------------------------------------------------------
  (function () {
    var root = document.getElementById("met-fig");
    if (!root || typeof CMF_X === "undefined") return;
    var dyn = document.getElementById("met-dyn");
    var iw = document.getElementById("met-w");
    var readout = document.getElementById("met-readout");
    var N = CMF_X.length, LAM = [], i;
    for (i = 0; i < N; i++) LAM.push(380 + 5 * i);
    var PEAKS = [450, 530, 625];
    var SURF = {
      red: function (l) { return 0.04 + 0.86 / (1 + Math.exp(-(l - 600) / 10)); },
      green: function (l) { return 0.05 + 0.62 * Math.exp(-0.5 * Math.pow((l - 525) / 28, 2)); },
      purple: function (l) { return 0.05 + 0.55 * Math.exp(-0.5 * Math.pow((l - 440) / 22, 2)) + 0.65 / (1 + Math.exp(-(l - 630) / 12)); }
    };
    var buttons = { red: document.getElementById("met-red"), green: document.getElementById("met-green"), purple: document.getElementById("met-purple") };
    var surf = "red";
    var M = [[3.2406, -1.5372, -0.4986], [-0.9689, 1.8758, 0.0415], [0.0557, -0.2040, 1.0570]];

    function xyz(spec) {
      var X = 0, Y = 0, Z = 0;
      for (var k = 0; k < N; k++) { X += spec[k] * CMF_X[k]; Y += spec[k] * CMF_Y[k]; Z += spec[k] * CMF_Z[k]; }
      return [X, Y, Z];
    }
    function mul(m, v) { return [0, 1, 2].map(function (r) { return m[r][0] * v[0] + m[r][1] * v[1] + m[r][2] * v[2]; }); }
    function det3(a) {
      return a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) +
        a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
    }
    function solve(cols, t) {
      var A = [[cols[0][0], cols[1][0], cols[2][0]], [cols[0][1], cols[1][1], cols[2][1]], [cols[0][2], cols[1][2], cols[2][2]]];
      var d = det3(A);
      return [0, 1, 2].map(function (c) {
        var Ac = A.map(function (row, r) { return row.map(function (x, j) { return j === c ? t[r] : x; }); });
        return det3(Ac) / d;
      });
    }
    function hex(rgb) {
      return "#" + rgb.map(function (v) {
        v = Math.max(0, Math.min(1, v * 0.85));
        v = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
        var h = Math.round(v * 255).toString(16);
        return h.length < 2 ? "0" + h : h;
      }).join("");
    }
    function triple(v) { return "(" + v.map(function (x) { return x.toFixed(2); }).join(", ") + ")"; }

    var day = D65.slice(), wDay = xyz(day);
    day = day.map(function (x) { return x / wDay[1]; });
    wDay = xyz(day);

    function draw() {
      var w = parseFloat(iw.value);
      var lines = PEAKS.map(function (mu) {
        return LAM.map(function (l) { return Math.exp(-4 * Math.LN2 * (l - mu) * (l - mu) / (w * w)); });
      });
      var k = solve(lines.map(xyz), wDay);
      var led = LAM.map(function (l, j) { return k[0] * lines[0][j] + k[1] * lines[1][j] + k[2] * lines[2][j]; });
      var refl = LAM.map(SURF[surf]);
      var cDay = mul(M, xyz(day.map(function (x, j) { return x * refl[j]; })));
      var cLed = mul(M, xyz(led.map(function (x, j) { return x * refl[j]; })));
      var cLightDay = mul(M, wDay), cLightLed = mul(M, xyz(led));
      B.clear(dyn);

      // the spectra
      var x0 = 50, x1 = 470, yb = 250, yt = 56;
      function X(l) { return x0 + (l - 380) / 400 * (x1 - x0); }
      function Y(v) { return yb - v * (yb - yt); }
      [0.5, 1].forEach(function (v) { B.svg("path", { d: "M" + x0 + " " + fx(Y(v)) + "H" + x1, "class": "grid", "stroke-width": "1" }, dyn); });
      B.svg("path", { d: "M" + x0 + " " + yb + "H" + x1, "class": "ax", "stroke-width": "1.2" }, dyn);
      [400, 500, 600, 700].forEach(function (l) {
        label(dyn, X(l), 292, String(l), { "class": "t-m", "font-size": "13", "text-anchor": "middle" });
      });
      label(dyn, x1, 312, "wavelength (nm)", { "class": "t-m", "font-size": "13", "text-anchor": "end" });
      function curve(v, scale) { return B.path(LAM.map(function (l, j) { return [X(l), Y(v[j] * scale)]; })); }
      var mDay = Math.max.apply(null, day), mLed = Math.max.apply(null, led);
      B.svg("path", { d: curve(refl, 1) + "L" + x1 + " " + yb + "L" + x0 + " " + yb + "Z", "class": "f-p", "fill-opacity": "0.12" }, dyn);
      B.svg("path", { d: curve(refl, 1), "class": "s-p nf", "stroke-width": "2.4" }, dyn);
      B.svg("path", { d: curve(led, 0.95 / mLed), "class": "s-y nf", "stroke-width": "2.2" }, dyn);
      B.svg("path", { d: curve(day, 0.95 / mDay), "class": "s-y nf", "stroke-width": "2", "stroke-dasharray": "6 4", opacity: "0.85" }, dyn);
      B.svg("path", { d: "M50 26h24", "class": "s-y", "stroke-width": "2", "stroke-dasharray": "6 4" }, dyn);
      label(dyn, 80, 31, "daylight (D65)", { "class": "t-y", "font-size": "13" });
      B.svg("path", { d: "M178 26h24", "class": "s-y", "stroke-width": "2.2" }, dyn);
      label(dyn, 208, 31, "three LEDs", { "class": "t-y", "font-size": "13" });
      B.svg("path", { d: "M300 26h24", "class": "s-p", "stroke-width": "2.4" }, dyn);
      label(dyn, 330, 31, "reflectance", { "class": "t-p", "font-size": "13" });
      label(dyn, x0, 48, "lights scaled to their peaks; reflectance from 0 to 1", { "class": "t-m", "font-size": "12" });

      // the swatches
      var cA = 515, cB = 635, sw = 105, sh = 40;
      label(dyn, cA + sw / 2, 40, "daylight", { "class": "t-m", "font-size": "14", "text-anchor": "middle" });
      label(dyn, cB + sw / 2, 40, "three LEDs", { "class": "t-m", "font-size": "14", "text-anchor": "middle" });
      var rows = [
        ["the light: the same X, Y, Z", cLightDay, cLightLed, 52],
        ["the surface, from the spectra", cDay, cLed, 132],
        ["the surface, by RGB products", cDay, cDay, 212]
      ];
      rows.forEach(function (r) {
        label(dyn, cA, r[3] + 10, r[0], { "class": "lab", "font-size": "13" });
        B.svg("rect", { x: cA, y: r[3] + 18, width: sw, height: sh, rx: "3", fill: hex(r[1]) }, dyn);
        B.svg("rect", { x: cB, y: r[3] + 18, width: sw, height: sh, rx: "3", fill: hex(r[2]) }, dyn);
      });
      B.svg("rect", { x: cB - 3, y: 132 + 15, width: sw + 6, height: sh + 6, rx: "4", "class": "s-p nf", "stroke-width": "1.6" }, dyn);

      var ratio = (0.2126 * cLed[0] + 0.7152 * cLed[1] + 0.0722 * cLed[2]) / (0.2126 * cDay[0] + 0.7152 * cDay[1] + 0.0722 * cDay[2]);
      readout.innerHTML = "In linear Rec.709 RGB, the surface reflects <b>" + triple(cDay) + "</b> under daylight and <b>" +
        triple(cLed) + "</b> under the LEDs; an RGB renderer gives <b>" + triple(cDay) + "</b> under both. Its luminance under the LEDs is <b>" +
        (100 * ratio).toFixed(0) + "%</b> of its luminance under daylight.";
    }
    Object.keys(buttons).forEach(function (name) {
      buttons[name].addEventListener("click", function () {
        surf = name;
        Object.keys(buttons).forEach(function (n) { buttons[n].setAttribute("aria-pressed", n === name ? "true" : "false"); });
        draw();
      });
    });
    B.range(iw, document.getElementById("met-w-o"), function (v) { return v.toFixed(0) + " nm"; }, draw);
  })();
})();
