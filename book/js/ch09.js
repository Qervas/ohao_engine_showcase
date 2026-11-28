/* Chapter 9: area lights.
   Figure 9.1  a glossy floor under a point, a sphere and a rectangle, rendered progressively by Monte Carlo.
   Figure 9.3  a rectangle sinking through the horizon: the clipped edge sum, the unclipped sum, the equivalent cap.
   Figure 9.4  a linearly transformed cosine on a circle, with its two horizons.
   Figure 9.5  the edge sum in emulated single precision, three ways of computing theta / sin theta.
   Figure 9.7  a sphere light's highlight: the reference, the representative point, Karis's normalisation.
   Everything is computed in the reader's browser from the equations of the chapter. */
(function () {
  "use strict";
  var B = window.Book;
  if (!B) return;
  var PI = Math.PI, DEG = PI / 180;

  // ---- vectors ------------------------------------------------------------------------------------------------
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function mul(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function len(a) { return Math.sqrt(dot(a, a)); }
  function nrm(a) { var l = len(a); return [a[0] / l, a[1] / l, a[2] / l]; }
  function clamp(x, lo, hi) { return x < lo ? lo : x > hi ? hi : x; }
  function txt(parent, x, y, s, attrs) {
    var a = { x: x.toFixed ? x.toFixed(1) : x, y: y.toFixed ? y.toFixed(1) : y };
    if (attrs) Object.keys(attrs).forEach(function (k) { a[k] = attrs[k]; });
    var t = B.svg("text", a, parent);
    t.textContent = s;
    return t;
  }
  // A label of the form "A_a / B_b" with italic letters and lowered subscripts.
  function ratioLabel(parent, x, y, num, nsub, den, dsub) {
    var t = B.svg("text", { x: x, y: y, "class": "t-m", "font-size": "13" }, parent);
    [[num, "0", "m", null], [nsub, "4", "", "10"], [" / ", "-4", "", null], [den, "0", "m", null], [dsub, "4", "", "10"]]
      .forEach(function (q) {
        var a = { dy: q[1] };
        if (q[2]) a["class"] = q[2];
        if (q[3]) a["font-size"] = q[3];
        B.svg("tspan", a, t).textContent = q[0];
      });
    return t;
  }

  // ---- the edge sum (9.2): half the sum of Theta_i gamma_i, the integral of omega over the spherical polygon ----
  // Corners are vectors from the shading point, of any length.
  function edgeTerms(P) {
    var Q = P.map(nrm), out = [];
    for (var i = 0; i < Q.length; i++) {
      var a = Q[i], b = Q[(i + 1) % Q.length], c = cross(a, b), s = len(c);
      var th = Math.atan2(s, dot(a, b));
      out.push(s > 1e-12 ? mul(c, 0.5 * th / s) : [0, 0, 0]);
    }
    return out;
  }
  function edgeVec(P) {
    return edgeTerms(P).reduce(function (s, t) { return add(s, t); }, [0, 0, 0]);
  }
  // Clips a polygon of corner vectors by the plane n . v = 0, keeping the side n . v >= 0.
  function clipPlane(P, n) {
    var out = [];
    for (var i = 0; i < P.length; i++) {
      var a = P[i], b = P[(i + 1) % P.length], da = dot(a, n), db = dot(b, n);
      if (da >= 0) out.push(a);
      if ((da >= 0) !== (db >= 0)) out.push(add(a, mul(sub(b, a), da / (da - db))));
    }
    return out.length >= 3 ? out : [];
  }
  // (9.4): the horizon-clipped irradiance, over L_e, of a cap of angular radius sig whose axis is at angle beta
  // from the normal.
  function capE(sig, beta) {
    if (beta <= PI / 2 - sig) return PI * Math.sin(sig) * Math.sin(sig) * Math.cos(beta);
    if (beta >= PI / 2 + sig) return 0;
    var x = 1 / Math.tan(sig), y = -x / Math.tan(beta), s2 = Math.sin(sig) * Math.sin(sig);
    var r = Math.sqrt(Math.max(0, 1 - y * y));
    return s2 * (Math.cos(beta) * Math.acos(clamp(y, -1, 1)) - x * Math.sin(beta) * r) +
      Math.atan(Math.sin(beta) * r / x);
  }

  // ---- GGX with F = 1, isotropic, in a frame whose normal is z (chapter 3) -------------------------------------
  function ggxD(hz, a2) {
    var t = hz * hz * (a2 - 1) + 1;
    return a2 / (PI * t * t);
  }
  function lambda(mu, a2) {
    if (mu <= 0) return 1e9;
    var t2 = (1 - mu * mu) / (mu * mu);
    return 0.5 * (Math.sqrt(1 + a2 * t2) - 1);
  }
  // f cos(theta_i) for unit l, v with z the normal.
  function ggxFcos(l, v, a2) {
    if (l[2] <= 0 || v[2] <= 0) return 0;
    var h = nrm(add(l, v));
    return ggxD(h[2], a2) / (1 + lambda(v[2], a2) + lambda(l[2], a2)) / (4 * v[2]);
  }
  // Density of the direction l drawn by sampling the visible normals (Heitz 2018): G1(v) D(h) / (4 v.z).
  function vndfPdf(l, v, a2) {
    if (l[2] <= 0) return 0;
    var h = nrm(add(l, v));
    return ggxD(h[2], a2) / (1 + lambda(v[2], a2)) / (4 * v[2]);
  }
  function vndfSample(v, al, u1, u2) {
    var vh = nrm([al * v[0], al * v[1], v[2]]);
    var l2 = vh[0] * vh[0] + vh[1] * vh[1];
    var t1v = l2 > 0 ? [-vh[1] / Math.sqrt(l2), vh[0] / Math.sqrt(l2), 0] : [1, 0, 0];
    var t2v = cross(vh, t1v);
    var r = Math.sqrt(u1), ph = 2 * PI * u2, t1 = r * Math.cos(ph), t2 = r * Math.sin(ph);
    var s = 0.5 * (1 + vh[2]);
    t2 = (1 - s) * Math.sqrt(Math.max(0, 1 - t1 * t1)) + s * t2;
    var nz = Math.sqrt(Math.max(0, 1 - t1 * t1 - t2 * t2));
    var nh = add(add(mul(t1v, t1), mul(t2v, t2)), mul(vh, nz));
    var h = nrm([al * nh[0], al * nh[1], Math.max(1e-7, nh[2])]);
    var vd = dot(v, h);
    return sub(mul(h, 2 * vd), v);
  }
  // A frame around the unit vector w: two unit vectors perpendicular to it and each other.
  function frame(w) {
    var a = Math.abs(w[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0];
    var e1 = nrm(cross(a, w));
    return [e1, cross(w, e1)];
  }

  // ===== Figure 9.1: the floor, rendered progressively ============================================================
  (function hook() {
    var cv = document.getElementById("hook-cv");
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext("2d");
    var W = cv.width, H = cv.height, N = W * H;
    var acc = new Float64Array(N), img = ctx.createImageData(W, H);
    var ia = document.getElementById("hook-a"), ro = document.getElementById("hook-readout");
    var buttons = Array.prototype.slice.call(document.querySelectorAll("#hook-fig button[data-shape]"));
    var shape = "rect", alpha = 0.1, passes = 0, row = 0, running = false, visible = true;
    buttons.forEach(function (b) { if (b.getAttribute("aria-pressed") === "true") shape = b.getAttribute("data-shape"); });
    var MAXP = 384;
    // The scene, in a frame whose y is up: the floor is y = 0, the lights are centred at LC and face +z, the camera.
    var LC = [0, 0.9, -2.0], CAM = [0, 0.42, 1.6];
    var I = 1, RS = 0.14, HW = 0.5, HH = 0.16, RHO = 0.3, EXPO = 1.6;
    var LE_S = I / (PI * RS * RS), LE_R = I / (4 * HW * HH);
    var pitch = -6.5 * DEG, tanH = Math.tan(23 * DEG), asp = W / H;
    var F = [0, Math.sin(pitch), -Math.cos(pitch)], U = [0, Math.cos(pitch), Math.sin(pitch)];
    var TINT = [1.0, 0.86, 0.62], PLATE = [28, 34, 48];
    var seed = 0x9e3779b9 >>> 0;
    function rnd() {
      seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0;
      return seed / 4294967296;
    }
    // world (x, y, z) to the shading frame (x, z, y) whose third axis is the floor's normal
    function loc(w) { return [w[0], w[2], w[1]]; }
    function rectHit(p, d) {           // distance along d from p to the rectangle, or -1
      if (d[2] >= 0) return -1;
      var t = (LC[2] - p[2]) / d[2];
      if (t <= 0) return -1;
      var qx = p[0] + t * d[0] - LC[0], qy = p[1] + t * d[1] - LC[1];
      return (Math.abs(qx) <= HW && Math.abs(qy) <= HH) ? t : -1;
    }
    function sphereHit(p, d) {
      var oc = sub(p, LC), b = dot(oc, d), c = dot(oc, oc) - RS * RS, disc = b * b - c;
      if (disc <= 0) return -1;
      var t = -b - Math.sqrt(disc);
      return t > 0 ? t : -1;
    }
    // (9.3) for the rectangle from a floor point, over L_e, written out without allocations (it runs per sample)
    var CX4 = [-HW, HW, HW, -HW], CY4 = [-HH, -HH, HH, HH], QX = [0, 0, 0, 0], QY = [0, 0, 0, 0], QZ = [0, 0, 0, 0];
    function rectIrr(p) {
      var i, s = 0;
      for (i = 0; i < 4; i++) {
        var x = LC[0] + CX4[i] - p[0], y = LC[1] + CY4[i] - p[1], z = LC[2] - p[2], l = Math.sqrt(x * x + y * y + z * z);
        QX[i] = x / l; QY[i] = y / l; QZ[i] = z / l;
      }
      for (i = 0; i < 4; i++) {
        var j = (i + 1) & 3;
        var cx = QY[i] * QZ[j] - QZ[i] * QY[j], cy = QZ[i] * QX[j] - QX[i] * QZ[j], cz = QX[i] * QY[j] - QY[i] * QX[j];
        var sn = Math.sqrt(cx * cx + cy * cy + cz * cz), cs = QX[i] * QX[j] + QY[i] * QY[j] + QZ[i] * QZ[j];
        if (sn > 1e-12) s += Math.atan2(sn, cs) * cy / sn;
      }
      return Math.abs(0.5 * s);
    }
    function radiance(px, py) {
      var sx = (2 * (px + rnd()) / W - 1) * tanH * asp, sy = (1 - 2 * (py + rnd()) / H) * tanH;
      var d = nrm([F[0] + sx, F[1] + sy * U[1], F[2] + sy * U[2]]);
      var tf = d[1] < 0 ? -CAM[1] / d[1] : Infinity;
      if (shape === "sphere") { var ts = sphereHit(CAM, d); if (ts > 0 && ts < tf) return LE_S; }
      if (shape === "rect") { var tr = rectHit(CAM, d); if (tr > 0 && tr < tf) return LE_R; }
      if (tf === Infinity || tf > 60) return 0;
      var p = [CAM[0] + tf * d[0], 0, CAM[2] + tf * d[2]];
      var v = loc(mul(d, -1)), a2 = alpha * alpha;
      var toC = sub(LC, p), dc = len(toC), lc = mul(toC, 1 / dc);
      var Ld = 0, Ls = 0;
      if (shape === "point") {
        var cosp = lc[1] / (dc * dc);
        Ld = RHO / PI * I * cosp;
        Ls = ggxFcos(loc(lc), v, a2) * I / (dc * dc);
        return Ld + Ls;
      }
      var l1, pl1, pb1, f1, l2, pb2, pl2, f2;
      if (shape === "sphere") {
        // diffuse: the whole sphere is above the floor's horizon, so (1.8) holds exactly
        Ld = RHO / PI * I * lc[1] / (dc * dc);
        var cs = Math.sqrt(1 - RS * RS / (dc * dc)), pdfC = 1 / (2 * PI * (1 - cs)), fr = frame(lc);
        var ct = 1 - rnd() * (1 - cs), st = Math.sqrt(Math.max(0, 1 - ct * ct)), ph = 2 * PI * rnd();
        l1 = add(add(mul(fr[0], st * Math.cos(ph)), mul(fr[1], st * Math.sin(ph))), mul(lc, ct));
        f1 = ggxFcos(loc(l1), v, a2);
        if (f1 > 0) Ls += f1 * LE_S / (pdfC + vndfPdf(loc(l1), v, a2));
        l2 = vndfSample(v, alpha, rnd(), rnd());          // local frame
        if (l2[2] > 0) {
          var w2 = [l2[0], l2[2], l2[1]];
          if (dot(w2, lc) >= cs) {
            f2 = ggxFcos(l2, v, a2);
            pb2 = vndfPdf(l2, v, a2);
            if (f2 > 0) Ls += f2 * LE_S / (pb2 + pdfC);
          }
        }
        return Ld + Ls;
      }
      // rectangle, one-sided, facing +z: nothing behind it
      if (p[2] <= LC[2]) return 0;
      Ld = RHO / PI * LE_R * rectIrr(p);
      var A = 4 * HW * HH;
      var y = [LC[0] + (2 * rnd() - 1) * HW, LC[1] + (2 * rnd() - 1) * HH, LC[2]];
      var ly = sub(y, p), dy = len(ly);
      l1 = mul(ly, 1 / dy);
      var cl = -l1[2];
      if (cl > 0) {
        pl1 = dy * dy / (A * cl);
        f1 = ggxFcos(loc(l1), v, a2);
        if (f1 > 0) Ls += f1 * LE_R / (pl1 + vndfPdf(loc(l1), v, a2));
      }
      l2 = vndfSample(v, alpha, rnd(), rnd());
      if (l2[2] > 0) {
        var w = [l2[0], l2[2], l2[1]], th = rectHit(p, w);
        if (th > 0) {
          pl2 = th * th / (A * -w[2]);
          f2 = ggxFcos(l2, v, a2);
          pb2 = vndfPdf(l2, v, a2);
          if (f2 > 0) Ls += f2 * LE_R / (pb2 + pl2);
        }
      }
      return Ld + Ls;
    }
    function blit() {
      var data = img.data, inv = EXPO / Math.max(1, passes);
      for (var i = 0; i < N; i++) {
        var L = acc[i] * inv;
        for (var c = 0; c < 3; c++) {
          var y = L * TINT[c], t = Math.pow(y / (1 + y), 1 / 2.2);
          data[4 * i + c] = PLATE[c] + (255 - PLATE[c]) * t;
        }
        data[4 * i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      if (shape === "point") {   // a point light has no size to see: mark where it is
        var q = sub(LC, CAM), z = dot(q, F), sx = q[0] / z, sy = dot(q, U) / z;
        var X = (sx / (tanH * asp) + 1) * W / 2, Y = (1 - sy / tanH) * H / 2;
        ctx.strokeStyle = "rgba(230,234,242,0.55)";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(X, Y, 5, 0, 2 * PI); ctx.stroke();
      }
      ro.textContent = passes + " sample" + (passes === 1 ? "" : "s") + " per pixel" +
        (passes >= MAXP ? ", done." : ".") + " Roughness α = " + alpha.toFixed(3) + ".";
    }
    function step() {
      if (!visible || passes >= MAXP) { running = false; return; }
      var t0 = performance.now();
      while (performance.now() - t0 < 9) {
        var o = row * W;
        for (var x = 0; x < W; x++) acc[o + x] += radiance(x, row);
        row++;
        if (row === H) { row = 0; passes++; blit(); if (passes >= MAXP) break; }
      }
      requestAnimationFrame(step);
    }
    function restart() {
      acc.fill(0); passes = 0; row = 0;
      if (!running) { running = true; requestAnimationFrame(step); }
    }
    function setA(s) { alpha = 0.002 * Math.pow(0.5 / 0.002, s / 100); }
    B.range(ia, document.getElementById("hook-a-o"), function (s) { setA(s); return alpha.toFixed(3); }, function () {
      restart();
    });
    buttons.forEach(function (b) {
      b.addEventListener("click", function () {
        shape = b.getAttribute("data-shape");
        buttons.forEach(function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
        restart();
      });
    });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) {
        visible = es[0].isIntersecting;
        if (visible && !running && passes < MAXP) { running = true; requestAnimationFrame(step); }
      }).observe(cv);
    }
    restart();
  })();

  // ===== Figure 9.3: a rectangle sinking through the horizon ===================================================
  (function horizon() {
    var dyn = document.getElementById("hz-dyn");
    if (!dyn) return;
    var iel = document.getElementById("hz-el"), isz = document.getElementById("hz-s"),
      iar = document.getElementById("hz-r"), bclip = document.getElementById("hz-clip");
    var ro = document.getElementById("hz-readout");
    var CX = 190, CY = 238, R = 150, E = 22 * DEG, SE = Math.sin(E), CE = Math.cos(E), AZ = 22 * DEG;
    var Z = [0, 0, 1], clip = true;
    function proj(w) { return [CX + R * w[0], CY - R * (w[1] * SE + w[2] * CE)]; }
    // cosine-weighted directions, drawn once: a few to show, many to count
    var rng = B.rng(9031), SHOW = 900, COUNT = 80000, dirs = new Float32Array(3 * COUNT);
    for (var k = 0; k < COUNT; k++) {
      var u = rng(), ph = 2 * PI * rng(), r = Math.sqrt(u);
      dirs[3 * k] = r * Math.cos(ph); dirs[3 * k + 1] = r * Math.sin(ph); dirs[3 * k + 2] = Math.sqrt(1 - u);
    }
    function light(el, size, ar) {
      var c = [Math.sin(AZ) * Math.cos(el), -Math.cos(AZ) * Math.cos(el), Math.sin(el)];
      var u = nrm(cross(Z, c)), v = cross(c, u);
      var hw = Math.tan(size), hh = hw / ar;
      var P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (s) {
        return add(c, add(mul(u, s[0] * hw), mul(v, s[1] * hh)));
      });
      if (dot(edgeVec(P), c) < 0) P.reverse();     // order the corners so that every fan's normal points inward
      return { c: c, u: u, v: v, hw: hw, hh: hh, P: P };
    }
    function values(L) {
      var Fv = edgeVec(L.P), fl = len(Fv), Pc = clipPlane(L.P, Z);
      var exact = Pc.length ? edgeVec(Pc)[2] : 0;
      var sig = Math.asin(Math.min(1, Math.sqrt(fl / PI))), beta = Math.acos(clamp(Fv[2] / fl, -1, 1));
      return { exact: exact, unclipped: Fv[2], cap: capE(sig, beta), sig: sig, beta: beta, F: Fv, Pc: Pc };
    }
    function arcPts(a, b, n) {
      var out = [];
      for (var i = 0; i <= n; i++) out.push(proj(nrm(add(mul(a, 1 - i / n), mul(b, i / n)))));
      return out;
    }
    function polyPath(P) {
      var pts = [];
      for (var i = 0; i < P.length; i++) {
        var seg = arcPts(nrm(P[i]), nrm(P[(i + 1) % P.length]), 28);
        pts = pts.concat(i ? seg.slice(1) : seg);
      }
      return B.path(pts) + "Z";
    }
    // the static drawing: the sphere of directions, its horizon, the normal
    var stat = B.svg("g", {}, dyn), live = B.svg("g", {}, dyn);
    B.svg("path", { d: "M" + (CX - R) + " " + CY + "A" + R + " " + R + " 0 0 1 " + (CX + R) + " " + CY,
      "class": "surf", "stroke-width": "1.4", opacity: ".7" }, stat);
    B.svg("path", { d: "M" + (CX - R) + " " + CY + "A" + R + " " + R + " 0 0 0 " + (CX + R) + " " + CY,
      "class": "grid", "stroke-width": "1.2", "stroke-dasharray": "3 5" }, stat);
    B.svg("path", { d: "M" + (CX - R) + " " + CY + "A" + R + " " + (R * SE).toFixed(1) + " 0 0 1 " + (CX + R) + " " + CY,
      "class": "surf", "stroke-width": "1", "stroke-dasharray": "4 5", opacity: ".55" }, stat);
    B.svg("path", { d: "M" + (CX - R) + " " + CY + "A" + R + " " + (R * SE).toFixed(1) + " 0 0 0 " + (CX + R) + " " + CY,
      "class": "surf", "stroke-width": "1.5", opacity: ".8" }, stat);
    txt(stat, CX - R + 2, CY + R * SE + 22, "horizon", { "class": "t-m", "font-size": "14" });
    // plot frame
    var PX0 = 430, PX1 = 742, PY0 = 26, PY1 = 214, ELMIN = -45, ELMAX = 85;
    function ex(el) { return PX0 + (el - ELMIN) / (ELMAX - ELMIN) * (PX1 - PX0); }
    var plot = B.svg("g", {}, dyn);
    function draw() {
      var el = parseFloat(iel.value) * DEG, size = parseFloat(isz.value) * DEG, ar = parseFloat(iar.value);
      var L = light(el, size, ar), val = values(L);
      B.clear(live); B.clear(plot);
      // dots: cosine-weighted directions that hit the light (all of them are above the horizon)
      var hits = 0, i, q, du, dv;
      var dotsPath = "";
      for (i = 0; i < COUNT; i++) {
        var w = [dirs[3 * i], dirs[3 * i + 1], dirs[3 * i + 2]], wc = dot(w, L.c);
        if (wc <= 0) continue;
        q = sub(mul(w, 1 / wc), L.c); du = dot(q, L.u); dv = dot(q, L.v);
        if (Math.abs(du) <= L.hw && Math.abs(dv) <= L.hh) {
          hits++;
          if (i < SHOW) { var s = proj(w); dotsPath += "M" + s[0].toFixed(1) + " " + s[1].toFixed(1) + "h0.01"; }
        }
      }
      var mc = PI * hits / COUNT, mcs = PI * Math.sqrt((hits / COUNT) * (1 - hits / COUNT) / COUNT);
      // the light's whole polygon: below the horizon in red
      var below = clipPlane(L.P, [0, 0, -1]);
      if (below.length) B.svg("path", { d: polyPath(below), "class": "f-r s-r", "fill-opacity": clip ? ".1" : ".35",
        "stroke-width": "1.3", "stroke-dasharray": "5 4" }, live);
      var kept = clip ? val.Pc : L.P;
      if (kept.length) B.svg("path", { d: polyPath(kept), "class": "f-y s-y", "fill-opacity": ".3", "stroke-width": "2" }, live);
      if (!clip && below.length && val.Pc.length) B.svg("path", { d: polyPath(val.Pc), "class": "s-y nf", "stroke-width": "2" }, live);
      // the equivalent cap
      var d = nrm(val.F), fr = frame(d), cap = [];
      for (i = 0; i <= 96; i++) {
        var t = 2 * PI * i / 96;
        cap.push(proj(add(mul(d, Math.cos(val.sig)), mul(add(mul(fr[0], Math.cos(t)), mul(fr[1], Math.sin(t))), Math.sin(val.sig)))));
      }
      B.svg("path", { d: B.path(cap), "class": "s-w nf", "stroke-width": "1.3", "stroke-dasharray": "2 4", opacity: ".85" }, live);
      B.svg("path", { d: dotsPath, "class": "s-y", "stroke-width": "2.6", "stroke-linecap": "round", opacity: ".9" }, live);
      // the normal and the point
      B.svg("path", { d: "M" + CX + " " + CY + "V" + (CY - R * CE - 26), "class": "s-w", "stroke-width": "1.8" }, live);
      txt(live, CX + 8, CY - R * CE - 18, "n", { "font-size": "18", "font-weight": "bold" });
      B.svg("circle", { cx: CX, cy: CY, r: "3.5", "class": "f-w" }, live);
      // edge numbers, at each edge's midpoint pushed outward from the polygon's middle
      var E2 = kept, terms = E2.length ? edgeTerms(E2) : [], mid = proj(nrm(E2.reduce(function (s, p) { return add(s, nrm(p)); }, [0, 0, 0])));
      for (i = 0; i < E2.length; i++) {
        var m = proj(nrm(add(nrm(E2[i]), nrm(E2[(i + 1) % E2.length]))));
        var ox = m[0] - mid[0], oy = m[1] - mid[1], ol = Math.max(1, Math.sqrt(ox * ox + oy * oy));
        txt(live, m[0] + 14 * ox / ol, m[1] + 14 * oy / ol + 5, String(i + 1),
          { "class": "t-o", "font-size": "14", "text-anchor": "middle" });
      }
      // ---- the plot: irradiance against elevation
      var curves = { exact: [], unclipped: [], cap: [] }, lo = 0, hi = 0.2;
      for (var e = ELMIN; e <= ELMAX; e += 1) {
        var vv = values(light(e * DEG, size, ar));
        curves.exact.push([e, vv.exact]); curves.unclipped.push([e, vv.unclipped]); curves.cap.push([e, vv.cap]);
        lo = Math.min(lo, vv.unclipped); hi = Math.max(hi, vv.exact, vv.cap, vv.unclipped);
      }
      hi *= 1.08; lo = lo < 0 ? lo * 1.08 : 0;
      function ey(v) { return PY1 - (v - lo) / (hi - lo) * (PY1 - PY0); }
      B.svg("path", { d: "M" + PX0 + " " + ey(0).toFixed(1) + "H" + PX1, "class": "ax", "stroke-width": "1" }, plot);
      B.svg("path", { d: "M" + ex(0).toFixed(1) + " " + PY0 + "V" + PY1, "class": "grid", "stroke-width": "1.2" }, plot);
      B.svg("path", { d: "M" + PX0 + " " + PY0 + "V" + PY1, "class": "ax", "stroke-width": "1" }, plot);
      txt(plot, ex(0), PY1 + 16, "0°", { "class": "t-m", "font-size": "13", "text-anchor": "middle" });
      txt(plot, ex(-40), PY1 + 16, "−40°", { "class": "t-m", "font-size": "13", "text-anchor": "middle" });
      txt(plot, ex(40), PY1 + 16, "40°", { "class": "t-m", "font-size": "13", "text-anchor": "middle" });
      txt(plot, ex(80), PY1 + 16, "80°", { "class": "t-m", "font-size": "13", "text-anchor": "middle" });
      txt(plot, (PX0 + PX1) / 2, PY1 + 33, "elevation of the light's centre", { "class": "t-m", "font-size": "13", "text-anchor": "middle" });
      txt(plot, PX0 - 6, ey(0) + 4, "0", { "class": "t-m", "font-size": "13", "text-anchor": "end" });
      ratioLabel(plot, PX0 + 6, PY0 + 2, "E", "", "L", "e");
      function line(pts, cls, extra) {
        var a = { d: B.path(pts.map(function (p) { return [ex(p[0]), ey(p[1])]; })), "class": cls + " nf", "stroke-width": "2" };
        if (extra) Object.keys(extra).forEach(function (k) { a[k] = extra[k]; });
        B.svg("path", a, plot);
      }
      line(curves.unclipped, "s-r", { "stroke-dasharray": "6 4" });
      line(curves.cap, "s-w", { "stroke-dasharray": "2 4", "stroke-width": "2.2" });
      line(curves.exact, "s-y");
      var xe = ex(el / DEG);
      B.svg("path", { d: "M" + xe.toFixed(1) + " " + PY0 + "V" + PY1, "class": "ax", "stroke-width": "1", "stroke-dasharray": "2 3" }, plot);
      B.svg("circle", { cx: xe.toFixed(1), cy: ey(val.unclipped).toFixed(1), r: "3.5", "class": "f-r" }, plot);
      B.svg("circle", { cx: xe.toFixed(1), cy: ey(val.cap).toFixed(1), r: "3.5", "class": "f-w" }, plot);
      B.svg("circle", { cx: xe.toFixed(1), cy: ey(val.exact).toFixed(1), r: "4", "class": "f-y" }, plot);
      B.svg("circle", { cx: xe.toFixed(1), cy: ey(mc).toFixed(1), r: "7", "class": "s-w nf", "stroke-width": "1.2" }, plot);
      var lx = PX0 + 10;
      txt(plot, lx, PY0 + 30, "clipped, exact", { "class": "t-y", "font-size": "13" });
      txt(plot, lx, PY0 + 46, "the cap, dotted", { "font-size": "13" });
      txt(plot, lx, PY0 + 62, "not clipped, dashed", { "class": "t-r", "font-size": "13" });
      txt(plot, lx, PY0 + 78, "ring: Monte Carlo", { "class": "t-m", "font-size": "13" });
      // ---- each edge's share of the sum
      var BY = 286, BH = 18, BX = 590, BS = 60;
      txt(plot, PX0, BY - 14, (clip ? "each edge's share of the clipped sum, " : "each edge's share of the unclipped sum, ") +
        "Θᵢ(n·γᵢ)/2", { "class": "t-m", "font-size": "13" });
      B.svg("path", { d: "M" + BX + " " + (BY - 4) + "V" + (BY + 6 * BH + 2), "class": "ax", "stroke-width": "1" }, plot);
      var sum = 0;
      terms.forEach(function (t, j) {
        var vz = t[2], y0 = BY + j * BH;
        sum += vz;
        var w = clamp(vz, -1.75, 1.75) * BS;
        B.svg("rect", { x: (w < 0 ? BX + w : BX).toFixed(1), y: y0.toFixed(1), width: Math.abs(w).toFixed(1), height: BH - 6,
          "class": "f-o", "fill-opacity": ".8" }, plot);
        txt(plot, PX0, y0 + 11, "edge " + (j + 1), { "class": "t-o", "font-size": "13" });
        txt(plot, PX1, y0 + 11, (vz >= 0 ? "+" : "−") + Math.abs(vz).toFixed(3),
          { "class": "t-m", "font-size": "12", "text-anchor": "end" });
      });
      var ys = BY + Math.max(terms.length, 3) * BH + 2, ws = clamp(sum, -1.75, 1.75) * BS;
      if (terms.length) {
        B.svg("rect", { x: (ws < 0 ? BX + ws : BX).toFixed(1), y: ys.toFixed(1), width: Math.abs(ws).toFixed(1), height: BH - 5,
          "class": clip ? "f-y" : "f-r", "fill-opacity": ".85" }, plot);
        txt(plot, PX0, ys + 11, "the sum", { "font-size": "13" });
        txt(plot, PX1, ys + 11, (sum >= 0 ? "" : "−") + Math.abs(sum).toFixed(3), { "font-size": "12", "text-anchor": "end" });
      } else {
        txt(plot, PX0, BY + 11, "the light is wholly below the horizon", { "class": "t-m", "font-size": "13" });
      }
      ro.innerHTML = "Clipped edge sum, exact: <b>" + val.exact.toFixed(4) + "</b>. Without the clip: <b>" +
        val.unclipped.toFixed(4) + "</b>. The cap with the same vector (radius " + (val.sig / DEG).toFixed(1) +
        "°, axis " + (90 - val.beta / DEG).toFixed(1) + "° above the horizon): <b>" + val.cap.toFixed(4) +
        "</b>. Monte Carlo, " + COUNT.toLocaleString("en") + " cosine-weighted directions: <b>" + mc.toFixed(4) +
        "</b> ± " + mcs.toFixed(4) + ". All in units of the light's radiance.";
    }
    B.range(iel, document.getElementById("hz-el-o"), function (v) { return v.toFixed(0) + "°"; }, draw);
    B.range(isz, document.getElementById("hz-s-o"), function (v) { return v.toFixed(0) + "°"; }, draw);
    B.range(iar, document.getElementById("hz-r-o"), function (v) { return v.toFixed(1) + " : 1"; }, draw);
    bclip.addEventListener("click", function () {
      clip = !clip;
      bclip.setAttribute("aria-pressed", clip ? "true" : "false");
      draw();
    });
  })();

  // ===== Figure 9.4: a linearly transformed cosine on a circle =================================================
  // The cosine D_o(t) = max(0, cos t) / 2 on the circle of directions (t measured from z toward x) is carried by
  // w = M w_o / |M w_o|, M = [[a, b], [d, 1]] acting on (x, z). Its density is D_o(w_o) |det M^-1| / |M^-1 w|^2,
  // and its integral over an arc is the cosine's over the arc carried back by M^-1, clipped at the cosine's horizon.
  (function ltc() {
    var root = document.getElementById("ltc-fig");
    if (!root) return;
    var dyn = document.getElementById("ltc-dyn");
    var ia = document.getElementById("ltc-a"), ib = document.getElementById("ltc-b"), id = document.getElementById("ltc-d");
    var ic = document.getElementById("ltc-c"), iw = document.getElementById("ltc-w");
    var od = document.getElementById("ltc-d-o"), readout = document.getElementById("ltc-readout");
    var LC = [190, 214], RC = [570, 214], R = 128, RL = 118;
    function pt(c, r, t) { return [c[0] + r * Math.sin(t), c[1] - r * Math.cos(t)]; }
    function arc(c, r, s, e, n) {
      var q = [];
      for (var k = 0; k <= n; k++) q.push(pt(c, r, s + (e - s) * k / n));
      return B.path(q);
    }
    function draw() {
      var a = parseFloat(ia.value), b = parseFloat(ib.value), d = parseFloat(id.value);
      var limited = false;
      if (a - b * d < 0.06) { d = (a - 0.06) / b; limited = true; }
      od.textContent = d.toFixed(2) + (limited ? " (limited)" : "");
      var det = a - b * d;
      var cen = parseFloat(ic.value) * DEG, half = parseFloat(iw.value) * DEG / 2;
      var t1 = cen - half, t2 = cen + half;
      function inv(t) { var x = Math.sin(t), z = Math.cos(t); return [(x - b * z) / det, (-d * x + a * z) / det]; }
      function D(t) {
        var w = inv(t), l2 = w[0] * w[0] + w[1] * w[1];
        if (w[1] <= 0) return 0;
        return w[1] / Math.sqrt(l2) / 2 / det / l2;
      }
      function back(t) { var w = inv(t); return Math.atan2(w[0], w[1]); }
      B.clear(dyn);
      var n = 720, i, t, dmax = 0;
      for (i = 0; i <= n; i++) dmax = Math.max(dmax, D(-PI + 2 * PI * i / n));
      // right: the transformed lobe, the part of it below the surface's horizon, its support boundary
      var lobe = [], belowL = [RC], belowR = [RC];
      for (i = 0; i <= n; i++) { t = -PI + 2 * PI * i / n; lobe.push(pt(RC, RL * D(t) / dmax, t)); }
      for (i = 0; i <= 180; i++) {
        t = PI / 2 + (PI / 2) * i / 180; belowR.push(pt(RC, RL * D(t) / dmax, t));
        t = -PI / 2 - (PI / 2) * i / 180; belowL.push(pt(RC, RL * D(t) / dmax, t));
      }
      var wedge = [RC];
      for (i = 0; i <= 200; i++) { t = t1 + (t2 - t1) * i / 200; wedge.push(pt(RC, RL * D(t) / dmax, t)); }
      B.svg("path", { d: B.path(wedge) + "Z", "class": "f-p", "fill-opacity": "0.45" }, dyn);
      B.svg("path", { d: B.path(belowR) + "Z", "class": "f-r", "fill-opacity": "0.55" }, dyn);
      B.svg("path", { d: B.path(belowL) + "Z", "class": "f-r", "fill-opacity": "0.55" }, dyn);
      B.svg("path", { d: B.path(lobe) + "Z", "class": "s-p f-p", "fill-opacity": "0.1", "stroke-width": "2.2" }, dyn);
      var tb = Math.atan2(a, d), sb1 = pt(RC, R + 26, tb), sb2 = pt(RC, R + 26, tb - PI);
      B.svg("path", { d: "M" + sb1[0].toFixed(1) + " " + sb1[1].toFixed(1) + "L" + sb2[0].toFixed(1) + " " + sb2[1].toFixed(1),
        "class": "s-p", "stroke-width": "1.3", "stroke-dasharray": "6 4" }, dyn);
      txt(dyn, sb1[0] + (sb1[0] > RC[0] ? -4 : 4), sb1[1] - 8, "the lobe's support ends", {
        "class": "t-p", "font-size": "13", "text-anchor": sb1[0] > RC[0] ? "end" : "start" });
      // left: the cosine
      var cpts = [];
      for (i = 0; i <= 360; i++) { t = -PI / 2 + PI * i / 360; cpts.push(pt(LC, RL * Math.cos(t), t)); }
      var u1 = back(t1), u2 = back(t2);
      while (u2 < u1) u2 += 2 * PI;
      // the carried-back arc, clipped to the cosine's upper half [-pi/2, pi/2] (try the arc and its 2 pi shifts)
      var kept = null;
      [-2 * PI, 0, 2 * PI].forEach(function (s) {
        var lo = Math.max(u1 + s, -PI / 2), hi = Math.min(u2 + s, PI / 2);
        if (hi > lo) kept = [lo, hi];
      });
      if (kept) {
        var cw = [LC];
        for (i = 0; i <= 160; i++) { t = kept[0] + (kept[1] - kept[0]) * i / 160; cw.push(pt(LC, RL * Math.cos(t), t)); }
        B.svg("path", { d: B.path(cw) + "Z", "class": "f-o", "fill-opacity": "0.45" }, dyn);
      }
      B.svg("path", { d: B.path(cpts) + "Z", "class": "s-o f-o", "fill-opacity": "0.1", "stroke-width": "2.2" }, dyn);
      // the light's arcs: on the right the light, on the left the same arc carried back
      B.svg("path", { d: arc(LC, R, u1, u2, 90), "class": "s-r nf", "stroke-width": "3", "stroke-dasharray": "5 4" }, dyn);
      if (kept) B.svg("path", { d: arc(LC, R, kept[0], kept[1], 90), "class": "s-y nf", "stroke-width": "6", "stroke-linecap": "round" }, dyn);
      // on the right, the part of the light outside the lobe's support (it maps below the cosine's horizon)
      var segs = [], cur = null;
      for (i = 0; i <= 120; i++) {
        t = t1 + (t2 - t1) * i / 120;
        var inside = inv(t)[1] > 0;
        if (!cur || cur.inside !== inside) { cur = { inside: inside, s: t, e: t }; segs.push(cur); }
        cur.e = t;
      }
      segs.forEach(function (sg) {
        B.svg("path", { d: arc(RC, R, sg.s, sg.e, 60), "class": (sg.inside ? "s-y" : "s-r") + " nf",
          "stroke-width": sg.inside ? "6" : "3", "stroke-linecap": sg.inside ? "round" : "butt",
          "stroke-dasharray": sg.inside ? "none" : "5 4" }, dyn);
      });
      var um = (u1 + u2) / 2, umw = Math.atan2(Math.sin(um), Math.cos(um));
      var lr = pt(RC, R + 22, cen), ll = pt(LC, Math.abs(umw) < PI / 3 ? R + 30 : R - 46, um);
      txt(dyn, lr[0], lr[1] + 5, "light", { "class": "t-y", "font-size": "14", "text-anchor": "middle" });
      txt(dyn, clamp(ll[0], 76, 304), clamp(ll[1] + 5, 60, 360), "carried back",
        { "class": "t-y", "font-size": "14", "text-anchor": "middle" });
      // the integrals: Simpson's rule on the right, the closed form on the left
      var m = 4000, h = (t2 - t1) / m, sum = D(t1) + D(t2);
      for (i = 1; i < m; i++) sum += D(t1 + i * h) * (i % 2 ? 4 : 2);
      var quad = sum * h / 3;
      var closed = kept ? (Math.sin(kept[1]) - Math.sin(kept[0])) / 2 : 0;
      var hb = PI / 2 / 2000, sb = D(PI / 2) + D(PI) + D(-PI / 2) + D(-PI);
      for (i = 1; i < 2000; i++) sb += (D(PI / 2 + i * hb) + D(-PI / 2 - i * hb)) * (i % 2 ? 4 : 2);
      var share = sb * hb / 3;
      readout.innerHTML = "The lobe over the light, by quadrature: <b>" + quad.toFixed(4) +
        "</b>. The cosine over the light carried back and clipped, (sin θ₂′ − sin θ₁′)/2: <b>" + closed.toFixed(4) +
        "</b>. The lobe's weight below the surface's horizon: <b>" + (100 * share).toFixed(1) + "%</b>.";
    }
    B.range(ia, document.getElementById("ltc-a-o"), function (v) { return v.toFixed(2); }, draw);
    B.range(ib, document.getElementById("ltc-b-o"), function (v) { return v.toFixed(2); }, draw);
    B.range(id, null, function (v) { return v.toFixed(2); }, draw);
    B.range(ic, document.getElementById("ltc-c-o"), function (v) { return v.toFixed(0) + "°"; }, draw);
    B.range(iw, document.getElementById("ltc-w-o"), function (v) { return v.toFixed(0) + "°"; }, draw);
  })();

  // ===== Figure 9.5: the edge sum in single precision ==========================================================
  // Every operation is rounded to 32 bits with Math.fround; the reference is the same sum in 64 bits with atan2.
  (function precision() {
    var dyn = document.getElementById("fp-dyn");
    if (!dyn) return;
    var f = Math.fround, PI32 = f(PI);
    // Abramowitz and Stegun 4.4.45: acos x = sqrt(1 - x) (a0 + a1 x + a2 x^2 + a3 x^3) on [0, 1]
    var A0 = f(1.5707288), A1 = f(-0.2121144), A2 = f(0.0742610), A3 = f(-0.0187293);
    // A rational fit of theta / sin theta in y = cos theta on [0, 1], of the form Hill and Heitz use, fitted for
    // this book (maximum relative error 9e-7).
    var N0 = f(5.36492971), N1 = f(3.11918019), N2 = f(0.09127528), D0 = f(3.41542154), D1 = f(4.15995589);
    function n32(v) {
      var x = f(v[0]), y = f(v[1]), z = f(v[2]);
      var r = f(Math.sqrt(f(f(f(x * x) + f(y * y)) + f(z * z))));
      return [f(x / r), f(y / r), f(z / r)];
    }
    function d32(a, b) { return f(f(f(a[0] * b[0]) + f(a[1] * b[1])) + f(a[2] * b[2])); }
    function c32(a, b) {
      return [f(f(a[1] * b[2]) - f(a[2] * b[1])), f(f(a[2] * b[0]) - f(a[0] * b[2])), f(f(a[0] * b[1]) - f(a[1] * b[0]))];
    }
    function sinFromCos(x) { return f(Math.sqrt(Math.max(f(1 - f(x * x)), 1e-30))); }
    function acosAS(x) {
      var ax = Math.abs(x);
      var r = f(f(Math.sqrt(f(1 - ax))) * f(A0 + f(ax * f(A1 + f(ax * f(A2 + f(ax * A3)))))));
      return x >= 0 ? r : f(PI32 - r);
    }
    function fit(x) {
      var y = Math.abs(x);
      var v = f(f(N0 + f(y * f(N1 + f(y * N2)))) / f(D0 + f(y * f(D1 + y))));
      return x >= 0 ? v : f(f(PI32 / sinFromCos(x)) - v);
    }
    function e32(P, nv, how) {
      var Q = P.map(n32), Fx = 0, Fy = 0, Fz = 0;
      for (var i = 0; i < Q.length; i++) {
        var a = Q[i], b = Q[(i + 1) % Q.length], c = c32(a, b), x = d32(a, b), k;
        if (how === 0) k = f(acosAS(x) / sinFromCos(x));
        else if (how === 1) k = fit(x);
        else { var s = f(Math.sqrt(d32(c, c))); k = f(f(Math.atan2(s, x)) / s); }
        Fx = f(Fx + f(c[0] * k)); Fy = f(Fy + f(c[1] * k)); Fz = f(Fz + f(c[2] * k));
      }
      return f(f(0.5) * d32([Fx, Fy, Fz], nv));
    }
    function e64(P, nv) { return dot(edgeVec(P), nv); }
    // Left: a square light 0.5 wide, 2 above a floor, seen through an LTC narrowed by a scale of 0.03 (M^-1 =
    // diag(1/0.03, 1/0.03, 1)), at floor points from below the light's centre outward.
    var SC = 1 / 0.03, LV = [[-0.25, -0.25, 2], [0.25, -0.25, 2], [0.25, 0.25, 2], [-0.25, 0.25, 2]];
    function caseA(xx) {
      var P = LV.map(function (v) {
        var w = [f(v[0] - xx), f(v[1] - 0.13), f(v[2])];
        return [f(w[0] * f(SC)), f(w[1] * f(SC)), w[2]];
      });
      var P64 = LV.map(function (v) { return [(v[0] - xx) * SC, (v[1] - 0.13) * SC, v[2]]; });
      return [P, P64, [0, 0, 1]];
    }
    // Right: a wall below a ceiling panel 1 wide that touches it, at height h below the ceiling.
    var CV = [[-0.5, 0, 0], [0.5, 0, 0], [0.5, 1, 0], [-0.5, 1, 0]];
    function caseB(hh) {
      var P = CV.map(function (v) { return [f(v[0] - 0.1), f(v[1]), f(v[2] + hh)]; });
      var P64 = CV.map(function (v) { return [v[0] - 0.1, v[1], v[2] + hh]; });
      return [P, P64, [0, 1, 0]];
    }
    function series(xs, mk) {
      var out = [[], [], []];
      xs.forEach(function (x) {
        var c = mk(x), ref = e64(c[1], c[2]), P = c[0];
        if (ref < 0) { P = P.slice().reverse(); ref = -ref; }
        for (var how = 0; how < 3; how++) {
          var e = Math.abs(e32(P, c[2], how) - ref) / ref;
          out[how].push(Math.max(e, 1e-9));
        }
      });
      // the largest error over a small interval of positions
      return out.map(function (s) {
        return s.map(function (_, i) {
          var m = 0;
          for (var j = Math.max(0, i - 4); j <= Math.min(s.length - 1, i + 4); j++) m = Math.max(m, s[j]);
          return Math.min(m, 1);
        });
      });
    }
    var NA = 300, xsA = [], xsB = [], i;
    for (i = 0; i < NA; i++) xsA.push(3 * i / (NA - 1));
    for (i = 0; i < NA; i++) xsB.push(Math.pow(10, -5 + 4 * i / (NA - 1)));
    var sA = series(xsA, caseA), sB = series(xsB, caseB);
    var Y0 = 36, Y1 = 262, LMIN = -9, LMAX = 0;
    function yv(e) { return Y1 - (Math.log(e) / Math.LN10 - LMIN) / (LMAX - LMIN) * (Y1 - Y0); }
    var CLS = ["s-o", "s-w", "s-m"];
    function panel(x0, x1, xs, s, xmap, ticks, title, xlabel) {
      var g = B.svg("g", {}, dyn);
      for (var k = LMIN; k <= LMAX; k += 2) {
        var yy = yv(Math.pow(10, k));
        B.svg("path", { d: "M" + x0 + " " + yy.toFixed(1) + "H" + x1, "class": "grid", "stroke-width": "1" }, g);
        var tl = B.svg("text", { x: x0 - 8, y: (yy + 4).toFixed(1), "class": "t-m", "font-size": "12", "text-anchor": "end" }, g);
        if (k === 0) tl.textContent = "1";
        else {
          B.svg("tspan", {}, tl).textContent = "10";
          B.svg("tspan", { dy: "-6", "font-size": "9" }, tl).textContent = String(k).replace("-", "−");
        }
      }
      B.svg("path", { d: "M" + x0 + " " + Y0 + "V" + Y1 + "H" + x1, "class": "ax", "stroke-width": "1" }, g);
      var y1p = yv(0.01);
      B.svg("path", { d: "M" + x0 + " " + y1p.toFixed(1) + "H" + x1, "class": "s-w", "stroke-width": "1", "stroke-dasharray": "1 4", opacity: ".8" }, g);
      ticks.forEach(function (tk) {
        var X = xmap(tk[0]);
        B.svg("path", { d: "M" + X.toFixed(1) + " " + Y1 + "v5", "class": "ax", "stroke-width": "1" }, g);
        txt(g, X, Y1 + 18, tk[1], { "class": "t-m", "font-size": "12", "text-anchor": "middle" });
      });
      txt(g, (x0 + x1) / 2, Y1 + 36, xlabel, { "class": "t-m", "font-size": "13", "text-anchor": "middle" });
      txt(g, x0, Y0 - 14, title, { "font-size": "14" });
      [0, 2, 1].forEach(function (how) {
        var pts = xs.map(function (x, j) { return [xmap(x), yv(s[how][j])]; });
        var a = { d: B.path(pts), "class": CLS[how] + " nf", "stroke-width": how === 0 ? "2.4" : "1.8" };
        if (how === 1) a["stroke-dasharray"] = "6 4";
        B.svg("path", a, g);
      });
      return g;
    }
    var gA = panel(64, 352, xsA, sA, function (x) { return 64 + x / 3 * 288; },
      [[0, "0"], [1, "1"], [2, "2"], [3, "3"]], "the tail of a narrow lobe", "distance along the floor");
    var gB = panel(446, 734, xsB, sB, function (x) { return 446 + (Math.log(x) / Math.LN10 + 5) / 4 * 288; },
      [[1e-5, "10⁻⁵"], [1e-4, "10⁻⁴"], [1e-3, "10⁻³"], [1e-2, "10⁻²"], [1e-1, "10⁻¹"]],
      "beside a light's edge line", "distance below the ceiling");
    // a legend in the free lower right of the left panel
    [[0, "arccosine, √(1 − x) times a cubic"], [1, "rational fit"], [2, "arctangent"]].forEach(function (l, j) {
      var y = Y1 - 50 + 16 * j, a = { d: "M196 " + (y - 4) + "h22", "class": CLS[l[0]] + " nf", "stroke-width": "2" };
      if (l[0] === 1) a["stroke-dasharray"] = "6 4";
      B.svg("path", a, gA);
      txt(gA, 224, y, l[1], { "class": "t-m", "font-size": "12" });
    });
    txt(gA, 70, yv(0.01) - 5, "1 per cent", { "class": "t-m", "font-size": "11" });
    txt(gB, 446 + 8, yv(2e-4), "every function of cos Θ", { "class": "t-m", "font-size": "12" });
    txt(gB, 446 + 8, yv(2e-4) + 14, "alone fails here", { "class": "t-m", "font-size": "12" });
    txt(gA, 64 + 6, Y0 + 2, "relative error", { "class": "t-m", "font-size": "12" });
  })();

  // ===== Figure 9.7: a sphere light's highlight ================================================================
  (function sphere() {
    var dyn = document.getElementById("sp-dyn");
    if (!dyn) return;
    var ia = document.getElementById("sp-a"), ir = document.getElementById("sp-r"), iv = document.getElementById("sp-v");
    var ro = document.getElementById("sp-readout");
    var X0 = 70, X1 = 740, Y0 = 64, Y1 = 280, NPT = 121, G = 24;
    // stratified sample grids, fixed so the curves are the same on every visit
    var rng = B.rng(77), grid = [];
    for (var j = 0; j < G; j++) for (var k = 0; k < G; k++) grid.push([(j + rng()) / G, (k + rng()) / G]);
    function draw() {
      var s = parseFloat(ia.value), alpha = 0.01 * Math.pow(60, s / 100), a2 = alpha * alpha;
      var rr = parseFloat(ir.value), th = parseFloat(iv.value) * DEG;
      document.getElementById("sp-a-o").textContent = alpha.toFixed(3);
      var C = [0, 0, 1], RS = rr, v = [-Math.sin(th), 0, Math.cos(th)], r = [Math.sin(th), 0, Math.cos(th)];
      // the plotted range: angles of the sphere's centre from the mirror direction, seen from the floor
      var sig0 = Math.asin(Math.min(0.99, RS * Math.cos(th))), lobe = 2 * Math.atan(alpha);
      var phm = Math.min(sig0 + 2.6 * lobe + 2 * DEG, 88 * DEG - th, 75 * DEG);
      var ref = [], kar = [], raw = [], phs = [], i, g;
      for (i = 0; i < NPT; i++) {
        var phi = -phm + 2 * phm * i / (NPT - 1), psi = th + phi;
        var x = -Math.tan(psi);                        // the floor point whose direction to the centre is at psi
        var p = [x, 0, 0], L = sub(C, p), dd = len(L), lc = mul(L, 1 / dd);
        phs.push(phi);
        if (dd <= RS * 1.0001) { ref.push(0); kar.push(0); raw.push(0); continue; }
        var cs = Math.sqrt(1 - RS * RS / (dd * dd)), pdfC = 1 / (2 * PI * (1 - cs)), fr = frame(lc), sum = 0;
        // the reference: light and GGX samples, balance heuristic
        for (g = 0; g < grid.length; g++) {
          var u1 = grid[g][0], u2 = grid[g][1];
          var ct = 1 - u1 * (1 - cs), st = Math.sqrt(Math.max(0, 1 - ct * ct)), ph = 2 * PI * u2;
          var l = add(add(mul(fr[0], st * Math.cos(ph)), mul(fr[1], st * Math.sin(ph))), mul(lc, ct));
          var fc = ggxFcos(l, v, a2);
          if (fc > 0) sum += fc / (pdfC + vndfPdf(l, v, a2));
          var lb = vndfSample(v, alpha, u2, u1);
          if (lb[2] > 0 && dot(lb, lc) >= cs) {
            var fb = ggxFcos(lb, v, a2);
            if (fb > 0) sum += fb / (vndfPdf(lb, v, a2) + pdfC);
          }
        }
        ref.push(sum / grid.length);
        // Karis's representative point (9.11) and the normalisation (9.13)
        var cvec = sub(mul(r, dot(L, r)), L), cl = len(cvec);
        var pp = add(L, mul(cvec, cl > 0 ? Math.min(1, RS / cl) : 0)), wi = nrm(pp);
        var val = ggxFcos(wi, v, a2) * PI * RS * RS / (dd * dd);
        var ap = Math.min(1, alpha + RS / (2 * dd));
        raw.push(val);
        kar.push(val * (alpha / ap) * (alpha / ap));
      }
      B.clear(dyn);
      var top = 0;
      for (i = 0; i < NPT; i++) top = Math.max(top, ref[i], kar[i]);
      top *= 1.12;
      function X(ph) { return X0 + (ph + phm) / (2 * phm) * (X1 - X0); }
      function Y(vv) { return Math.max(Y0 - 6, Y1 - vv / top * (Y1 - Y0)); }
      B.svg("path", { d: "M" + X0 + " " + Y0 + "V" + Y1 + "H" + X1, "class": "ax", "stroke-width": "1" }, dyn);
      B.svg("path", { d: "M" + X(0).toFixed(1) + " " + Y0 + "V" + Y1, "class": "grid", "stroke-width": "1.2" }, dyn);
      [-1, 1].forEach(function (sg) {
        var xs = X(sg * sig0);
        B.svg("path", { d: "M" + xs.toFixed(1) + " " + Y0 + "V" + Y1, "class": "s-y", "stroke-width": "1", "stroke-dasharray": "2 4", opacity: ".7" }, dyn);
      });
      txt(dyn, X(sig0) + 4, Y0 + 12, "the sphere's edge", { "class": "t-y", "font-size": "12" });
      var tk = Math.max(1, Math.round(phm / DEG / 3));
      for (var tdeg = -Math.floor(phm / DEG / tk) * tk; tdeg <= phm / DEG; tdeg += tk) {
        var xt = X(tdeg * DEG);
        B.svg("path", { d: "M" + xt.toFixed(1) + " " + Y1 + "v5", "class": "ax", "stroke-width": "1" }, dyn);
        txt(dyn, xt, Y1 + 18, (tdeg < 0 ? "−" : "") + Math.abs(tdeg) + "°", { "class": "t-m", "font-size": "12", "text-anchor": "middle" });
      }
      txt(dyn, (X0 + X1) / 2, Y1 + 36, "the angle between the mirror direction and the sphere's centre, seen from the floor",
        { "class": "t-m", "font-size": "13", "text-anchor": "middle" });
      txt(dyn, X0 - 8, Y1 + 4, "0", { "class": "t-m", "font-size": "12", "text-anchor": "end" });
      ratioLabel(dyn, X0 + 6, Y0 + 4, "L", "o", "L", "e");
      function curve(vals, cls, extra) {
        var a = { d: B.path(vals.map(function (vv, j) { return [X(phs[j]), Y(vv)]; })), "class": cls + " nf", "stroke-width": "2.2" };
        if (extra) Object.keys(extra).forEach(function (k2) { a[k2] = extra[k2]; });
        B.svg("path", a, dyn);
      }
      var refPts = ref.map(function (vv, j) { return [X(phs[j]), Y(vv)]; });
      B.svg("path", { d: B.path(refPts) + "L" + X(phm).toFixed(1) + " " + Y1 + "L" + X0 + " " + Y1 + "Z", "class": "f-b", "fill-opacity": ".12" }, dyn);
      curve(raw, "s-r", { "stroke-dasharray": "6 4", "stroke-width": "1.8" });
      curve(kar, "s-p");
      curve(ref, "s-b", { "stroke-width": "2.6" });
      // energies: the areas under the curves
      function area(a) { var t = 0; for (var q = 1; q < a.length; q++) t += 0.5 * (a[q] + a[q - 1]); return t; }
      var eR = area(ref), eK = area(kar), eW = area(raw), rawMax = Math.max.apply(null, raw);
      txt(dyn, X0, 18, "reference, integrated over the sphere", { "class": "t-b", "font-size": "13" });
      txt(dyn, X0 + 300, 18, "representative point, × (α/α′)²", { "class": "t-p", "font-size": "13" });
      txt(dyn, X0, 38, "representative point alone, dashed" + (rawMax > top / 1.12 ? " (its peak is " +
        (rawMax / top * 1.12).toFixed(1) + " times the top of the scale)" : ""), { "class": "t-r", "font-size": "13" });
      function pc(e) { var q = 100 * (e / eR - 1); return (q >= 0 ? "+" : "−") + Math.abs(q).toFixed(0) + "%"; }
      ro.innerHTML = "Light along the strip, relative to the reference: representative point alone <b>" + pc(eW) +
        "</b>, with Karis's normalisation <b>" + pc(eK) + "</b>. α′ at the highlight = " +
        Math.min(1, alpha + RS * Math.cos(th) / 2).toFixed(3) + ".";
    }
    B.range(ia, null, function (v) { return v; }, draw);
    B.range(ir, document.getElementById("sp-r-o"), function (v) { return v.toFixed(2); }, draw);
    B.range(iv, document.getElementById("sp-v-o"), function (v) { return v.toFixed(0) + "°"; }, draw);
  })();
})();
