/* Chapter 10: many lights. Six interactive figures, each its own block below:
   10.1 a clustered frustum whose slices follow (10.3); 10.2 a shared visibility channel, filtered;
   10.3 the conflict graph of six lamps in two rooms, found by probe rays and coloured by DSATUR;
   10.6 where the noise of each direct-light estimator lives, on a floor under three lamps;
   10.7 a reservoir, with lights that can be hidden; 10.8 resampling MIS weights over one domain. */
(function () {
  "use strict";
  var B = window.Book;
  if (!B) return;

  function fmt(v, d) { return v.toFixed(d === undefined ? 2 : d); }
  function byId(id) { return document.getElementById(id); }
  function txt(parent, x, y, s, attrs) {
    var a = { x: x, y: y };
    if (attrs) Object.keys(attrs).forEach(function (k) { a[k] = attrs[k]; });
    var t = B.svg("text", a, parent);
    t.textContent = s;
    return t;
  }
  function svgPoint(svg, evt) {
    var m = svg.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    var pt = svg.createSVGPoint();
    pt.x = evt.clientX;
    pt.y = evt.clientY;
    var p = pt.matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  }
  // A handle the reader drags with a pointer, or moves with the arrow keys once focused.
  function handle(svg, node, label, onMove, onKey, onStart) {
    node.setAttribute("tabindex", "0");
    node.setAttribute("role", "button");
    node.setAttribute("aria-label", label);
    node.style.cursor = "grab";
    node.style.touchAction = "none";
    node.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (onStart) onStart();
      try { node.setPointerCapture(e.pointerId); } catch (err) { /* capture is a convenience */ }
      function move(ev) { onMove(svgPoint(svg, ev)); }
      function up() {
        node.removeEventListener("pointermove", move);
        node.removeEventListener("pointerup", up);
        node.removeEventListener("pointercancel", up);
      }
      node.addEventListener("pointermove", move);
      node.addEventListener("pointerup", up);
      node.addEventListener("pointercancel", up);
    });
    node.addEventListener("click", function (e) { e.stopPropagation(); });
    node.addEventListener("keydown", function (e) {
      var k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      if (!k) return;
      e.preventDefault();
      if (onStart) onStart();
      onKey(k[0], k[1]);
    });
  }
  function setPressed(buttons, which) {
    buttons.forEach(function (b) { b.setAttribute("aria-pressed", b === which ? "true" : "false"); });
  }
  // Redraws at most once a frame while the reader drags.
  function throttled(fn) {
    var pending = false;
    return function () {
      if (pending) return;
      pending = true;
      window.requestAnimationFrame(function () { pending = false; fn(); });
    };
  }

  // The windowed falloff of chapter 1, (1.9): exactly zero at and beyond the range.
  function windowed(d, R) {
    var r = d / R;
    if (r >= 1) return 0;
    var w = 1 - r * r * r * r;
    return w * w;
  }
  // A small lamp at (lx, lh) above a floor: its unshadowed light at floor point x, I cos / d^2 with cos = h / d.
  function unshadowed(x, lamp, R) {
    var dx = x - lamp.x, d = Math.sqrt(dx * dx + lamp.h * lamp.h);
    return lamp.I * lamp.h / (d * d * d) * windowed(d, R);
  }
  // The share of a lamp (a horizontal segment of width w at height h) seen from floor point x past shelves.
  function visibleShare(x, lamp, shelves) {
    var a = lamp.x - lamp.w / 2, b = lamp.x + lamp.w / 2, iv = [];
    shelves.forEach(function (s) {
      if (s.h <= 0 || s.h >= lamp.h) return;
      var k = lamp.h / s.h;
      var p0 = x + (s.x - s.w / 2 - x) * k, p1 = x + (s.x + s.w / 2 - x) * k;
      var lo = Math.max(a, Math.min(p0, p1)), hi = Math.min(b, Math.max(p0, p1));
      if (hi > lo) iv.push([lo, hi]);
    });
    if (!iv.length) return 1;
    iv.sort(function (u, v) { return u[0] - v[0]; });
    var hidden = 0, cur = iv[0].slice();
    for (var i = 1; i < iv.length; i++) {
      if (iv[i][0] <= cur[1]) cur[1] = Math.max(cur[1], iv[i][1]);
      else { hidden += cur[1] - cur[0]; cur = iv[i].slice(); }
    }
    hidden += cur[1] - cur[0];
    return Math.max(0, 1 - hidden / (b - a));
  }

  /* ---- Figure 10.1: the clustered frustum ------------------------------------------------------------------ */
  (function () {
    var svg = byId("cl-fig");
    if (!svg) return;
    var EX = 40, EY = 210, TAN = 0.3445, ZN = 70, ZF = 520;
    var lamps = [[180, 232, 34], [250, 150, 45], [330, 240, 60], [410, 300, 50], [420, 170, 50], [470, 95, 60],
      [520, 300, 70]];
    var readout = byId("cl-readout");
    var sel = { x: 378, y: 272 };
    var cells = [], Sy = 6, slices = [];
    var g = B.svg("g", {}, svg);

    function corner(z, f) { return [EX + z, EY + z * TAN * (2 * f - 1)]; }
    function inside(poly, p) {
      for (var i = 0; i < poly.length; i++) {
        var a = poly[i], b = poly[(i + 1) % poly.length];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) < 0) return false;
      }
      return true;
    }
    function distSeg(p, a, b) {
      var dx = b[0] - a[0], dy = b[1] - a[1], t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy);
      t = Math.max(0, Math.min(1, t));
      var qx = a[0] + t * dx - p[0], qy = a[1] + t * dy - p[1];
      return Math.sqrt(qx * qx + qy * qy);
    }
    // A circle reaches a convex cell if its centre is inside or an edge is within its radius: exact, so conservative.
    function reaches(poly, c) {
      if (inside(poly, c)) return true;
      for (var i = 0; i < poly.length; i++) if (distSeg(c, poly[i], poly[(i + 1) % poly.length]) <= c[2]) return true;
      return false;
    }

    function build() {
      var r = 1 + 2 * TAN / Sy;
      slices = [ZN];
      while (slices[slices.length - 1] * r < ZF) slices.push(slices[slices.length - 1] * r);
      slices.push(ZF);
      cells = [];
      for (var k = 0; k + 1 < slices.length; k++) {
        for (var i = 0; i < Sy; i++) {
          // corners in counter-clockwise order on screen (y down): near-top, far-top, far-bottom, near-bottom
          var poly = [corner(slices[k], i / Sy), corner(slices[k + 1], i / Sy), corner(slices[k + 1], (i + 1) / Sy),
            corner(slices[k], (i + 1) / Sy)];
          // orient so that inside() sees the interior on the left
          var area = 0;
          for (var j = 0; j < 4; j++) {
            var a = poly[j], b = poly[(j + 1) % 4];
            area += a[0] * b[1] - b[0] * a[1];
          }
          if (area < 0) poly.reverse();
          var list = [];
          lamps.forEach(function (c, n) { if (reaches(poly, c)) list.push(n); });
          cells.push({ i: i, k: k, poly: poly, list: list });
        }
      }
    }
    function cellAt(p) {
      for (var n = 0; n < cells.length; n++) if (inside(cells[n].poly, [p.x, p.y])) return cells[n];
      return null;
    }
    function draw() {
      B.clear(g);
      var cur = cellAt(sel) || cells[Math.floor(cells.length / 2)];
      cells.forEach(function (c) {
        var d = "M" + c.poly.map(function (q) { return q[0].toFixed(1) + " " + q[1].toFixed(1); }).join("L") + "Z";
        if (c.list.length) B.svg("path", { d: d, "class": "f-w", "fill-opacity": Math.min(0.32, 0.07 * c.list.length) }, g);
      });
      var lines = "";
      for (var i = 0; i <= Sy; i++) {
        var a = corner(ZN, i / Sy), b = corner(ZF, i / Sy);
        lines += "M" + a[0].toFixed(1) + " " + a[1].toFixed(1) + "L" + b[0].toFixed(1) + " " + b[1].toFixed(1);
      }
      slices.forEach(function (z) {
        var a = corner(z, 0), b = corner(z, 1);
        lines += "M" + a[0].toFixed(1) + " " + a[1].toFixed(1) + "L" + b[0].toFixed(1) + " " + b[1].toFixed(1);
      });
      B.svg("path", { d: lines, "class": "grid", "stroke-width": 1.1 }, g);
      B.svg("path", { d: "M" + EX + " " + EY + "L" + corner(ZF, 0).join(" ") + "M" + EX + " " + EY + "L" + corner(ZF, 1).join(" "),
        "class": "ax", "stroke-width": 1.3 }, g);
      var cd = "M" + cur.poly.map(function (q) { return q[0].toFixed(1) + " " + q[1].toFixed(1); }).join("L") + "Z";
      B.svg("path", { d: cd, "class": "f-o s-o", "fill-opacity": 0.5, "stroke-width": 1.8 }, g);
      B.svg("circle", { cx: EX, cy: EY, r: 6, "class": "f-g" }, g);
      txt(g, EX, EY + 30, "eye", { "class": "t-g", "font-size": 16, "text-anchor": "middle" });
      lamps.forEach(function (c, n) {
        var on = cur.list.indexOf(n) >= 0;
        B.svg("circle", { cx: c[0], cy: c[1], r: c[2], "class": on ? "f-y s-y" : "s-m nf", "fill-opacity": on ? 0.08 : 1,
          "stroke-width": on ? 1.6 : 1.2, "stroke-dasharray": on ? "none" : "4 5", opacity: on ? 1 : 0.75 }, g);
        B.svg("circle", { cx: c[0], cy: c[1], r: on ? 5.5 : 4.5, "class": on ? "f-y" : "f-m" }, g);
        txt(g, c[0] + 8, c[1] - 7, String(n + 1), { "class": on ? "t-y" : "t-m", "font-size": 15 });
      });
      var cx = 0, cy = 0;
      cur.poly.forEach(function (q) { cx += q[0] / 4; cy += q[1] / 4; });
      B.svg("path", { d: "M594 205L" + cx.toFixed(1) + " " + cy.toFixed(1), "class": "s-o nf", "stroke-width": 1.2,
        "stroke-dasharray": "3 4" }, g);
      var names = cur.list.map(function (n) { return n + 1; });
      txt(g, 600, 190, "this cell's list", { "font-size": 17 });
      txt(g, 600, 218, names.length ? "lamps " + names.join(", ").replace(/, (\d+)$/, " and $1") : "no lamps",
        { "class": "t-y", "font-size": 17 });
      txt(g, 600, 250, "the other " + (lamps.length - names.length), { "class": "t-m", "font-size": 15 });
      txt(g, 600, 270, "add exactly zero here", { "class": "t-m", "font-size": 15 });
      var r = 1 + 2 * TAN / Sy;
      if (readout) {
        readout.innerHTML = "<b>S<sub>y</sub> = " + Sy + "</b> tiles: each slice is <b>" + fmt(r, 3) +
          "</b> times as deep as the one before, and " + (slices.length - 1) + " slices span the depth drawn (the last cut at" +
          " the far plane). The chosen cell lists " + (names.length ? "lamp" + (names.length > 1 ? "s " : " ") +
          names.join(", ").replace(/, (\d+)$/, " and $1") : "no lamp") + "; the other " + (lamps.length - names.length) +
          " add exactly zero there.";
      }
      sel.k = cur.k;
      sel.i = cur.i;
    }
    svg.setAttribute("tabindex", "0");
    svg.addEventListener("click", function (e) {
      var p = svgPoint(svg, e);
      if (cellAt(p)) { sel = p; draw(); }
    });
    svg.addEventListener("keydown", function (e) {
      var d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
      if (!d) return;
      e.preventDefault();
      var nk = Math.max(0, Math.min(slices.length - 2, sel.k + d[1])), ni = Math.max(0, Math.min(Sy - 1, sel.i + d[0]));
      cells.forEach(function (c) {
        if (c.k === nk && c.i === ni) {
          sel = { x: 0, y: 0 };
          c.poly.forEach(function (q) { sel.x += q[0] / 4; sel.y += q[1] / 4; });
        }
      });
      draw();
    });
    B.range(byId("cl-sy"), byId("cl-sy-o"), function (v) { return String(v); }, function (v) {
      Sy = v;
      build();
      draw();
    });
  })();

  /* ---- Figure 10.2: a shared channel, filtered ------------------------------------------------------------- */
  (function () {
    var svg = byId("leak-fig");
    if (!svg) return;
    var S = 68, X0 = 40, FY = 200, PB = 388, PH = 122, N = 500, DX = 10 / N, R = 3.0;
    var shelves = [{ x: 5.0, h: 1.0, w: 0.8 }];
    var readout = byId("leak-readout");
    var sep = 2.0, fw = 0.8;
    var g = B.svg("g", {}, svg);
    function X(x) { return X0 + S * x; }
    function Y(h) { return FY - S * h; }

    function boxFilter(v, weight, half) {
      var out = new Array(N), pre = [0], pw = [0];
      for (var i = 0; i < N; i++) {
        pre.push(pre[i] + (weight[i] ? v[i] : 0));
        pw.push(pw[i] + (weight[i] ? 1 : 0));
      }
      for (i = 0; i < N; i++) {
        var lo = Math.max(0, i - half), hi = Math.min(N - 1, i + half), c = pw[hi + 1] - pw[lo];
        out[i] = c > 0 ? (pre[hi + 1] - pre[lo]) / c : 1;
      }
      return out;
    }
    function draw() {
      B.clear(g);
      var lamps = [{ x: 5 - sep / 2, h: 2.4, I: 1, w: 0.35 }, { x: 5 + sep / 2, h: 2.4, I: 1, w: 0.35 }];
      var xs = [], U = [[], []], V = [[], []], Vc = [], has = [[], []], hasC = [];
      for (var i = 0; i < N; i++) {
        var x = (i + 0.5) * DX;
        xs.push(x);
        var su = 0, suv = 0;
        for (var l = 0; l < 2; l++) {
          var u = unshadowed(x, lamps[l], R), v = visibleShare(x, lamps[l], shelves);
          U[l].push(u);
          V[l].push(v);
          has[l].push(u > 0);
          su += u;
          suv += u * v;
        }
        Vc.push(su > 0 ? suv / su : 1);
        hasC.push(su > 0);
      }
      var half = Math.round(fw / 2 / DX);
      var FA = boxFilter(V[0], has[0], half), FB = boxFilter(V[1], has[1], half), FC = boxFilter(Vc, hasC, half);
      var Lx = [], Lo = [], Ls = [], top = 0;
      for (i = 0; i < N; i++) {
        Lx.push(U[0][i] * V[0][i] + U[1][i] * V[1][i]);
        Lo.push(U[0][i] * FA[i] + U[1][i] * FB[i]);
        Ls.push((U[0][i] + U[1][i]) * FC[i]);
        top = Math.max(top, U[0][i] + U[1][i]);
      }
      // the scene
      B.svg("path", { d: "M" + X(0) + " " + FY + "H" + X(10), "class": "surf", "stroke-width": 1.6 }, g);
      lamps.forEach(function (lp, n) {
        var foot = Math.sqrt(Math.max(0, R * R - lp.h * lp.h));
        B.svg("path", { d: "M" + X(lp.x) + " " + Y(lp.h) + "L" + X(lp.x - foot) + " " + FY + "M" + X(lp.x) + " " + Y(lp.h) + "L" +
          X(lp.x + foot) + " " + FY, "class": "s-y", "stroke-width": 0.8, opacity: 0.35 }, g);
        B.svg("path", { d: "M" + X(lp.x - lp.w / 2) + " " + Y(lp.h) + "H" + X(lp.x + lp.w / 2), "class": "s-y",
          "stroke-width": 6, "stroke-linecap": "round" }, g);
        txt(g, X(lp.x), Y(lp.h) - 12, n ? "B" : "A", { "class": "t-y", "font-size": 15, "text-anchor": "middle" });
      });
      shelves.forEach(function (s) {
        B.svg("path", { d: "M" + X(s.x - s.w / 2) + " " + Y(s.h) + "H" + X(s.x + s.w / 2), "class": "s-w", "stroke-width": 5,
          "stroke-linecap": "round" }, g);
      });
      // the stretch of floor lit by both
      var both = [], start = -1;
      for (i = 0; i <= N; i++) {
        var on = i < N && has[0][i] && has[1][i];
        if (on && start < 0) start = i;
        if (!on && start >= 0) { both.push([xs[start], xs[i - 1]]); start = -1; }
      }
      both.forEach(function (b) {
        B.svg("path", { d: "M" + X(b[0]) + " " + (FY + 6) + "H" + X(b[1]), "class": "s-o", "stroke-width": 4 }, g);
      });
      if (both.length) txt(g, X((both[0][0] + both[0][1]) / 2), FY + 22, "lit by both", { "class": "t-o", "font-size": 13,
        "text-anchor": "middle" });
      // the plot
      var ky = PH / (top * 1.05);
      function py(v) { return PB - Math.min(PH + 6, v * ky); }
      function line(arr) {
        var pts = [];
        for (var j = 0; j < N; j += 2) pts.push([X(xs[j]), py(arr[j])]);
        return B.path(pts);
      }
      B.svg("path", { d: "M" + X(0) + " " + PB + "H" + X(10), "class": "ax", "stroke-width": 1.1 }, g);
      // leak: the area between the shared and the own-channel results
      var area = [];
      for (i = 0; i < N; i += 2) area.push([X(xs[i]), py(Ls[i])]);
      for (i = N - 2; i >= 0; i -= 2) area.push([X(xs[i]), py(Lo[i])]);
      B.svg("path", { d: B.path(area) + "Z", "class": "f-w", "fill-opacity": 0.28 }, g);
      B.svg("path", { d: line(Lx), "class": "s-b nf", "stroke-width": 2.4 }, g);
      B.svg("path", { d: line(Lo), "class": "s-m nf", "stroke-width": 1.6, "stroke-dasharray": "6 4" }, g);
      B.svg("path", { d: line(Ls), "class": "s-w nf", "stroke-width": 1.5 }, g);
      var lg = B.svg("g", { "font-size": 13 }, g);
      B.svg("path", { d: "M40 246h22", "class": "s-b", "stroke-width": 2.4 }, lg);
      txt(lg, 68, 250, "exact", { "class": "t-m" });
      B.svg("path", { d: "M130 246h22", "class": "s-m", "stroke-width": 1.6, "stroke-dasharray": "6 4" }, lg);
      txt(lg, 158, 250, "filtered, own channels", { "class": "t-m" });
      B.svg("path", { d: "M330 246h22", "class": "s-w", "stroke-width": 1.5 }, lg);
      txt(lg, 358, 250, "filtered, one shared channel", { "class": "t-m" });
      B.svg("rect", { x: 570, y: 241, width: 14, height: 10, "class": "f-w", "fill-opacity": 0.28 }, lg);
      txt(lg, 590, 250, "leak", { "class": "t-m" });
      // the footprint, drawn on the axis
      if (fw > 0) {
        B.svg("path", { d: "M" + X(0.2) + " " + (PB + 12) + "h" + (S * fw), "class": "s-w", "stroke-width": 2 }, g);
        txt(g, X(0.2) + S * fw + 6, PB + 16, "footprint", { "class": "t-m", "font-size": 12 });
      }
      // the readout
      var peak = 0, worst = 0, at = 0, rel = 0;
      for (i = 0; i < N; i++) peak = Math.max(peak, Lx[i]);
      for (i = 0; i < N; i++) {
        var e = Math.abs(Ls[i] - Lo[i]);
        if (e > worst) { worst = e; at = xs[i]; rel = Lo[i] > 0.01 * peak ? e / Lo[i] : 0; }
      }
      if (!readout) return;
      var s = both.length ? "Lit by both lamps: " + both.map(function (b) { return fmt(b[0], 1) + " m to " + fmt(b[1], 1) + " m"; })
        .join(", ") + ". " : "No stretch of floor is lit by both lamps. ";
      if (fw === 0) s += "With no filtering the shared channel is exact everywhere.";
      else if (worst <= 1e-6 * peak) s += both.length ? "Within these footprints the shared channel loses nothing." :
        "The shared channel, filtered, is as good as two channels.";
      else if (both.length) {
        s += "The shared channel's largest error is <b>" + fmt(100 * worst / peak, 1) + "%</b> of the brightest light on the floor, at " +
          fmt(at, 1) + " m" + (rel > 0 ? ", where it is " + fmt(100 * rel, 0) + "% of the light there." : ".");
      } else {
        s += "What leaks is <b>" + fmt(100 * worst / peak, 2) + "%</b> of the brightest light, where the footprints meet at the" +
          " edges of the two ranges and the windows have faded the light.";
      }
      readout.innerHTML = s;
    }
    B.range(byId("leak-sep"), byId("leak-sep-o"), function (v) { return v.toFixed(1) + " m"; }, function (v) { sep = v; draw(); });
    B.range(byId("leak-w"), byId("leak-w-o"), function (v) { return v.toFixed(2) + " m"; }, function (v) { fw = v; draw(); });
  })();

  /* ---- Figure 10.3: the conflict graph ---------------------------------------------------------------------- */
  (function () {
    var svg = byId("cg-fig");
    if (!svg) return;
    var H = 3, Z = 2.4, R = 3.0, PS = 30, PX = 25, PY = 60;
    var walls = [[0, 0, 12, 0], [12, 0, 12, 8], [12, 8, 0, 8], [0, 8, 0, 0],
      [5.85, 0, 5.85, 3], [6.15, 0, 6.15, 3], [5.85, 3, 6.15, 3],
      [5.85, 5, 5.85, 8], [6.15, 5, 6.15, 8], [5.85, 5, 6.15, 5]];
    var names = ["A1", "A2", "A3", "B1", "B2", "B3"];
    var home = [[1.4, 6.6], [4.6, 5.6], [1.8, 1.6], [10.6, 6.6], [7.4, 4.3], [10.0, 1.6]];
    var gpos = [[470, 110], [560, 80], [500, 220], [700, 100], [640, 170], [690, 250]];
    var CH = ["f-b", "f-p", "f-g", "f-o", "f-v", "f-y"];
    var lamps = home.map(function (p) { return { x: p[0], y: p[1] }; });
    var n = lamps.length, budget = 4, probes = 512, selected = 1, moved = -1;
    var adj, witness, colour = null, hits = [];
    var readout = byId("cg-readout");
    var gStatic = B.svg("g", {}, svg), gDyn = B.svg("g", {}, svg), gHandles = B.svg("g", {}, svg);
    var cgDefs = B.svg("defs", {}, svg), cgClip = B.svg("clipPath", { id: "cg-clip" }, cgDefs);
    B.svg("rect", { x: PX, y: PY, width: 12 * PS, height: 8 * PS }, cgClip);

    function px(x) { return PX + x * PS; }
    function py(y) { return PY + (8 - y) * PS; }
    function cross(ax, ay, bx, by) { return ax * by - ay * bx; }
    // first wall a ray (origin o, plan direction d) meets: [t, wall index]
    function rayWalls(ox, oy, dx, dy) {
      var best = Infinity, wi = -1;
      for (var i = 0; i < walls.length; i++) {
        var w = walls[i], ex = w[2] - w[0], ey = w[3] - w[1], den = cross(dx, dy, ex, ey);
        if (Math.abs(den) < 1e-12) continue;
        var ax = w[0] - ox, ay = w[1] - oy, t = cross(ax, ay, ex, ey) / den, s = cross(ax, ay, dx, dy) / den;
        if (t > 1e-6 && s >= 0 && s <= 1 && t < best) { best = t; wi = i; }
      }
      return [best, wi];
    }
    function blocked(ax, ay, bx, by) {
      var dx = bx - ax, dy = by - ay;
      for (var i = 0; i < walls.length; i++) {
        var w = walls[i], ex = w[2] - w[0], ey = w[3] - w[1], den = cross(dx, dy, ex, ey);
        if (Math.abs(den) < 1e-12) continue;
        var qx = w[0] - ax, qy = w[1] - ay, t = cross(qx, qy, ex, ey) / den, s = cross(qx, qy, dx, dy) / den;
        if (t > 1e-6 && t < 1 - 1e-6 && s >= 0 && s <= 1) return true;
      }
      return false;
    }
    function graph() {
      adj = [];
      witness = [];
      for (var i = 0; i < n; i++) { adj.push(new Array(n).fill(false)); witness.push(new Array(n).fill(null)); }
      hits = [];
      var GA = Math.PI * (3 - Math.sqrt(5));
      for (var l = 0; l < n; l++) {
        var P = lamps[l];
        for (var k = 0; k < probes; k++) {
          var dz = 1 - (2 * k + 1) / probes, rr = Math.sqrt(Math.max(0, 1 - dz * dz)), ph = k * GA;
          var dx = rr * Math.cos(ph), dy = rr * Math.sin(ph);
          var t = Infinity, kind = 0, wi = -1;
          if (dz < 0) { t = -Z / dz; kind = 1; } else if (dz > 0) { t = (H - Z) / dz; kind = 2; }
          var w = rayWalls(P.x, P.y, dx, dy);
          if (w[0] < t) { t = w[0]; kind = 3; wi = w[1]; }
          var qx = P.x + t * dx, qy = P.y + t * dy, qz = Z + t * dz, inRange = t <= R;
          if (l === selected) hits.push([qx, qy, inRange]);
          if (!inRange) continue;
          var nx = 0, ny = 0;
          if (kind === 3) {
            var ww = walls[wi], ex = ww[2] - ww[0], ey = ww[3] - ww[1], len = Math.sqrt(ex * ex + ey * ey);
            nx = -ey / len;
            ny = ex / len;
            if (nx * (P.x - ww[0]) + ny * (P.y - ww[1]) < 0) { nx = -nx; ny = -ny; }
          }
          var ox = qx + nx * 1e-3, oy = qy + ny * 1e-3;
          for (var m = 0; m < n; m++) {
            if (m === l) continue;
            var Q = lamps[m], vx = Q.x - qx, vy = Q.y - qy, vz = Z - qz;
            if (vx * vx + vy * vy + vz * vz > R * R) continue;
            if (kind === 3 && nx * vx + ny * vy <= 0) continue;
            if (blocked(ox, oy, Q.x, Q.y)) continue;
            adj[l][m] = adj[m][l] = true;
            if (!witness[l][m]) witness[l][m] = [qx, qy];
            if (!witness[m][l]) witness[m][l] = [qx, qy];
          }
        }
      }
    }
    function dsatur(cap, pre) {
      var col = pre ? pre.slice() : new Array(n).fill(-1);
      for (;;) {
        var best = -1, bs = -1, bd = -1;
        for (var v = 0; v < n; v++) {
          if (col[v] !== -1) continue;
          var seen = {}, sat = 0, deg = 0;
          for (var u = 0; u < n; u++) {
            if (!adj[v][u]) continue;
            if (col[u] >= 0 && !seen[col[u]]) { seen[col[u]] = true; sat++; }
            if (col[u] === -1) deg++;
          }
          if (sat > bs || (sat === bs && deg > bd)) { best = v; bs = sat; bd = deg; }
        }
        if (best < 0) return col;
        var used = {};
        for (u = 0; u < n; u++) if (adj[best][u] && col[u] >= 0) used[col[u]] = true;
        var c = 0;
        while (used[c]) c++;
        col[best] = c < cap ? c : -2;
      }
    }
    function largestClique() {
      var best = [];
      for (var mask = 1; mask < (1 << n); mask++) {
        var mem = [];
        for (var i = 0; i < n; i++) if (mask & (1 << i)) mem.push(i);
        if (mem.length <= best.length) continue;
        var ok = true;
        for (var a = 0; a < mem.length && ok; a++) for (var b = a + 1; b < mem.length; b++) if (!adj[mem[a]][mem[b]]) { ok = false; break; }
        if (ok) best = mem;
      }
      return best;
    }
    function recolour() {
      if (!colour) { colour = dsatur(budget); return 0; }
      var keep = new Array(n).fill(-1), order = [];
      for (var v = 0; v < n; v++) if (v !== moved) order.push(v);
      if (moved >= 0) order.push(moved);
      order.forEach(function (v) {
        var c = colour[v];
        if (c < 0 || c >= budget) return;
        for (var u = 0; u < n; u++) if (adj[v][u] && keep[u] === c) return;
        keep[v] = c;
      });
      var next = dsatur(budget, keep), changed = 0;
      for (v = 0; v < n; v++) if (next[v] !== colour[v]) changed++;
      colour = next;
      return changed;
    }

    // static: the plan's walls and labels
    B.svg("path", { d: "M" + px(0) + " " + py(0) + "H" + px(12) + "V" + py(8) + "H" + px(0) + "Z", "class": "surf nf",
      "stroke-width": 2 }, gStatic);
    B.svg("rect", { x: px(5.85), y: py(3), width: PS * 0.3, height: PS * 3, "class": "f-m", "fill-opacity": 0.7 }, gStatic);
    B.svg("rect", { x: px(5.85), y: py(8), width: PS * 0.3, height: PS * 3, "class": "f-m", "fill-opacity": 0.7 }, gStatic);
    txt(gStatic, px(3), 48, "room A", { "class": "t-m", "font-size": 15, "text-anchor": "middle" });
    txt(gStatic, px(9), 48, "room B", { "class": "t-m", "font-size": 15, "text-anchor": "middle" });
    txt(gStatic, 590, 40, "the conflict graph", { "class": "t-m", "font-size": 15, "text-anchor": "middle" });

    var handles = lamps.map(function (lp, i) {
      var h = B.svg("g", {}, gHandles);
      var c = B.svg("circle", { r: 11, "stroke-width": 2, "class": "s-w" }, h);
      var t = txt(h, 0, 4.5, names[i], { "font-size": 11, "text-anchor": "middle", style: "fill:#1c2230" });
      handle(svg, h, "Lamp " + names[i] + ": drag, or use the arrow keys", function (p) {
        setLamp(i, (p.x - PX) / PS, 8 - (p.y - PY) / PS);
      }, function (dx, dy) { setLamp(i, lamps[i].x + 0.15 * dx, lamps[i].y + 0.15 * dy); }, function () {
        selected = i;
        moved = i;
        before = colour ? colour.slice() : null;
      });
      h.addEventListener("focus", function () { if (selected !== i) { selected = i; update(false); } });
      return { g: h, c: c, t: t };
    });
    function setLamp(i, x, y) {
      x = Math.max(0.3, Math.min(11.7, x));
      y = Math.max(0.3, Math.min(7.7, y));
      if (x > 5.6 && x < 6.4 && (y < 3.25 || y > 4.75)) x = x < 6 ? 5.6 : 6.4;
      lamps[i].x = x;
      lamps[i].y = y;
      update(true);
    }
    var before = null;
    function update(regraph) {
      graph();
      if (regraph) recolour();
      draw();
    }
    function draw() {
      B.clear(gDyn);
      var i, j;
      lamps.forEach(function (lp, k) {
        B.svg("circle", { cx: px(lp.x), cy: py(lp.y), r: R * PS, "class": "s-m nf", "stroke-width": 1, "clip-path": "url(#cg-clip)",
          "stroke-dasharray": "3 5", opacity: k === selected ? 0.8 : 0.3 }, gDyn);
      });
      hits.forEach(function (h) {
        if (h[0] < -0.01 || h[0] > 12.01 || h[1] < -0.01 || h[1] > 8.01) return;
        B.svg("circle", { cx: px(h[0]).toFixed(1), cy: py(h[1]).toFixed(1), r: h[2] ? 1.6 : 1.1,
          "class": h[2] ? "f-y" : "f-m", "fill-opacity": h[2] ? 0.7 : 0.35 }, gDyn);
      });
      for (j = 0; j < n; j++) {
        var wv = witness[selected][j];
        if (!wv) continue;
        B.svg("path", { d: "M" + px(lamps[selected].x) + " " + py(lamps[selected].y) + "L" + px(wv[0]) + " " + py(wv[1]) + "L" +
          px(lamps[j].x) + " " + py(lamps[j].y), "class": "s-o nf", "stroke-width": 1.5, "stroke-dasharray": "5 4" }, gDyn);
        B.svg("circle", { cx: px(wv[0]), cy: py(wv[1]), r: 4, "class": "f-o" }, gDyn);
      }
      // the graph
      for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) {
        if (!adj[i][j]) continue;
        var hot = i === selected || j === selected;
        B.svg("path", { d: "M" + gpos[i][0] + " " + gpos[i][1] + "L" + gpos[j][0] + " " + gpos[j][1],
          "class": hot ? "s-o" : "s-w", "stroke-width": hot ? 2.2 : 1.6, opacity: hot ? 1 : 0.8 }, gDyn);
      }
      var clique = largestClique(), fresh = dsatur(99), freshN = 0, usedN = 0, unplaced = [];
      fresh.forEach(function (c) { freshN = Math.max(freshN, c + 1); });
      var usedSet = {};
      colour.forEach(function (c, k) { if (c >= 0) usedSet[c] = true; else unplaced.push(names[k]); });
      usedN = Object.keys(usedSet).length;
      for (i = 0; i < n; i++) {
        var c = colour[i], cls = c >= 0 ? CH[c] : "f-m";
        B.svg("circle", { cx: gpos[i][0], cy: gpos[i][1], r: 17, "class": cls + " s-w", "stroke-width": i === selected ? 3 : 1.5,
          "fill-opacity": c >= 0 ? 1 : 0.4 }, gDyn);
        txt(gDyn, gpos[i][0], gpos[i][1] + 5, names[i], { "font-size": 14, "text-anchor": "middle", style: "fill:#1c2230" });
        if (c >= 0) txt(gDyn, gpos[i][0] + 20, gpos[i][1] - 14, String(c + 1), { "class": "t-m", "font-size": 12 });
        handles[i].g.setAttribute("transform", "translate(" + px(lamps[i].x).toFixed(1) + " " + py(lamps[i].y).toFixed(1) + ")");
        handles[i].c.setAttribute("class", (c >= 0 ? CH[c] : "f-m") + " s-w");
        handles[i].c.setAttribute("stroke-width", i === selected ? 3 : 1.5);
      }
      var certified = freshN === clique.length;
      txt(gDyn, 590, 300, "largest clique: " + clique.map(function (k) { return names[k]; }).join(", ") + " (" + clique.length + ")",
        { "class": "t-m", "font-size": 13, "text-anchor": "middle" });
      txt(gDyn, 590, 320, "colours used: " + usedN + (unplaced.length ? ", " + unplaced.length + " lamp" + (unplaced.length > 1 ? "s" : "") +
        " without a channel" : ""), { "font-size": 13, "text-anchor": "middle" });
      txt(gDyn, 590, 340, certified ? "a fresh colouring needs " + freshN + " = the clique: optimal" :
        "a fresh colouring needs " + freshN + ", the clique proves " + clique.length,
        { "class": certified ? "t-g" : "t-m", "font-size": 13, "text-anchor": "middle" });
      txt(gDyn, px(0), 330, "dots: where " + names[selected] + "'s " + probes + " probe rays meet a surface (in range: yellow)",
        { "class": "t-m", "font-size": 12 });
      txt(gDyn, px(0), 348, "orange: a surface it shares with another lamp", { "class": "t-o", "font-size": 12 });
      if (!readout) return;
      var edges = [];
      for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) if (adj[i][j]) edges.push(names[i] + "–" + names[j]);
      var s = "Edges: " + (edges.length ? edges.join(", ") : "none") + ". ";
      s += "<b>" + budget + " channel" + (budget > 1 ? "s" : "") + "</b>: " + (unplaced.length ? unplaced.join(", ") +
        (unplaced.length > 1 ? " have" : " has") + " no channel and would be shaded without a shadow. " : "every lamp has one. ");
      if (usedN > freshN && !unplaced.length) s += "The stable colouring uses " + usedN + " colours where a fresh one needs " + freshN + ". ";
      var changed = [];
      if (before) for (i = 0; i < n; i++) if (before[i] !== colour[i]) changed.push(names[i]);
      if (changed.length) s += "Recoloured since the last change: " + changed.join(", ") + "; every other lamp kept its channel and its history.";
      readout.innerHTML = s;
    }
    B.range(byId("cg-budget"), byId("cg-budget-o"), function (v) { return String(v); }, function (v) {
      budget = v;
      if (adj) { before = colour.slice(); moved = -1; recolour(); draw(); }
    });
    B.range(byId("cg-probes"), byId("cg-probes-o"), function (v) { return String(Math.pow(2, v)); }, function (v) {
      probes = Math.pow(2, v);
      before = colour ? colour.slice() : null;
      moved = -1;
      update(true);
    });
    byId("cg-fresh").addEventListener("click", function () {
      before = colour ? colour.slice() : null;
      colour = null;
      moved = -1;
      update(true);
    });
    byId("cg-reset").addEventListener("click", function () {
      home.forEach(function (p, i) { lamps[i].x = p[0]; lamps[i].y = p[1]; });
      colour = null;
      before = null;
      moved = -1;
      update(true);
    });
  })();

  /* ---- Figure 10.5: where the noise lives ------------------------------------------------------------------- */
  (function () {
    var svg = byId("noise-fig");
    if (!svg) return;
    var S = 68, X0 = 40, FY = 200, PB = 440, PH = 205, NX = 170, R = 4.2;
    var lamps = [{ x: 2.6, h: 2.4, I: 1.0, w: 0.4, name: "A" }, { x: 5.0, h: 2.6, I: 1.6, w: 0.3, name: "B" },
      { x: 7.6, h: 2.2, I: 0.8, w: 0.5, name: "C" }];
    var shelves = [{ x: 3.75, h: 1.2, w: 1.1 }, { x: 6.75, h: 0.8, w: 0.7 }];
    var mode = "per", M = 8;
    var readout = byId("nz-readout");
    var gDyn = B.svg("g", {}, svg), gH = B.svg("g", {}, svg);
    var nzDefs = B.svg("defs", {}, svg), nzClip = B.svg("clipPath", { id: "nz-clip" }, nzDefs);
    B.svg("rect", { x: 40, y: 0, width: 680, height: 200 }, nzClip);
    var redraw = throttled(function () { draw(); });
    function X(x) { return X0 + S * x; }
    function Y(h) { return FY - S * h; }
    var power = lamps.map(function (l) { return l.I; }), ptot = power.reduce(function (a, b) { return a + b; }, 0);
    var q = power.map(function (p) { return p / ptot; });

    function at(x) {
      var U = [], V = [], u = 0, L = 0;
      lamps.forEach(function (lp) {
        var a = unshadowed(x, lp, R), v = a > 0 ? visibleShare(x, lp, shelves) : 0;
        U.push(a);
        V.push(v);
        u += a;
        L += a * v;
      });
      return { U: U, V: V, u: u, L: L };
    }
    function pick(r, probs) {
      var s = r, k;
      for (k = 0; k < probs.length - 1; k++) { if (s < probs[k]) return k; s -= probs[k]; }
      return probs.length - 1;
    }
    function varPer(p) { var s = 0; p.U.forEach(function (u, l) { s += u * u * p.V[l] * (1 - p.V[l]); }); return s; }
    function varU(p) { return Math.max(0, p.L * (p.u - p.L)); }
    function varPow(p) {
      var s = 0;
      p.U.forEach(function (u, l) { if (u > 0) s += u * u * p.V[l] / q[l]; });
      return Math.max(0, s - p.L * p.L);
    }
    // Resampling M candidates drawn by power, target U: exactly (1/M) of the by-power variance plus (1 - 1/M) of
    // L(U - L), the formula of section 10.5.
    function varRis(p) {
      if (p.u <= 0) return 0;
      return varPow(p) / M + (1 - 1 / M) * varU(p);
    }
    function sample(p, rnd) {
      var l, j;
      if (mode === "per") {
        var s = 0;
        p.U.forEach(function (u, k) { if (u > 0 && rnd() < p.V[k]) s += u; });
        return s;
      }
      if (p.u <= 0) return 0;
      if (mode === "u") {
        l = pick(rnd(), p.U.map(function (u) { return u / p.u; }));
        return rnd() < p.V[l] ? p.u : 0;
      }
      if (mode === "pow") {
        l = pick(rnd(), q);
        return p.U[l] > 0 && rnd() < p.V[l] ? p.U[l] / q[l] : 0;
      }
      var ws = 0, kept = -1;
      for (j = 0; j < M; j++) {
        l = pick(rnd(), q);
        var w = p.U[l] / q[l];
        ws += w;
        if (w > 0 && rnd() < w / ws) kept = l;
      }
      return kept >= 0 && rnd() < p.V[kept] ? ws / M : 0;
    }

    // persistent handles: lamps and shelves
    var lampH = lamps.map(function (lp, i) {
      var g = B.svg("g", {}, gH);
      B.svg("rect", { x: -S * lp.w / 2, y: -4, width: S * lp.w, height: 8, rx: 4, "class": "f-y" }, g);
      B.svg("circle", { r: 13, "class": "f-y", "fill-opacity": 0.12 }, g);
      txt(g, 0, -12, lp.name, { "class": "t-y", "font-size": 15, "text-anchor": "middle" });
      handle(svg, g, "Lamp " + lp.name + ": drag, or use the arrow keys", function (pt) {
        lp.x = Math.max(0.3, Math.min(9.7, (pt.x - X0) / S));
        lp.h = Math.max(1.4, Math.min(2.9, (FY - pt.y) / S));
        redraw();
      }, function (dx, dy) {
        lp.x = Math.max(0.3, Math.min(9.7, lp.x + 0.1 * dx));
        lp.h = Math.max(1.4, Math.min(2.9, lp.h + 0.05 * dy));
        redraw();
      });
      return g;
    });
    var shelfH = shelves.map(function (s, i) {
      var g = B.svg("g", {}, gH);
      B.svg("rect", { x: -S * s.w / 2, y: -3.5, width: S * s.w, height: 7, rx: 3, "class": "f-w" }, g);
      B.svg("rect", { x: -S * s.w / 2 - 4, y: -12, width: S * s.w + 8, height: 24, "class": "f-w", "fill-opacity": 0 }, g);
      handle(svg, g, "Shelf " + (i + 1) + ": drag, or use the arrow keys", function (pt) {
        s.x = Math.max(0.5, Math.min(9.5, (pt.x - X0) / S));
        s.h = Math.max(0.3, Math.min(1.6, (FY - pt.y) / S));
        redraw();
      }, function (dx, dy) {
        s.x = Math.max(0.5, Math.min(9.5, s.x + 0.1 * dx));
        s.h = Math.max(0.3, Math.min(1.6, s.h + 0.05 * dy));
        redraw();
      });
      return g;
    });

    function draw() {
      B.clear(gDyn);
      var xs = [], P = [], vp = [], vu = [], vw = [], vr = [], top = 0, i;
      for (i = 0; i < NX; i++) {
        var x = (i + 0.5) * 10 / NX, p = at(x);
        xs.push(x);
        P.push(p);
        top = Math.max(top, p.u);
        vp.push(varPer(p));
        vu.push(varU(p));
        vw.push(varPow(p));
        vr.push(varRis(p));
      }
      var chosen = { per: vp, u: vu, pow: vw, ris: vr }[mode];
      // the scene
      B.svg("path", { d: "M" + X(0) + " " + FY + "H" + X(10), "class": "surf", "stroke-width": 1.6 }, gDyn);
      lamps.forEach(function (lp) {
        var foot = Math.sqrt(Math.max(0, R * R - lp.h * lp.h));
        B.svg("path", { d: "M" + X(lp.x - foot) + " " + FY + "L" + X(lp.x) + " " + Y(lp.h) + "L" + X(lp.x + foot) + " " + FY,
          "class": "s-y nf", "stroke-width": 0.8, opacity: 0.3, "clip-path": "url(#nz-clip)" }, gDyn);
      });
      // the plot
      var ky = PH / (top * 1.08);
      function py(v) { return PB - Math.max(0, Math.min(PH + 4, v * ky)); }
      B.svg("path", { d: "M" + X(0) + " " + PB + "H" + X(10), "class": "ax", "stroke-width": 1.1 }, gDyn);
      var band = [];
      for (i = 0; i < NX; i++) band.push([X(xs[i]), py(P[i].L + Math.sqrt(chosen[i]))]);
      for (i = NX - 1; i >= 0; i--) band.push([X(xs[i]), py(Math.max(0, P[i].L - Math.sqrt(chosen[i])))]);
      B.svg("path", { d: B.path(band) + "Z", "class": "f-v", "fill-opacity": 0.3 }, gDyn);
      B.svg("path", { d: B.path(xs.map(function (x, k) { return [X(x), py(P[k].u)]; })), "class": "s-b nf", "stroke-width": 1.3,
        "stroke-dasharray": "5 4", opacity: 0.8 }, gDyn);
      B.svg("path", { d: B.path(xs.map(function (x, k) { return [X(x), py(P[k].L)]; })), "class": "s-b nf", "stroke-width": 2.4 }, gDyn);
      var rnd = B.rng(424242);
      for (i = 1; i < NX; i += 3) {
        var v = sample(P[i], rnd), yv = v * ky > PH + 4 ? PB - PH - 4 : py(v);
        B.svg("circle", { cx: X(xs[i]).toFixed(1), cy: yv.toFixed(1), r: 2.4, "class": "f-v" }, gDyn);
        if (v * ky > PH + 4) B.svg("path", { d: "M" + (X(xs[i]) - 3) + " " + (yv + 5) + "l3 -6l3 6", "class": "s-v nf",
          "stroke-width": 1 }, gDyn);
      }
      var lg = B.svg("g", { "font-size": 13 }, gDyn);
      B.svg("path", { d: "M40 466h22", "class": "s-b", "stroke-width": 1.3, "stroke-dasharray": "5 4" }, lg);
      txt(lg, 68, 470, "unshadowed, U", { "class": "t-m" });
      B.svg("path", { d: "M200 466h22", "class": "s-b", "stroke-width": 2.4 }, lg);
      txt(lg, 228, 470, "shadowed, L", { "class": "t-m" });
      B.svg("rect", { x: 350, y: 461, width: 22, height: 10, "class": "f-v", "fill-opacity": 0.3 }, lg);
      txt(lg, 378, 470, "L ± σ", { "class": "t-m" });
      B.svg("circle", { cx: 470, cy: 466, r: 2.4, "class": "f-v" }, lg);
      txt(lg, 482, 470, "one frame's estimates", { "class": "t-m" });
      lamps.forEach(function (lp, k) {
        lampH[k].setAttribute("transform", "translate(" + X(lp.x).toFixed(1) + " " + Y(lp.h).toFixed(1) + ")");
      });
      shelves.forEach(function (s, k) {
        shelfH[k].setAttribute("transform", "translate(" + X(s.x).toFixed(1) + " " + Y(s.h).toFixed(1) + ")");
      });
      if (!readout) return;
      function stat(vv) {
        var sl = 0, ss = 0, lit = 0, quiet = 0, rays = 0;
        for (var k = 0; k < NX; k++) {
          if (P[k].u <= 0) continue;
          lit++;
          sl += P[k].L;
          ss += Math.sqrt(vv[k]);
          if (vv[k] <= 1e-12 * top * top) quiet++;
          P[k].U.forEach(function (u) { if (u > 0) rays++; });
        }
        return { r: sl > 0 ? ss / sl : 0, quiet: lit ? quiet / lit : 0, rays: lit ? rays / lit : 0 };
      }
      var sp = stat(vp), su = stat(vu), sw = stat(vw), sr = stat(vr), sc = { per: sp, u: su, pow: sw, ris: sr }[mode];
      var nm = { per: "A ray to every lamp", u: "One ray, lamp chosen by U", pow: "One ray, lamp chosen by power",
        ris: "Resampling from M = " + M + " candidates" }[mode];
      readout.innerHTML = "<b>" + nm + "</b>: " + (mode === "per" ? fmt(sc.rays, 1) + " rays a pixel on the lit floor (one per lamp in range)" :
        "one ray a pixel") + "; noise, the mean σ over the mean light, <b>" + fmt(sc.r) + "</b>; lit floor with no noise at all, <b>" +
        Math.round(100 * sc.quiet) + "%</b>. All four: a ray per lamp " + fmt(sp.r) + ", by U " + fmt(su.r) + ", by power " +
        fmt(sw.r) + ", resampling (M = " + M + ") " + fmt(sr.r) + ".";
    }
    var bts = { per: byId("nz-per"), u: byId("nz-u"), pow: byId("nz-pow"), ris: byId("nz-ris") };
    Object.keys(bts).forEach(function (k) {
      bts[k].addEventListener("click", function () {
        mode = k;
        setPressed([bts.per, bts.u, bts.pow, bts.ris], bts[k]);
        draw();
      });
    });
    B.range(byId("nz-m"), byId("nz-m-o"), function (v) { return "M = " + v; }, function (v) { M = v; redraw(); });
  })();

  /* ---- Figure 10.6: a reservoir ------------------------------------------------------------------------------ */
  (function () {
    var svg = byId("restir-fig");
    if (!svg) return;
    var targets = [0.6, 2.4, 0.3, 4.0, 1.1, 0.2, 2.8, 0.9];
    var N = targets.length, source = 1 / N, SHOWN = 24, RUNS = 4000;
    var total = targets.reduce(function (a, b) { return a + b; }, 0);
    var hidden = new Array(N).fill(false);
    function barX(i) { return 92 + i * 80; }
    function vis(i) { return hidden[i] ? 0 : 1; }
    function shadowed() { var s = 0; for (var i = 0; i < N; i++) s += targets[i] * vis(i); return s; }

    var g0 = B.svg("g", {}, svg), gT = B.svg("g", {}, svg), gStream = B.svg("g", {}, svg), gHist = B.svg("g", {}, svg);
    txt(g0, 30, 24, "the target of each light at this pixel (click a light to hide it)", { "class": "t-m", "font-size": 15 });
    B.svg("path", { d: "M70 130H720", "class": "ax", "stroke-width": 1.2 }, g0);
    txt(g0, 30, 190, "candidates streamed into the reservoir, each as tall as its weight, target / source",
      { "class": "t-m", "font-size": 15 });
    B.svg("path", { d: "M30 306H730", "class": "ax", "stroke-width": 1.2 }, g0);
    txt(g0, 30, 362, "how often each light is kept, over 4,000 reservoirs of M candidates", { "class": "t-m", "font-size": 15 });
    B.svg("path", { d: "M70 490H720", "class": "ax", "stroke-width": 1.2 }, g0);
    var lg = B.svg("g", { "font-size": 13 }, g0);
    B.svg("rect", { x: 470, y: 372, width: 12, height: 12, "class": "f-v" }, lg);
    txt(lg, 488, 383, "kept", { "class": "t-m" });
    B.svg("path", { d: "M530 378h18", "class": "s-y", "stroke-width": 3 }, lg);
    txt(lg, 554, 383, "target's share", { "class": "t-m" });
    B.svg("path", { d: "M650 378h18", "class": "s-m", "stroke-width": 1.5, "stroke-dasharray": "4 3" }, lg);
    txt(lg, 674, 383, "source", { "class": "t-m" });

    var tScale = 20, bars = [];
    targets.forEach(function (t, i) {
      var gb = B.svg("g", {}, gT);
      bars.push(gb);
      gb.setAttribute("tabindex", "0");
      gb.setAttribute("role", "button");
      gb.style.cursor = "pointer";
      function toggle() { hidden[i] = !hidden[i]; drawTargets(); drawStream(null); drawHist(); }
      gb.addEventListener("click", toggle);
      gb.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); }
      });
    });
    function drawTargets() {
      targets.forEach(function (t, i) {
        var gb = bars[i], h = t * tScale;
        B.clear(gb);
        gb.setAttribute("aria-pressed", hidden[i] ? "true" : "false");
        gb.setAttribute("aria-label", "Light " + (i + 1) + ", target " + fmt(t, 1) + (hidden[i] ? ", hidden" : ", visible"));
        B.svg("rect", { x: barX(i) - 30, y: 20, width: 60, height: 140, "class": "f-w", "fill-opacity": 0 }, gb);
        B.svg("rect", { x: barX(i) - 17, y: 130 - h, width: 34, height: h, "class": hidden[i] ? "s-y nf" : "f-y",
          "fill-opacity": 0.85, "stroke-width": 1.4, "stroke-dasharray": hidden[i] ? "3 3" : "none" }, gb);
        txt(gb, barX(i), 124 - h, fmt(t, 1), { "font-size": 13, "text-anchor": "middle", "class": "t-y" });
        txt(gb, barX(i), 150, hidden[i] ? "hidden" : "light " + (i + 1), { "font-size": 14, "text-anchor": "middle",
          "class": hidden[i] ? "t-m" : "" });
      });
    }

    var seed = 7, rnd, stream, wsum, kept;
    var readout = byId("restir-readout");
    function reset() {
      seed += 1;
      rnd = B.rng(seed * 2654435761);
      stream = [];
      wsum = 0;
      kept = -1;
      drawStream(null);
    }
    function addOne() {
      var light = Math.min(N - 1, Math.floor(rnd() * N));
      var w = targets[light] / source;
      wsum += w;
      var p = w / wsum, took = rnd() < p;
      if (took) kept = stream.length;
      stream.push({ light: light, w: w });
      return { light: light, w: w, p: p, took: took };
    }
    function drawStream(last) {
      B.clear(gStream);
      var start = Math.max(0, stream.length - SHOWN), wScale = 84 / (Math.max.apply(null, targets) / source);
      for (var k = start; k < stream.length; k++) {
        var c = stream[k], x = 44 + (k - start) * 28.5, h = c.w * wScale;
        B.svg("rect", { x: x, y: 306 - h, width: 20, height: h, "class": "f-v", "fill-opacity": k === kept ? 0.95 : 0.5 }, gStream);
        if (k === kept) {
          B.svg("rect", { x: x - 3, y: 303 - h, width: 26, height: h + 6, "class": "s-w nf", "stroke-width": 1.8, rx: 2 }, gStream);
          txt(gStream, x + 10, 296 - h, "kept", { "font-size": 13, "text-anchor": "middle" });
        }
        txt(gStream, x + 10, 322, String(c.light + 1), { "font-size": 12, "text-anchor": "middle", "class": hidden[c.light] ? "t-m" : "" });
      }
      if (start > 0) txt(gStream, 730, 342, start + " earlier candidates not shown", { "font-size": 13, "text-anchor": "end", "class": "t-m" });
      if (!stream.length) txt(gStream, 380, 266, "the reservoir is empty: stream a candidate", { "font-size": 15, "text-anchor": "middle", "class": "t-m" });
      if (!readout) return;
      if (!stream.length) { readout.textContent = "M = 0. The reservoir holds nothing yet."; return; }
      var M = stream.length, y = stream[kept].light, W = wsum / (M * targets[y]), est = vis(y) * targets[y] * W;
      var parts = ["<b>M = " + M + "</b>, w<sub>sum</sub> = " + fmt(wsum, 1) + "."];
      if (last) {
        parts.push("The last candidate, light " + (last.light + 1) + " with weight " + fmt(last.w, 1) +
          ", replaced the kept sample with probability " + fmt(last.w, 1) + " / " + fmt(wsum, 1) + " = " + fmt(last.p) +
          (last.took ? ", and did." : ", and did not."));
      }
      parts.push("Kept: <b>light " + (y + 1) + "</b>" + (hidden[y] ? ", hidden" : "") + ". W = w<sub>sum</sub> / (M × target) = " +
        fmt(wsum, 1) + " / (" + M + " × " + fmt(targets[y], 1) + ") = " + fmt(W) + ".");
      parts.push("The estimate, V × target × W = V × w<sub>sum</sub> / M = <b>" + fmt(est) + "</b>; the true shadowed sum is " +
        fmt(shadowed(), 1) + (hidden.indexOf(true) < 0 ? ". With every light visible the estimate is the same whichever light was kept." :
          ". The kept light matters only through its visibility."));
      readout.innerHTML = parts.join(" ");
    }

    var Mh = 4;
    function drawHist() {
      B.clear(gHist);
      var r = B.rng(91 + Mh * 977), counts = new Array(N).fill(0), s1 = 0, s2 = 0;
      for (var run = 0; run < RUNS; run++) {
        var ws = 0, keep = -1;
        for (var j = 0; j < Mh; j++) {
          var light = Math.min(N - 1, Math.floor(r() * N)), w = targets[light] / source;
          ws += w;
          if (r() < w / ws) keep = light;
        }
        counts[keep] += 1;
        var est = vis(keep) * ws / Mh;
        s1 += est;
        s2 += est * est;
      }
      var hScale = 260, ySrc = 490 - source * hScale;
      B.svg("path", { d: "M70 " + ySrc + "H720", "class": "s-m", "stroke-width": 1.3, "stroke-dasharray": "5 4" }, gHist);
      counts.forEach(function (c, i) {
        var f = c / RUNS, h = f * hScale;
        B.svg("rect", { x: barX(i) - 17, y: 490 - h, width: 34, height: h, "class": "f-v", "fill-opacity": hidden[i] ? 0.4 : 0.85 }, gHist);
        var yt = 490 - (targets[i] / total) * hScale;
        B.svg("path", { d: "M" + (barX(i) - 24) + " " + yt + "h48", "class": "s-y", "stroke-width": 3 }, gHist);
        txt(gHist, barX(i), 506, (f * 100).toFixed(0) + "%", { "font-size": 12, "text-anchor": "middle", "class": "t-m" });
      });
      var L = shadowed(), mean = s1 / RUNS, sd = Math.sqrt(Math.max(0, s2 / RUNS - mean * mean));
      var e1 = 0;
      for (var i = 0; i < N; i++) e1 += N * targets[i] * targets[i] * vis(i);
      // exact variances: one candidate, these Mh candidates, and the limit L(U - L) (section 10.5)
      var v1 = Math.max(0, e1 - L * L), vInf = Math.max(0, L * (total - L));
      var sd1 = Math.sqrt(v1), sdM = Math.sqrt(v1 / Mh + (1 - 1 / Mh) * vInf), sdInf = Math.sqrt(vInf);
      txt(gHist, 30, 532, "the estimate over these 4,000 reservoirs: mean " + fmt(mean) + " (true " + fmt(L) + "), σ = " +
        fmt(sd), { "font-size": 13 });
      txt(gHist, 30, 550, "exact σ: " + fmt(sd1) + " at M = 1, " + fmt(sdM) + " at M = " + Mh + ", " +
        (sdInf > 0 ? "→ √(L(U − L)) = " + fmt(sdInf) + " as M grows, the limit of (10.9)" :
          "→ 0 as M grows, since every light is visible"), { "font-size": 13, "class": "t-m" });
    }

    byId("restir-add").addEventListener("click", function () { drawStream(addOne()); });
    byId("restir-add8").addEventListener("click", function () {
      var last = null;
      for (var i = 0; i < 8; i++) last = addOne();
      drawStream(last);
    });
    byId("restir-reset").addEventListener("click", reset);
    drawTargets();
    B.range(byId("restir-m"), byId("restir-m-out"), function (v) { return "M = " + v; }, function (v) { Mh = v; drawHist(); });
    reset();
  })();

  /* ---- Figure 10.7: resampling MIS weights ------------------------------------------------------------------ */
  (function () {
    var svg = byId("mis-fig");
    if (!svg) return;
    var XL = 70, XR = 720, T0 = 40, T1 = 175, W0 = 360, WH = 150, NS = 240, K = 3;
    function gauss(y, c, s) { var t = (y - c) / s; return Math.exp(-t * t); }
    var targets = [
      function (y) { return 0.45 + 0.75 * gauss(y, 0.5, 0.28); },
      function (y) { return 0.15 + 1.1 * gauss(y, 0.28, 0.18); },
      function (y) { return 0.1 + 0.9 * gauss(y, 0.75, 0.2); },
      function (y) { return y < 0.55 ? 0.2 + 1.2 * gauss(y, 0.35, 0.2) : 0; }
    ];
    var label = ["canonical", "neighbour 1", "neighbour 2", "neighbour 3"];
    var scheme = "pair", y0 = 0.72;
    var readout = byId("mis-readout");
    var g = B.svg("g", {}, svg);
    function X(y) { return XL + (XR - XL) * y; }

    // weights over the inputs, canonical first; null for an input that cannot produce y
    function weights(y) {
      var p = targets.map(function (f) { return f(y); }), pc = p[0], m = [0, 0, 0, 0], i;
      var prod = p.map(function (v) { return v > 0; });
      if (scheme === "count") {
        for (i = 0; i < 4; i++) m[i] = 0.25;
      } else if (scheme === "z") {
        var z = prod.filter(Boolean).length;
        for (i = 0; i < 4; i++) m[i] = prod[i] ? 1 / z : 0;
      } else if (scheme === "bal") {
        var s = p.reduce(function (a, b) { return a + b; }, 0);
        for (i = 0; i < 4; i++) m[i] = p[i] / s;
      } else {
        var div = scheme === "def" ? K + 1 : K, mc = scheme === "def" ? 1 : 0;
        for (i = 1; i <= K; i++) {
          m[i] = p[i] / (p[i] + pc / K) / div;
          mc += (pc / K) / (p[i] + pc / K);
        }
        m[0] = mc / div;
      }
      return { m: m, prod: prod, p: p };
    }
    function draw() {
      B.clear(g);
      var i, k, ys = [];
      for (i = 0; i <= NS; i++) ys.push(i / NS);
      // top: the targets
      txt(g, 30, 24, "the targets of the canonical pixel and its three neighbours, over the samples y",
        { "class": "t-m", "font-size": 15 });
      B.svg("rect", { x: X(0.55), y: T0, width: X(1) - X(0.55), height: T1 - T0, "class": "f-w", "fill-opacity": 0.05 }, g);
      txt(g, X(0.775), T0 + 14, "behind neighbour 3's surface", { "class": "t-m", "font-size": 12, "text-anchor": "middle" });
      B.svg("path", { d: "M" + XL + " " + T1 + "H" + XR, "class": "ax", "stroke-width": 1.1 }, g);
      var ky = (T1 - T0 - 10) / 1.4;
      var styles = [["s-g", "none", 2.4, 1], ["s-b", "none", 1.8, 0.9], ["s-b", "7 4", 1.8, 0.9], ["s-b", "2 3", 2.2, 1]];
      targets.forEach(function (f, n) {
        var pts = ys.map(function (y) { return [X(y), T1 - f(y) * ky]; });
        if (n === 3) pts = ys.filter(function (y) { return y < 0.55; }).map(function (y) { return [X(y), T1 - f(y) * ky]; });
        B.svg("path", { d: B.path(pts), "class": styles[n][0] + " nf", "stroke-dasharray": styles[n][1],
          "stroke-width": styles[n][2], opacity: styles[n][3] }, g);
      });
      txt(g, X(0.5), T1 - targets[0](0.5) * ky - 8, "canonical", { "class": "t-g", "font-size": 13, "text-anchor": "middle" });
      txt(g, X(0.24), T1 - targets[1](0.28) * ky - 8, "1", { "class": "t-b", "font-size": 13, "text-anchor": "middle" });
      txt(g, X(0.8), T1 - targets[2](0.75) * ky - 8, "2", { "class": "t-b", "font-size": 13, "text-anchor": "middle" });
      txt(g, X(0.38), T1 - targets[3](0.35) * ky - 8, "3", { "class": "t-b", "font-size": 13, "text-anchor": "middle" });
      // bottom: the stacked weights, neighbours below and the canonical on top
      txt(g, 30, 200, "the weights m at each y, stacked; correct weights fill the stack to one",
        { "class": "t-m", "font-size": 15 });
      var fills = [["f-g", 0.7], ["f-b", 0.55], ["f-b", 0.3], ["f-b", 0.8]], order = [1, 2, 3, 0];
      var base = ys.map(function () { return 0; }), W = ys.map(weights);
      order.forEach(function (n) {
        var upper = [], lower = [];
        for (var j = 0; j <= NS; j++) {
          var w = W[j].prod[n] ? W[j].m[n] : 0;
          lower.push([X(ys[j]), W0 - base[j] * WH]);
          base[j] += w;
          upper.push([X(ys[j]), W0 - base[j] * WH]);
        }
        B.svg("path", { d: B.path(upper.concat(lower.reverse())) + "Z", "class": fills[n][0], "fill-opacity": fills[n][1] }, g);
      });
      if (scheme === "count") {
        var lost = [], low = [];
        for (var j = 0; j <= NS; j++) {
          lost.push([X(ys[j]), W0 - WH]);
          low.push([X(ys[j]), W0 - base[j] * WH]);
        }
        B.svg("path", { d: B.path(lost.concat(low.reverse())) + "Z", "class": "f-w", "fill-opacity": 0.12 }, g);
        txt(g, X(0.775), W0 - WH + 22, "lost: neighbour 3's share, for samples it", { "font-size": 12, "text-anchor": "middle" });
        txt(g, X(0.775), W0 - WH + 37, "could never have produced", { "font-size": 12, "text-anchor": "middle" });
      }
      B.svg("path", { d: "M" + XL + " " + W0 + "H" + XR, "class": "ax", "stroke-width": 1.1 }, g);
      B.svg("path", { d: "M" + XL + " " + (W0 - WH) + "H" + XR, "class": "s-w", "stroke-width": 1, "stroke-dasharray": "4 4" }, g);
      txt(g, XL - 8, W0 + 4, "0", { "class": "t-m", "font-size": 12, "text-anchor": "end" });
      txt(g, XL - 8, W0 - WH + 4, "1", { "class": "t-m", "font-size": 12, "text-anchor": "end" });
      txt(g, XR, W0 + 20, "the sample y", { "class": "t-m", "font-size": 13, "text-anchor": "end" });
      // the cursor
      B.svg("path", { d: "M" + X(y0) + " " + (T0 - 4) + "V" + (W0 + 6), "class": "s-o", "stroke-width": 1.6 }, g);
      var wy = weights(y0), sum = 0, parts = [];
      for (k = 0; k < 4; k++) {
        if (wy.prod[k]) sum += wy.m[k];
        parts.push(label[k] + (wy.prod[k] ? " " + fmt(wy.m[k], 3) : " cannot produce it" + (scheme === "count" ? " (its 0.250 is lost)" : "")));
      }
      var lg = B.svg("g", { "font-size": 12 }, g);
      [[0, "canonical"], [1, "1"], [2, "2"], [3, "3"]].forEach(function (e, n) {
        B.svg("rect", { x: 70 + n * 110, y: 388, width: 14, height: 12, "class": fills[e[0]][0], "fill-opacity": fills[e[0]][1] }, lg);
        txt(lg, 90 + n * 110, 398, e[0] ? "neighbour " + e[1] : "canonical", { "class": "t-m" });
      });
      if (!readout) return;
      var nm = { count: "By count", z: "Z", bal: "Balance heuristic", pair: "Pairwise", def: "Defensive pairwise" }[scheme];
      readout.innerHTML = "<b>" + nm + "</b>, at y = " + fmt(y0) + ": " + parts.join("; ") + ". The weights of the inputs that " +
        "could have produced y sum to <b>" + fmt(sum, 3) + "</b>" + (sum < 0.9995 ? ": the estimate here is " + fmt(sum, 3) +
        " of what it should be." : ", as unbiasedness needs.");
    }
    var bts = { count: byId("mis-count"), z: byId("mis-z"), bal: byId("mis-bal"), pair: byId("mis-pair"), def: byId("mis-def") };
    var all = Object.keys(bts).map(function (k) { return bts[k]; });
    Object.keys(bts).forEach(function (k) {
      bts[k].addEventListener("click", function () { scheme = k; setPressed(all, bts[k]); draw(); });
    });
    B.range(byId("mis-y"), byId("mis-y-o"), function (v) { return "y = " + v.toFixed(2); }, function (v) { y0 = v; draw(); });
  })();
})();
