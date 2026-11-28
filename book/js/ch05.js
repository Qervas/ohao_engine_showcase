/* Chapter 5's figures, each computed from the chapter's equations.
   5.1 spheres of each model, per pixel, lit or in a white furnace; 5.2 a field of V-grooves seen by an eye;
   5.5 the lobes in the plane of incidence; 5.6 clipped-LTC sampling and the weights its samples carry. */
(function () {
  "use strict";
  if (!window.Book) return;
  var B = window.Book;
  var PI = Math.PI;
  var C1 = 0.5 - 2 / (3 * PI);            // (5.6)
  var C2 = 2 / 3 - 28 / (15 * PI);         // (5.9)

  // ---- the model, (5.6) to (5.14), as pi times the BRDF of a white surface -------------------------------------

  // G of (5.8), from mu = cos(theta).
  function G(mu) {
    mu = Math.min(1, Math.max(1e-7, mu));
    var s = Math.sqrt(Math.max(0, 1 - mu * mu));
    return s * (Math.acos(mu) - s * mu) + (2 / 3) * ((s / mu) * (1 - s * s * s) - s);
  }
  function EF(mu, r) { var a = 1 / (1 + C1 * r); return a + r * a / PI * G(mu); }   // (5.8)
  function avgEF(r) { return (1 + C2 * r) / (1 + C1 * r); }                          // (5.9)
  function rhoMs(rho, r) { var a = avgEF(r); return rho * rho * a / (1 - rho * (1 - a)); }   // (5.12)
  // pi f_F / rho, (5.6)
  function fonPi(mui, muo, s, r) {
    var t = s > 0 ? Math.max(mui, muo) : 1;
    return (1 + r * s / t) / (1 + C1 * r);
  }
  // pi f_ms / rho_ms, (5.11); zero at r = 0, where the 0/0 is removable.
  function msPi(efi, efo, r) {
    if (r < 1e-4) return 0;
    return (1 - efi) * (1 - efo) / (1 - avgEF(r));
  }

  function pressGroup(buttons, active) {
    Array.prototype.forEach.call(buttons, function (b) { b.setAttribute("aria-pressed", b === active ? "true" : "false"); });
  }
  function text(parent, x, y, str, cls, size, anchor) {
    var t = B.svg("text", { x: x, y: y, "font-size": size || 14, "text-anchor": anchor || "start" }, parent);
    if (cls) t.setAttribute("class", cls);
    t.textContent = str;
    return t;
  }
  // "omega" with a subscript, as text in a figure
  function omega(parent, x, y, sub, cls, anchor) {
    var t = text(parent, x, y, "ω", "m " + cls, 18, anchor || "start");
    var s = B.svg("tspan", { "font-size": 12, dy: 4 }, t);
    s.textContent = sub;
    return t;
  }
  function marker(defs, id, cls) {
    var m = B.svg("marker", { id: id, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: "auto-start-reverse" }, defs);
    B.svg("path", { d: "M0 0L10 5L0 10z", "class": cls }, m);
  }
  function fix(v, n) { return (Math.abs(v) < 0.5 * Math.pow(10, -n) ? 0 : v).toFixed(n); }

  // ---- figure 5.1: the sphere lab ----------------------------------------------------------------------------------
  (function () {
    var fig = document.getElementById("fig-5-1");
    if (!fig) return;
    var img = fig.querySelector("#lab-img");
    var bg = fig.querySelector("#lab-furnace");
    var dyn = fig.querySelector("#lab-dyn");
    var phIn = fig.querySelector("#lab-phase"), phOut = fig.querySelector("#lab-phase-o");
    var rIn = fig.querySelector("#lab-r"), rOut = fig.querySelector("#lab-r-o");
    var furnB = fig.querySelector("#lab-furnace-b");
    var rhoBs = fig.querySelectorAll("button[data-rho]");
    var read = fig.querySelector(".readout");
    var RHO = { white: [1, 1, 1], grey: [0.8, 0.8, 0.8], terracotta: [0.60, 0.25, 0.12] };
    var rhoKey = "grey", furnace = false;
    var S = 2;                                       // canvas pixels per unit of the drawing
    var IX = 0, IY = 14, IW = 760, IH = 182;         // where the image sits in the drawing
    var CX = [100, 280, 460, 640], CY = 105, R = 72;
    var NAMES = ["Lambert", "FON", "EON", "Lommel–Seeliger"];
    var EXPO = 0.62;                                 // radiance 1 shows as the furnace's grey
    var PX0 = 70, PX1 = 590, PY0 = 404, SC = 125;   // the profile: value 0 at PY0, 1.24 at the top of the clip
    var defs = B.svg("defs", {}, fig.querySelector("svg"));
    var clip = B.svg("clipPath", { id: "c51" }, defs);
    B.svg("rect", { x: PX0 - 4, y: PY0 - 1.24 * SC, width: PX1 - PX0 + 8, height: 1.24 * SC + 4 }, clip);
    var canvas = document.createElement("canvas");
    canvas.width = IW * S;
    canvas.height = IH * S;
    var ctx = canvas.getContext("2d");
    var LUT = new Uint8ClampedArray(4096);
    for (var i = 0; i < 4096; i++) {
      var v = i / 4095;
      LUT[i] = Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
    }
    function enc(L) { var v = L * EXPO; return LUT[v <= 0 ? 0 : v >= 1 ? 4095 : (v * 4095) | 0]; }

    // Radiance of model k at a point with cosines mui, muo, for each channel (light of irradiance pi, so a white
    // Lambertian surface facing the light has radiance 1), or its directional albedo in the furnace.
    function radiance(k, mui, muo, s, r, rho, rms, out) {
      var c;
      if (furnace) {
        var ef = EF(muo, r);
        for (c = 0; c < 3; c++) {
          out[c] = k === 0 ? rho[c] : k === 1 ? rho[c] * ef : rho[c] * ef + rms[c] * (1 - ef);
        }
        return;
      }
      if (mui <= 0) { out[0] = out[1] = out[2] = 0; return; }
      if (k === 0) { for (c = 0; c < 3; c++) out[c] = rho[c] * mui; return; }
      if (k === 3) { var ls = 2 * mui / (mui + muo); for (c = 0; c < 3; c++) out[c] = rho[c] * ls; return; }
      var ff = fonPi(mui, muo, s, r) * mui;
      if (k === 1) { for (c = 0; c < 3; c++) out[c] = rho[c] * ff; return; }
      var fm = msPi(EF(mui, r), EF(muo, r), r) * mui;
      for (c = 0; c < 3; c++) out[c] = rho[c] * ff + rms[c] * fm;
    }

    var pending = false;
    function schedule() {
      if (pending) return;
      pending = true;
      (window.requestAnimationFrame || setTimeout)(function () { pending = false; draw(); });
    }

    function draw() {
      var alpha = parseFloat(phIn.value) * PI / 180, r = parseFloat(rIn.value);
      phOut.textContent = Math.round(parseFloat(phIn.value)) + "°";
      rOut.textContent = r.toFixed(2);
      var rho = RHO[rhoKey];
      var rms = [rhoMs(rho[0], r), rhoMs(rho[1], r), rhoMs(rho[2], r)];
      var sa = Math.sin(alpha), ca = Math.cos(alpha);
      var im = ctx.createImageData(canvas.width, canvas.height), d = im.data;
      var out = [0, 0, 0];
      for (var k = 0; k < 4; k++) {
        if (furnace && k === 3) continue;
        var x0 = Math.floor((CX[k] - R - IX) * S) - 1, x1 = Math.ceil((CX[k] + R - IX) * S) + 1;
        var y0 = Math.floor((CY - R - IY) * S) - 1, y1 = Math.ceil((CY + R - IY) * S) + 1;
        for (var py = Math.max(0, y0); py < Math.min(canvas.height, y1); py++) {
          var ny = -((py + 0.5) / S + IY - CY) / R;
          for (var px = Math.max(0, x0); px < Math.min(canvas.width, x1); px++) {
            var nx = ((px + 0.5) / S + IX - CX[k]) / R;
            var d2 = nx * nx + ny * ny, dist = Math.sqrt(d2);
            var cov = (1 - dist) * R * S + 0.5;
            if (cov <= 0) continue;
            if (cov > 1) cov = 1;
            if (dist > 1) { nx /= dist; ny /= dist; d2 = 1; }
            var nz = Math.sqrt(Math.max(0, 1 - d2));
            var muo = Math.max(1e-4, nz), mui = nx * sa + nz * ca;
            radiance(k, mui, muo, ca - mui * muo, r, rho, rms, out);
            var o = 4 * (py * canvas.width + px);
            d[o] = enc(out[0]); d[o + 1] = enc(out[1]); d[o + 2] = enc(out[2]); d[o + 3] = Math.round(255 * cov);
          }
        }
      }
      ctx.putImageData(im, 0, 0);
      img.setAttribute("href", canvas.toDataURL("image/png"));
      bg.setAttribute("visibility", furnace ? "visible" : "hidden");

      // labels and the profile along the equator
      B.clear(dyn);
      var ink = furnace ? "fill:#1c2230" : null;
      for (k = 0; k < 4; k++) {
        var t = text(dyn, CX[k], 205, NAMES[k], null, 15, "middle");
        if (ink) t.setAttribute("style", ink);
      }
      if (furnace) {
        var tl = text(dyn, CX[3], CY - 6, "a single-scattering law:", null, 13, "middle");
        tl.setAttribute("style", ink);
        tl = text(dyn, CX[3], CY + 12, "no furnace", null, 13, "middle");
        tl.setAttribute("style", ink);
      }
      B.svg("path", { d: "M" + PX0 + " " + PY0 + "H" + PX1 + "M" + PX0 + " " + PY0 + "V" + (PY0 - 155), "class": "ax", "stroke-width": 1.2 }, dyn);
      [0.5, 1].forEach(function (v) {
        B.svg("path", { d: "M" + PX0 + " " + (PY0 - SC * v) + "H" + PX1, "class": "grid", "stroke-width": 1 }, dyn);
        text(dyn, PX0 - 8, PY0 - SC * v + 5, v === 1 ? "1" : "0.5", "t-m", 13, "end");
      });
      text(dyn, PX0 - 8, PY0 + 5, "0", "t-m", 13, "end");
      text(dyn, PX0, PY0 + 20, "limb", "t-m", 13, "middle");
      text(dyn, (PX0 + PX1) / 2, PY0 + 20, "centre", "t-m", 13, "middle");
      text(dyn, PX1, PY0 + 20, alpha > 0 ? "limb, toward the light" : "limb", "t-m", 13, "end");
      text(dyn, 22, PY0 - 75, furnace ? "albedo seen" : "luminance", "t-m", 13, "middle").setAttribute("transform", "rotate(-90 22 " + (PY0 - 75) + ")");
      var styles = [["6 4", 2], ["2 3", 2.2], [null, 2.4], ["10 4 2 4", 1.6]];
      var lum = function (c) { return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
      var at = function (k, x) {
        var nz = Math.sqrt(Math.max(0, 1 - x * x)), muo = Math.max(1e-4, nz), mui = x * sa + nz * ca;
        radiance(k, mui, muo, ca - mui * muo, r, rho, rms, out);
        return lum(out);
      };
      var curves = B.svg("g", { "clip-path": "url(#c51)" }, dyn);
      for (k = 0; k < 4; k++) {
        if (furnace && k === 3) continue;
        var pts = [];
        for (var j = 0; j <= 200; j++) {
          var x = -0.9995 + 1.999 * j / 200;
          pts.push([PX0 + (x + 1) / 2 * (PX1 - PX0), PY0 - SC * Math.min(2, at(k, x))]);
        }
        var a = { d: B.path(pts), "class": "s-b nf", "stroke-width": styles[k][1] };
        if (styles[k][0]) a["stroke-dasharray"] = styles[k][0];
        if (k === 3) a.opacity = 0.75;
        B.svg("path", a, curves);
      }
      // legend
      for (k = 0; k < 4; k++) {
        var ly = 262 + 22 * k;
        if (furnace && k === 3) continue;
        var la = { d: "M612 " + ly + "H646", "class": "s-b", "stroke-width": styles[k][1] };
        if (styles[k][0]) la["stroke-dasharray"] = styles[k][0];
        B.svg("path", la, dyn);
        text(dyn, 654, ly + 5, NAMES[k], null, 13);
      }
      var c0 = [at(0, 0), at(1, 0), at(2, 0), at(3, 0)], e0 = [at(0, 0.97), at(1, 0.97), at(2, 0.97), at(3, 0.97)];
      if (furnace) {
        read.innerHTML = "In the furnace each sphere shows its directional albedo, against a sky of 1. At the centre: Lambert <b>" +
          fix(c0[0], 2) + "</b>, FON <b>" + fix(c0[1], 2) + "</b>, EON <b>" + fix(c0[2], 2) + "</b>; near the limb: " +
          fix(e0[0], 2) + ", " + fix(e0[1], 2) + ", " + fix(e0[2], 2) + ".";
      } else {
        read.innerHTML = "Luminance at the centre: Lambert <b>" + fix(c0[0], 2) + "</b>, FON <b>" + fix(c0[1], 2) +
          "</b>, EON <b>" + fix(c0[2], 2) + "</b>, Lommel–Seeliger <b>" + fix(c0[3], 2) + "</b>; near the limb" +
          (alpha > 0 ? " toward the light: " : ": ") + fix(e0[0], 2) + ", " + fix(e0[1], 2) + ", " + fix(e0[2], 2) + ", " + fix(e0[3], 2) + ".";
      }
    }

    B.range(phIn, null, function () { return ""; }, schedule);
    B.range(rIn, null, function () { return ""; }, schedule);
    Array.prototype.forEach.call(rhoBs, function (b) {
      b.addEventListener("click", function () { rhoKey = b.getAttribute("data-rho"); pressGroup(rhoBs, b); schedule(); });
    });
    furnB.addEventListener("click", function () {
      furnace = !furnace;
      furnB.setAttribute("aria-pressed", furnace ? "true" : "false");
      schedule();
    });
  })();

  // ---- figure 5.2: the V-groove ----------------------------------------------------------------------------------
  (function () {
    var fig = document.getElementById("fig-5-2");
    if (!fig) return;
    var g = fig.querySelector("#g52");
    var lIn = fig.querySelector("#l52"), lOut = fig.querySelector("#l52o");
    var eIn = fig.querySelector("#e52"), eOut = fig.querySelector("#e52o");
    var bounceB = fig.querySelector("#b52");
    var read = fig.querySelector(".readout");
    var svg = fig.querySelector("svg");
    var defs = B.svg("defs", {}, svg);
    marker(defs, "m52y", "f-y");
    marker(defs, "m52b", "f-b");
    marker(defs, "m52r", "f-r");
    var GAM = PI / 4, W = 100, H = W / 2 * Math.tan(GAM), RIM = 192, X0 = 130, NG = 5;
    var ELL = (W / 2) / Math.cos(GAM);
    var bounce = false;

    // The fraction of a face, from its top edge down, that a direction at angle th (from the vertical) reaches:
    // zero for a face turned away, else cut by the opposite face once th is lower than the faces are steep.
    function frac(th, psi) {
      var c = Math.cos(th - psi);
      if (c <= 1e-9) return 0;
      return Math.min(1, 2 * Math.cos(th) * Math.cos(GAM) / c);
    }
    function op(b) { return 0.12 + 0.88 * b; }

    function draw() {
      var tl = parseFloat(lIn.value) * PI / 180, te = parseFloat(eIn.value) * PI / 180;
      lOut.textContent = Math.round(parseFloat(lIn.value)).toString().replace("-", "−") + "°";
      eOut.textContent = Math.round(parseFloat(eIn.value)).toString().replace("-", "−") + "°";
      B.clear(g);
      // the body
      var prof = [[X0 - 20, RIM]];
      for (var j = 0; j < NG; j++) prof.push([X0 + j * W, RIM], [X0 + j * W + W / 2, RIM + H]);
      prof.push([X0 + NG * W, RIM], [X0 + NG * W + 20, RIM]);
      B.svg("path", { d: B.path(prof) + "L" + (X0 + NG * W + 20) + " " + (RIM + H + 22) + "L" + (X0 - 20) + " " + (RIM + H + 22) + "Z", "class": "f-w", "fill-opacity": 0.06 }, g);
      var faces = [{ psi: GAM }, { psi: -GAM }];
      faces.forEach(function (f) {
        f.lit = frac(tl, f.psi);
        f.vis = frac(te, f.psi);
        f.b = Math.max(0, Math.cos(tl - f.psi));
        f.proj = Math.max(0, Math.cos(te - f.psi));
      });
      for (j = 0; j < NG; j++) {
        var gx = X0 + j * W;
        faces.forEach(function (f, i) {
          var top = i === 0 ? [gx, RIM] : [gx + W, RIM], bot = [gx + W / 2, RIM + H];
          var at = function (u) { return [top[0] + u * (bot[0] - top[0]), top[1] + u * (bot[1] - top[1])]; };
          if (f.lit > 0) B.svg("path", { d: B.path([top, at(f.lit)]), "class": "s-b", "stroke-width": 6, "stroke-linecap": "butt", opacity: op(f.b) }, g);
          if (f.lit < 1) B.svg("path", { d: B.path([at(f.lit), bot]), "class": "s-m", "stroke-width": 6, opacity: 0.3 }, g);
          if (f.vis > 0) {
            var nxs = Math.sin(f.psi) * 8, nys = -Math.cos(f.psi) * 8;
            var p0 = top, p1 = at(f.vis);
            B.svg("path", { d: B.path([[p0[0] + nxs, p0[1] + nys], [p1[0] + nxs, p1[1] + nys]]), "class": "s-g", "stroke-width": 2 }, g);
          }
          if (j === 2) {
            var m = at(0.5);
            B.svg("path", { d: B.path([m, [m[0] + Math.sin(f.psi) * 26, m[1] - Math.cos(f.psi) * 26]]), "class": "s-r", "stroke-width": 1.6, "marker-end": "url(#m52r)" }, g);
          }
        });
      }
      // the light: a lamp and parallel rays
      var lx = Math.sin(tl), ly = Math.cos(tl);
      var LC = [380 + 140 * lx, RIM - 140 * ly];
      [-50, 0, 50].forEach(function (o) {
        var tx = 380 + o, ty = RIM - 14;
        var sx = tx + 100 * lx, sy = ty - 100 * ly;
        B.svg("path", { d: "M" + sx.toFixed(1) + " " + sy.toFixed(1) + "L" + tx.toFixed(1) + " " + ty.toFixed(1), "class": "s-y", "stroke-width": 1.6, "marker-end": "url(#m52y)" }, g);
      });
      B.svg("circle", { cx: LC[0].toFixed(1), cy: LC[1].toFixed(1), r: 10, "class": "f-y" }, g);
      // the eye
      var ex = Math.sin(te), ey = Math.cos(te);
      var EC = [380 + 174 * ex, RIM - 174 * ey];
      B.svg("path", { d: "M" + EC[0].toFixed(1) + " " + EC[1].toFixed(1) + "L380 " + RIM, "class": "s-g", "stroke-width": 1.2, "stroke-dasharray": "4 4", opacity: 0.85 }, g);
      B.svg("path", { d: "M" + (EC[0] - 16).toFixed(1) + " " + EC[1].toFixed(1) + "Q" + EC[0].toFixed(1) + " " + (EC[1] - 12).toFixed(1) + " " + (EC[0] + 16).toFixed(1) + " " + EC[1].toFixed(1) +
        "Q" + EC[0].toFixed(1) + " " + (EC[1] + 12).toFixed(1) + " " + (EC[0] - 16).toFixed(1) + " " + EC[1].toFixed(1) + "Z", "class": "s-g nf", "stroke-width": 1.8 }, g);
      B.svg("circle", { cx: EC[0].toFixed(1), cy: EC[1].toFixed(1), r: 4.5, "class": "f-g" }, g);

      // what the eye sees of one groove: each visible span, at its projected width, in its brightness
      var ux = Math.cos(te), uy = Math.sin(te);   // the image axis, perpendicular to the view
      var u = function (p) { return p[0] * ux - p[1] * uy; };   // p in groove units, y up
      var segs = [];
      faces.forEach(function (f, i) {
        if (f.vis <= 0) return;
        var top = i === 0 ? [0, 0] : [W, 0], bot = [W / 2, -H];
        var at = function (t) { return [top[0] + t * (bot[0] - top[0]), top[1] + t * (bot[1] - top[1])]; };
        var cut = Math.min(f.lit, f.vis);
        if (cut > 0) segs.push({ a: u(top), b: u(at(cut)), lit: f.b, w: ELL * cut * f.proj });
        if (f.vis > cut) segs.push({ a: u(at(cut)), b: u(at(f.vis)), lit: 0, w: ELL * (f.vis - cut) * f.proj });
      });
      segs.forEach(function (s) { var lo = Math.min(s.a, s.b), hi = Math.max(s.a, s.b); s.a = lo; s.b = hi; });
      segs.sort(function (p, q) { return p.a - q.a; });
      var total = W * Math.cos(te), umin = segs.length ? segs[0].a : 0;
      var BX = 250, BW = 260, BY = 282;
      text(g, BX - 12, BY + 13, "the eye sees one groove", "t-m", 13, "end");
      text(g, BX - 12, BY + 39, "a flat Lambertian surface", "t-m", 13, "end");
      var mean = 0, litShare = 0;
      segs.forEach(function (s) {
        var x = BX + (s.a - umin) / total * BW, w = Math.max(0, (s.b - s.a) / total * BW);
        if (s.lit > 0) B.svg("rect", { x: x.toFixed(1), y: BY, width: w.toFixed(1), height: 18, "class": "f-b", "fill-opacity": op(s.lit) }, g);
        else B.svg("rect", { x: x.toFixed(1), y: BY, width: w.toFixed(1), height: 18, "class": "f-m", "fill-opacity": 0.22 }, g);
        mean += s.w * s.lit;
        if (s.lit > 0) litShare += s.w;
      });
      mean /= total;
      litShare /= total;
      var flat = Math.max(0, Math.cos(tl));
      B.svg("rect", { x: BX, y: BY + 26, width: BW, height: 18, "class": "f-b", "fill-opacity": op(flat) }, g);
      B.svg("rect", { x: BX, y: BY, width: BW, height: 18, "class": "ax", "stroke-width": 1, fill: "none" }, g);
      B.svg("rect", { x: BX, y: BY + 26, width: BW, height: 18, "class": "ax", "stroke-width": 1, fill: "none" }, g);
      text(g, BX + BW + 12, BY + 13, "mean " + mean.toFixed(2), null, 13);
      text(g, BX + BW + 12, BY + 39, "mean " + flat.toFixed(2), null, 13);

      // legend
      B.svg("path", { d: "M586 26H616", "class": "s-b", "stroke-width": 6, opacity: op(0.9) }, g);
      text(g, 624, 31, "lit, by its cosine", null, 13);
      B.svg("path", { d: "M586 48H616", "class": "s-m", "stroke-width": 6, opacity: 0.3 }, g);
      text(g, 624, 53, "unlit", null, 13);
      B.svg("path", { d: "M586 70H616", "class": "s-g", "stroke-width": 2 }, g);
      text(g, 624, 75, "seen by the eye", null, 13);
      B.svg("path", { d: "M586 92H614", "class": "s-r", "stroke-width": 1.6, "marker-end": "url(#m52r)" }, g);
      text(g, 624, 97, "a face's normal", null, 13);

      // one bounce between the faces of the middle groove
      var extra = "";
      if (bounce) {
        var gx2 = X0 + 2 * W;
        var lit = faces[0].b >= faces[1].b ? 0 : 1, oth = 1 - lit;
        var F1 = faces[lit], F2 = faces[oth];
        var top1 = lit === 0 ? [gx2, RIM] : [gx2 + W, RIM], top2 = oth === 0 ? [gx2, RIM] : [gx2 + W, RIM], bt = [gx2 + W / 2, RIM + H];
        var on = function (top, t) { return [top[0] + t * (bt[0] - top[0]), top[1] + t * (bt[1] - top[1])]; };
        var P1 = on(top1, Math.max(0.15, Math.min(F1.lit, 1)) * 0.55), P2 = on(top2, F2.vis > 0 ? F2.vis * 0.5 : 0.5);
        B.svg("path", { d: B.path([[P1[0] + 70 * lx, P1[1] - 70 * ly], P1]), "class": "s-y", "stroke-width": 1.8 }, g);
        B.svg("path", { d: B.path([P1, P2]), "class": "s-b", "stroke-width": 1.8, "stroke-dasharray": "4 3", "marker-end": "url(#m52b)" }, g);
        B.svg("path", { d: B.path([P2, [P2[0] + 46 * ex, P2[1] - 46 * ey]]), "class": "s-b", "stroke-width": 1.8, "marker-end": "url(#m52b)" }, g);
        extra = " The dashed path is light that one face reflects onto the other: the qualitative models leave it out, and EON's second lobe returns light of this kind.";
      }
      read.innerHTML = "Of what the eye sees of a groove, <b>" + Math.round(100 * litShare) + "%</b> is lit; its mean brightness is <b>" +
        mean.toFixed(2) + "</b>, a flat Lambertian surface's <b>" + flat.toFixed(2) + "</b>" +
        (flat > 0.02 ? ", a ratio of <b>" + (mean / flat).toFixed(2) + "</b>." : ".") + " Brightness is relative to a face lit head on; light and eye angles are from the vertical, negative to the left." + extra;
    }
    B.range(lIn, null, function () { return ""; }, draw);
    B.range(eIn, null, function () { return ""; }, draw);
    bounceB.addEventListener("click", function () {
      bounce = !bounce;
      bounceB.setAttribute("aria-pressed", bounce ? "true" : "false");
      draw();
    });
  })();

  // ---- figure 5.5: the lobes in the plane of incidence -------------------------------------------------------------
  (function () {
    var fig = document.getElementById("fig-5-5");
    if (!fig) return;
    var svg = fig.querySelector("svg");
    var defs = B.svg("defs", {}, svg);
    var clip = B.svg("clipPath", { id: "c55" }, defs);
    B.svg("rect", { x: 8, y: 8, width: 744, height: 293 }, clip);
    var g = B.svg("g", {}, svg);
    var rIn = fig.querySelector("#r55"), tIn = fig.querySelector("#t55"), aIn = fig.querySelector("#a55");
    var rOut = fig.querySelector("#r55o"), tOut = fig.querySelector("#t55o"), aOut = fig.querySelector("#a55o");
    var read = fig.querySelector(".readout");
    var O = [380, 300], RL = 124;     // Lambert's half circle keeps this radius

    function draw() {
      var r = parseFloat(rIn.value), ti = parseFloat(tIn.value) * PI / 180, rho = parseFloat(aIn.value);
      rOut.textContent = r.toFixed(2);
      tOut.textContent = Math.round(parseFloat(tIn.value)) + "°";
      aOut.textContent = rho.toFixed(2);
      B.clear(g);
      var mui = Math.cos(ti), sini = Math.sin(ti), efi = EF(mui, r);
      var rms = rhoMs(rho, r), msScale = rho > 0 ? rms / rho : 0;   // f_ms relative to Lambert's rho / pi
      var fon = [], eon = [];
      for (var k = -179; k <= 179; k++) {
        var to = k * 0.5 * PI / 180, muo = Math.cos(to);
        var s = (to < 0 ? 1 : -1) * sini * Math.sin(Math.abs(to));     // the light is on the left
        var vf = fonPi(mui, muo, s, r);
        var vm = vf + msScale * msPi(efi, EF(muo, r), r);
        fon.push([O[0] + RL * vf * Math.sin(to), O[1] - RL * vf * Math.cos(to)]);
        eon.push([O[0] + RL * vm * Math.sin(to), O[1] - RL * vm * Math.cos(to)]);
      }
      var lob = B.svg("g", { "clip-path": "url(#c55)" }, g);
      B.svg("path", { d: B.path([O].concat(eon).concat([O])) + "Z", "class": "f-p", "fill-opacity": 0.16 }, lob);
      B.svg("path", { d: B.path([O].concat(fon).concat([O])) + "Z", "class": "f-p", "fill-opacity": 0.34 }, lob);
      B.svg("path", { d: B.path(fon), "class": "s-p nf", "stroke-width": 1.6, "stroke-dasharray": "5 4" }, lob);
      B.svg("path", { d: B.path(eon), "class": "s-p nf", "stroke-width": 2.4 }, lob);
      B.svg("path", { d: "M" + (O[0] - RL) + " " + O[1] + "A" + RL + " " + RL + " 0 0 1 " + (O[0] + RL) + " " + O[1],
        "class": "ax", "stroke-width": 1.4, "stroke-dasharray": "6 5" }, g);
      text(g, O[0] + RL * 0.72 + 6, O[1] - RL * 0.72 - 4, "Lambert", "t-m", 13);
      B.svg("path", { d: "M40 " + O[1] + "H720", "class": "surf", "stroke-width": 1.6 }, g);
      var lx = O[0] - 250 * sini, ly = O[1] - 250 * mui;
      B.svg("path", { d: "M" + O[0] + " " + O[1] + "L" + lx.toFixed(1) + " " + ly.toFixed(1), "class": "s-y", "stroke-width": 2 }, g);
      B.svg("circle", { cx: lx.toFixed(1), cy: ly.toFixed(1), r: 9, "class": "f-y" }, g);
      omega(g, lx - 14, ly - 6, "i", "t-y", "end");
      // legend
      B.svg("rect", { x: 520, y: 30, width: 30, height: 14, "class": "f-p", "fill-opacity": 0.34 }, g);
      text(g, 558, 42, "FON, single scattering", null, 14);
      B.svg("rect", { x: 520, y: 54, width: 30, height: 14, "class": "f-p", "fill-opacity": 0.16 }, g);
      text(g, 558, 66, "EON's second lobe", null, 14);
      B.svg("path", { d: "M520 86H550", "class": "s-p", "stroke-width": 2.4 }, g);
      text(g, 558, 91, "EON", null, 14);
      text(g, O[0] - 90, O[1] + 24, "the light's side", "t-m", 13, "end");
      text(g, O[0] + 90, O[1] + 24, "the far side", "t-m", 13);
      var E = rho * efi + rms * (1 - efi);
      read.innerHTML = "Light at " + Math.round(ti * 180 / PI) + "°: a white FON surface reflects <b>" + efi.toFixed(3) +
        "</b> of it, and ⟨<i>Ê</i><sub>F</sub>⟩ = <b>" + avgEF(r).toFixed(3) + "</b>. At albedo " + rho.toFixed(2) +
        ", <i>ρ</i><sub>ms</sub> = <b>" + rms.toFixed(3) + "</b>, and EON reflects <b>" + E.toFixed(3) + "</b> of the light, against <b>" +
        (rho * efi).toFixed(3) + "</b> for FON and " + rho.toFixed(3) + " for Lambert.";
    }
    B.range(rIn, null, function () { return ""; }, draw);
    B.range(tIn, null, function () { return ""; }, draw);
    B.range(aIn, null, function () { return ""; }, draw);
  })();

  // ---- figure 5.6: clipped-LTC sampling -----------------------------------------------------------------------------
  (function () {
    var fig = document.getElementById("fig-5-6");
    if (!fig) return;
    var svg = fig.querySelector("svg");
    var g = fig.querySelector("#g56");
    var defs = B.svg("defs", {}, svg);
    marker(defs, "m56g", "f-g");
    var tIn = fig.querySelector("#t56"), tOut = fig.querySelector("#t56o");
    var rIn = fig.querySelector("#r56"), rOut = fig.querySelector("#r56o");
    var modeBs = fig.querySelectorAll("button[data-mode]");
    var newB = fig.querySelector("#n56");
    var read = fig.querySelector(".readout");
    var mode = "mix", seed = 7, N = 360;
    var RP = 92;
    var P1 = [130, 152], P2 = [380, 244], P3 = [630, 244];

    // The authors' fit of the matrix (5.16), as functions of mu_o and r, and the share of uniform sampling (5.19).
    function coeffs(mu, r) {
      return {
        a: 1 + r * (0.303392 + (-0.518982 + 0.111709 * mu) * mu + (-0.276266 + 0.335918 * mu) * r),
        b: r * (-1.16407 + 1.15859 * mu + (0.150815 - 0.150105 * mu) * r) / (mu * mu * mu - 1.43545),
        c: 1 + r * (0.20013 + (-0.506373 + 0.261777 * mu) * mu),
        d: r * (0.540852 + (-1.01625 + 0.475392 * mu) * mu) / (-1.0743 + (0.0725628 + mu) * mu)
      };
    }
    function shareUniform(mu, r) {
      return Math.pow(r, 0.1) * (0.162925 + (-0.372058 + (0.538233 - 0.290822 * mu) * mu) * mu);
    }
    // The CLTC density (5.17) with (5.18) in place of D_H, at a direction w above the horizon.
    function pdfCLTC(w, M) {
      var det = M.c * (M.a - M.b * M.d);
      // M^-1 w
      var vx = (w[0] - M.b * w[2]) / (M.a - M.b * M.d);
      var vy = w[1] / M.c;
      var vz = (M.a * w[2] - M.d * w[0]) / (M.a - M.b * M.d);
      var len = Math.sqrt(vx * vx + vy * vy + vz * vz);
      if (vz <= 0) return 0;
      var cosP = 1 / Math.sqrt(1 + M.d * M.d);
      var pH = (vz / len) / (PI / 2 * (1 + cosP));
      return pH / (det * len * len * len);
    }
    // pi f mu_i / pi for a white EON surface: f mu_i
    function fmu(w, wo, muo, efo, r) {
      var mui = w[2];
      if (mui <= 0) return 0;
      var s = w[0] * wo[0] + w[1] * wo[1] + w[2] * wo[2] - mui * muo;
      return (fonPi(mui, muo, s, r) + msPi(EF(mui, r), efo, r)) * mui / PI;
    }

    // Exact weight statistics by quadrature over the hemisphere (mu = u^2 spacing resolves the horizon; the lobe is
    // symmetric in y, so half the azimuths suffice).
    var cache = {};
    function stats(muo, r) {
      var key = muo.toFixed(5) + "/" + r.toFixed(3);
      if (cache[key]) return cache[key];
      var M = coeffs(muo, r), pu = r > 0 ? shareUniform(muo, r) : 0;
      var so = Math.sqrt(1 - muo * muo), wo = [so, 0, muo], efo = EF(muo, r);
      var NU = 110, NP = 110, E = 0, cos2 = 0, cosMax = 0, mix2 = 0, mixMax = 0, miss = 0;
      for (var i = 0; i < NU; i++) {
        var u = (i + 0.5) / NU, mu = u * u, dmu = 2 * u / NU, st = Math.sqrt(1 - mu * mu);
        for (var j = 0; j < NP; j++) {
          var ph = (j + 0.5) / NP * PI, dA = dmu * (PI / NP) * 2;
          var w = [st * Math.cos(ph), st * Math.sin(ph), mu];
          var gv = fmu(w, wo, muo, efo, r);
          var pc = mu / PI, pl = r > 0 ? pdfCLTC(w, M) : pc, pm = pu / (2 * PI) + (1 - pu) * pl;
          E += gv * dA;
          cos2 += gv * gv / pc * dA;
          cosMax = Math.max(cosMax, gv / pc);
          mix2 += gv * gv / pm * dA;
          mixMax = Math.max(mixMax, gv / pm);
          if (pl <= 0) miss += gv * dA;
        }
      }
      return (cache[key] = { E: E, cosVar: cos2 - E * E, cosMax: cosMax, mixVar: mix2 - E * E, mixMax: mixMax, miss: miss / E, pu: pu });
    }

    function draw() {
      var th = parseFloat(tIn.value) * PI / 180, r = parseFloat(rIn.value);
      tOut.textContent = Math.round(parseFloat(tIn.value)) + "°";
      rOut.textContent = r.toFixed(2);
      var muo = Math.max(0.005, Math.cos(th)), so = Math.sqrt(1 - muo * muo), wo = [so, 0, muo], efo = EF(muo, r);
      var M = coeffs(muo, r), pu = r > 0 ? shareUniform(muo, r) : 0;
      var useLTC = mode !== "cos" && r > 0;
      var cosP = useLTC ? 1 / Math.sqrt(1 + M.d * M.d) : 1, half = 0.5 * (1 + cosP);
      B.clear(g);
      text(g, P1[0], 30, "1 · uniform in the clipped disk", "t-m", 14, "middle");
      text(g, P2[0], 30, "2 · lifted to the hemisphere", "t-m", 14, "middle");
      text(g, P3[0], 30, "3 · transformed by M", "t-m", 14, "middle");
      // panel 1: the disk and the clipped region
      B.svg("circle", { cx: P1[0], cy: P1[1], r: RP, "class": "ax", "stroke-width": 1, "stroke-dasharray": "3 4" }, g);
      var reg = "M" + P1[0] + " " + (P1[1] - RP) + "A" + RP + " " + RP + " 0 0 0 " + P1[0] + " " + (P1[1] + RP) +
        "A" + (RP * cosP).toFixed(2) + " " + RP + " 0 0 0 " + P1[0] + " " + (P1[1] - RP) + "Z";
      B.svg("path", { d: reg, "class": "f-v s-v", "fill-opacity": 0.08, "stroke-width": 1.2 }, g);
      text(g, P1[0] - RP, P1[1] + RP + 22, "−x", "t-m", 12, "middle");
      text(g, P1[0] + RP, P1[1] + RP + 22, "+x, the view's side", "t-m", 12, "end");
      // panel 2: the hemisphere seen from the side, and the lune never drawn
      B.svg("path", { d: "M" + (P2[0] - RP) + " " + P2[1] + "A" + RP + " " + RP + " 0 0 1 " + (P2[0] + RP) + " " + P2[1] + "Z", "class": "ax", "stroke-width": 1, fill: "none" }, g);
      if (useLTC) {
        var sP = Math.sqrt(1 - cosP * cosP);
        B.svg("path", { d: "M" + P2[0] + " " + P2[1] + "L" + (P2[0] + RP) + " " + P2[1] + "A" + RP + " " + RP + " 0 0 0 " +
          (P2[0] + RP * cosP).toFixed(2) + " " + (P2[1] - RP * sP).toFixed(2) + "Z", "class": "f-m", "fill-opacity": 0.28 }, g);
        text(g, P2[0] + RP, P2[1] + 18, "the lune, never drawn", "t-m", 12, "end");
      }
      // panel 3: the hemisphere after M, the view, and EON's f mu_i in the plane of the view
      B.svg("path", { d: "M" + (P3[0] - RP) + " " + P3[1] + "A" + RP + " " + RP + " 0 0 1 " + (P3[0] + RP) + " " + P3[1] + "Z", "class": "ax", "stroke-width": 1, fill: "none" }, g);
      if (useLTC) {
        // directions with y = 0 that CLTC never reaches: within atan(|d| / a) of the horizon, away from the view
        var lim = Math.atan2(Math.abs(M.d), M.a);
        B.svg("path", { d: "M" + P3[0] + " " + P3[1] + "L" + (P3[0] - RP) + " " + P3[1] + "A" + RP + " " + RP + " 0 0 1 " +
          (P3[0] - RP * Math.cos(lim)).toFixed(2) + " " + (P3[1] - RP * Math.sin(lim)).toFixed(2) + "Z", "class": "f-m", "fill-opacity": 0.28 }, g);
        text(g, P3[0] - RP, P3[1] + 18, mode === "mix" ? "reached by the uniform share only" : "never drawn", "t-m", 12, "start");
      }
      var lobe = [], lmax = 0;
      for (var k = -90; k <= 90; k++) {
        var a = k * PI / 180, w = [Math.sin(a), 0, Math.cos(a)];
        var v = fmu(w, wo, muo, efo, r);
        lobe.push([a, v]);
        lmax = Math.max(lmax, v);
      }
      var lobePath = B.path(lobe.map(function (p) { var q = 0.95 * RP * p[1] / lmax; return [P3[0] + q * Math.sin(p[0]), P3[1] - q * Math.cos(p[0])]; }));
      B.svg("path", { d: "M" + P3[0] + " " + P3[1] + "L" + (P3[0] + (RP + 16) * so).toFixed(1) + " " + (P3[1] - (RP + 16) * muo).toFixed(1), "class": "s-g", "stroke-width": 1.8, "marker-end": "url(#m56g)" }, g);
      omega(g, P3[0] + (RP + 16) * so - 2, P3[1] - (RP + 16) * muo - 10, "o", "t-g", "end");
      var lt = text(g, P3[0] + RP, P3[1] - RP - 8, "EON's ", "t-p", 13, "end");
      var lm = B.svg("tspan", { "class": "m" }, lt);
      lm.textContent = "f μ";
      var ls = B.svg("tspan", { "font-size": 10, dy: 3 }, lt);
      ls.textContent = "i";

      // the samples
      var rnd = B.rng(seed), dots = [];
      for (var n = 0; n < N; n++) {
        var u0 = rnd(), u1 = rnd(), u2 = rnd(), wi, xd = null, wh = null;
        if (mode === "mix" && r > 0 && u0 < pu) {
          var z = u1, sz = Math.sqrt(1 - z * z), fi = 2 * PI * u2;
          wi = [sz * Math.cos(fi), sz * Math.sin(fi), z];
        } else {
          var rr = Math.sqrt(u1), fi2 = 2 * PI * u2, x = rr * Math.cos(fi2), y = rr * Math.sin(fi2);
          // squeeze each chord of the disk onto the half-disk (x < 0) joined to the half-ellipse (x > 0)
          if (useLTC) x = -(half * x + (1 - half) * Math.sqrt(Math.max(0, 1 - y * y)));
          xd = [x, y];
          wh = [x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))];
          if (useLTC) {
            var mx = M.a * wh[0] + M.b * wh[2], my = M.c * wh[1], mz = M.d * wh[0] + wh[2];
            var ml = Math.sqrt(mx * mx + my * my + mz * mz);
            wi = [mx / ml, my / ml, mz / ml];
          } else wi = wh.slice();
        }
        var pl = useLTC ? pdfCLTC(wi, M) : wi[2] / PI;
        var p = mode === "mix" && r > 0 ? pu / (2 * PI) + (1 - pu) * pl : pl;
        var wgt = p > 0 ? fmu(wi, wo, muo, efo, r) / p : 0;
        dots.push({ xd: xd, wh: wh, wi: wi, w: wgt, hollow: xd === null });
      }
      var rad = function (w) { return 1.1 + 1.4 * Math.sqrt(Math.min(w, 30)); };
      dots.forEach(function (o) {
        var rd = rad(o.w).toFixed(2);
        if (o.xd) B.svg("circle", { cx: (P1[0] + RP * o.xd[0]).toFixed(1), cy: (P1[1] - RP * o.xd[1]).toFixed(1), r: rd, "class": "f-v", "fill-opacity": 0.55 }, g);
        if (o.wh) B.svg("circle", { cx: (P2[0] + RP * o.wh[0]).toFixed(1), cy: (P2[1] - RP * o.wh[2]).toFixed(1), r: rd, "class": "f-v", "fill-opacity": 0.55 }, g);
        var c3 = { cx: (P3[0] + RP * o.wi[0]).toFixed(1), cy: (P3[1] - RP * o.wi[2]).toFixed(1), r: rd };
        if (o.hollow) { c3["class"] = "s-v nf"; c3["stroke-width"] = 1.2; }
        else { c3["class"] = "f-v"; c3["fill-opacity"] = 0.55; }
        B.svg("circle", c3, g);
      });
      B.svg("path", { d: lobePath, "class": "s-p nf", "stroke-width": 2 }, g);
      text(g, P2[0], 292, "a dot's size is the weight f μ / p its sample carries", "t-m", 13, "middle");

      var st = stats(muo, r);
      var head = "<i>μ</i><sub>o</sub> = " + muo.toFixed(3) + ", <i>r</i> = " + r.toFixed(2) + ". ";
      var cosTxt = "cosine sampling: variance of the weight <b>" + st.cosVar.toFixed(3) + "</b>, largest weight <b>" + st.cosMax.toFixed(2) + "</b>";
      if (mode === "cos" || r <= 0) read.innerHTML = head + "With " + cosTxt + ".";
      else if (mode === "cltc") read.innerHTML = head + "Clipped LTC alone: its density falls to zero inside the hemisphere, so its weights are <b>unbounded</b> there, and it never draws directions that carry <b>" +
        (100 * st.miss).toFixed(2) + "%</b> of the reflected light, so its estimate is low by that much. For comparison, " + cosTxt + ".";
      else read.innerHTML = head + "Clipped LTC with a uniform share of " + (100 * st.pu).toFixed(1) + "%: variance of the weight <b>" + st.mixVar.toFixed(3) +
        "</b>, largest weight <b>" + st.mixMax.toFixed(2) + "</b>, and every direction can be drawn. For comparison, " + cosTxt + ".";
    }
    B.range(tIn, null, function () { return ""; }, draw);
    B.range(rIn, null, function () { return ""; }, draw);
    Array.prototype.forEach.call(modeBs, function (b) {
      b.addEventListener("click", function () { mode = b.getAttribute("data-mode"); pressGroup(modeBs, b); draw(); });
    });
    newB.addEventListener("click", function () { seed = (seed * 1103515245 + 12345) >>> 0; draw(); });
  })();
})();
