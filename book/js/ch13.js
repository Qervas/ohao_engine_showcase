/* Chapter 13's interactive figures.
   13.1  One pixel through a step: a moving average's noise against its lag.
   13.3  A moving edge accumulated with bilinear or Catmull-Rom history reads: the blur the history compounds.
   13.5  Constraining a history to a neighbourhood's box in a plane of two colour channels: a clamp against three
         clips.
   13.10 Three defences against a stale history (a plain average, variance clipping, a temporal gradient) as the
         noise of one sample grows. */
(function () {
  "use strict";
  if (!window.Book) return;
  var B = window.Book;

  function gaussian(r) {
    return function () {
      var u = Math.max(r(), 1e-12), v = r();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };
  }
  function label(parent, x, y, s, attrs) {
    var a = { x: x, y: y, "font-size": 14, "class": "t-m" };
    if (attrs) Object.keys(attrs).forEach(function (k) { a[k] = attrs[k]; });
    var t = B.svg("text", a, parent);
    t.textContent = s;
    return t;
  }
  function fixed(v, n) {
    var s = v.toFixed(n);
    return /^-0\.0*$/.test(s) ? s.slice(1) : s;
  }

  /* ---- figure 13.1: noise against lag ------------------------------------------------------------------------- */
  (function () {
    var svg = document.getElementById("ema-plot");
    if (!svg) return;
    var alphaIn = document.getElementById("ema-alpha");
    var readout = document.getElementById("ema-readout");
    var N = 120, NOISE = 0.12, UP = 40, DOWN = 85, LO = 0.25, HI = 0.75, LONG = 4000;
    var seed = 7, samples = [], still = [];
    function truth(i) { return i >= UP && i < DOWN ? HI : LO; }
    function makeNoise() {
      var g = gaussian(B.rng(seed * 7919 + 13));
      samples = [];
      still = [];
      for (var i = 0; i < N; i++) samples.push(truth(i) + NOISE * g());
      // A long run of a pixel that holds still, to measure the noise a filter leaves (a short window of a smoothed
      // signal wanders too much to compare with the formula).
      for (var k = 0; k < LONG; k++) still.push(LO + NOISE * g());
    }
    var X0 = 62, X1 = 740, Y0 = 300, Y1 = 50, VMIN = -0.05, VMAX = 1.05;
    function sx(i) { return X0 + (X1 - X0) * i / (N - 1); }
    function sy(v) { return Y0 + (Y1 - Y0) * (Math.max(VMIN, Math.min(VMAX, v)) - VMIN) / (VMAX - VMIN); }
    var frame = B.svg("g", null, svg);
    [0, 0.25, 0.5, 0.75, 1].forEach(function (v) {
      B.svg("path", { d: "M" + X0 + " " + sy(v) + "H" + X1, "class": "grid", "stroke-width": 1 }, frame);
      label(frame, X0 - 8, sy(v) + 5, String(v), { "text-anchor": "end" });
    });
    [0, 20, 40, 60, 80, 100, 119].forEach(function (i) {
      B.svg("path", { d: "M" + sx(i) + " " + Y0 + "v6", "class": "ax", "stroke-width": 1 }, frame);
      label(frame, sx(i), Y0 + 24, String(i), { "text-anchor": "middle" });
    });
    B.svg("path", { d: "M" + X0 + " " + (Y1 - 8) + "V" + Y0 + "H" + (X1 + 6), "class": "ax", "stroke-width": 1.2 }, frame);
    label(frame, X1, Y0 + 46, "frame", { "font-size": 15, "text-anchor": "end" });
    [
      { x: X0 + 4, label: "true value", cls: "s-w", w: 1.6, dash: "5 4" },
      { x: X0 + 140, label: "this frame's sample", dot: true },
      { x: X0 + 320, label: "moving average", cls: "s-b", w: 2.6 }
    ].forEach(function (l) {
      if (l.dot) B.svg("circle", { cx: l.x + 12, cy: 22, r: 3, "class": "f-v" }, frame);
      else {
        var a = { d: "M" + l.x + " 22h24", "class": l.cls + " nf", "stroke-width": l.w };
        if (l.dash) a["stroke-dasharray"] = l.dash;
        B.svg("path", a, frame);
      }
      label(frame, l.x + 30, 27, l.label);
    });
    var dyn = B.svg("g", null, svg);

    // The average starts as a plain mean of the frames so far, (13.7), so it has settled before the step.
    function run(alpha, xs) {
      var h = xs[0], out = [h];
      for (var i = 1; i < xs.length; i++) {
        var a = Math.max(1 / (i + 1), alpha);
        h = a * xs[i] + (1 - a) * h;
        out.push(h);
      }
      return out;
    }
    function steadyError(alpha) {
      var out = run(alpha, still), s = 0, n = 0;
      for (var i = 200; i < out.length; i++) { s += (out[i] - LO) * (out[i] - LO); n++; }
      return Math.sqrt(s / n);
    }
    // Frames, counting the frame of the step, until the average is at least half way to the new value.
    function halfway(out) {
      for (var i = UP; i < DOWN; i++) if (out[i] >= (LO + HI) / 2) return i - UP + 1;
      return null;
    }
    function draw() {
      var alpha = parseFloat(alphaIn.value);
      B.clear(dyn);
      var tp = [];
      for (var i = 0; i < N; i++) tp.push([sx(i), sy(truth(i))]);
      B.svg("path", { d: B.path(tp), "class": "s-w nf", "stroke-width": 1.6, "stroke-dasharray": "5 4", opacity: 0.8 }, dyn);
      for (var k = 0; k < N; k++) B.svg("circle", { cx: sx(k), cy: sy(samples[k]), r: 2.4, "class": "f-v", "fill-opacity": 0.75 }, dyn);
      var out = run(alpha, samples);
      B.svg("path", { d: B.path(out.map(function (v, j) { return [sx(j), sy(v)]; })), "class": "s-b nf", "stroke-width": 2.6 }, dyn);
      var predicted = NOISE * Math.sqrt(alpha / (2 - alpha));
      var half = Math.log(2) / -Math.log(1 - alpha);
      var h = halfway(out);
      var hs = h === null ? "45 frames or more" : h + (h === 1 ? " frame" : " frames");
      // The same count without noise, to set the draw's count beside the half-life of (13.3).
      var clean = [];
      for (var c = 0; c < N; c++) clean.push(truth(c));
      var h0 = halfway(run(alpha, clean));
      var h0s = h0 === null ? "45 or more" : String(h0);
      readout.innerHTML = "A pixel that holds still keeps an error of <b>" + steadyError(alpha).toFixed(3) +
        "</b> over a long run (equation 13.2 predicts " + predicted.toFixed(3) + "; one sample's is " +
        NOISE.toFixed(2) + "). Half of the step at frame 40 had arrived after <b>" + hs +
        "</b> of this noise, counting the frame of the step, and after " + h0s + " without noise; equation 13.3 " +
        "predicts " + half.toFixed(1) + ".";
    }
    makeNoise();
    B.range(alphaIn, document.getElementById("ema-alpha-out"), function (v) { return "α = " + v.toFixed(2); }, draw);
    document.getElementById("ema-reseed").addEventListener("click", function () { seed += 1; makeNoise(); draw(); });
  })();

  /* ---- figure 13.3: the blur a history compounds ------------------------------------------------------------ */
  (function () {
    var svg = document.getElementById("blur-fig");
    if (!svg) return;
    var uIn = document.getElementById("blur-u"), aIn = document.getElementById("blur-alpha");
    var readout = document.getElementById("blur-readout");
    // A long period, so the accumulated kernel's long tails around one edge never reach the next (they are
    // exponential, not Gaussian: a mixture of ever more resamplings).
    var P = 160, BRIGHT = 80, E0 = 10.3, W = 36;

    function mod(i) { return ((i % P) + P) % P; }
    // The share of pixel x, which covers [x, x+1), lit by the periodic bright band [e, e + BRIGHT): a perfectly
    // anti-aliased sample of the moving pattern.
    function coverage(x, e) {
      var s = 0;
      for (var m = -1; m <= 1; m++) {
        var a0 = e + P * m, a1 = a0 + BRIGHT;
        s += Math.max(0, Math.min(x + 1, a1) - Math.max(x, a0));
      }
      return s;
    }
    function catmullRom(t) {
      var t2 = t * t, t3 = t2 * t;
      return [(-t3 + 2 * t2 - t) / 2, (3 * t3 - 5 * t2 + 2) / 2, (-3 * t3 + 4 * t2 + t) / 2, (t3 - t2) / 2];
    }
    // The history read at a fractional position, with two taps (bilinear) or four (Catmull-Rom).
    function read(h, pos, cr) {
      var i0 = Math.floor(pos), t = pos - i0;
      if (!cr) return (1 - t) * h[mod(i0)] + t * h[mod(i0 + 1)];
      var w = catmullRom(t);
      return w[0] * h[mod(i0 - 1)] + w[1] * h[mod(i0)] + w[2] * h[mod(i0 + 1)] + w[3] * h[mod(i0 + 2)];
    }
    // Runs the history to its steady state. The input variance is tracked with the history's own weights: the
    // anti-aliased edge's discrete derivative at phase p has variance p(1 - p), so what the history adds beyond it
    // is the blur of its reads alone.
    function simulate(u, alpha, cr) {
      var frames = Math.min(1500, Math.ceil(Math.log(1e-5) / Math.log(1 - alpha)) + 20);
      var h = new Float64Array(P), nh = new Float64Array(P), e = E0, x;
      for (x = 0; x < P; x++) h[x] = coverage(x, e);
      var ph = e - Math.floor(e), vin = ph * (1 - ph);
      for (var i = 1; i <= frames; i++) {
        e = (E0 + u * i) % P;
        for (x = 0; x < P; x++) nh[x] = alpha * coverage(x, e) + (1 - alpha) * read(h, x - u, cr);
        var tmp = h; h = nh; nh = tmp;
        ph = e - Math.floor(e);
        vin = alpha * ph * (1 - ph) + (1 - alpha) * vin;
      }
      // The rising edge's spread: the second moment of the history's differences around it.
      var b0 = Math.floor(e), s0 = 0, s1 = 0, s2 = 0, b;
      for (b = b0 - W; b <= b0 + W; b++) {
        var d = h[mod(b)] - h[mod(b - 1)];
        s0 += d; s1 += d * b;
      }
      var mean = s1 / s0;
      for (b = b0 - W; b <= b0 + W; b++) {
        var dd = h[mod(b)] - h[mod(b - 1)];
        s2 += dd * (b - mean) * (b - mean);
      }
      return { h: h, e: e, blur: s2 / s0 - vin };
    }
    // The steady response of the history to a pattern of frequency f, for a read that moves it by u.
    function response(f, u, alpha, cr) {
      var i0 = Math.floor(-u), t = -u - i0, taps, w;
      if (cr) { taps = [i0 - 1, i0, i0 + 1, i0 + 2]; w = catmullRom(t); }
      else { taps = [i0, i0 + 1]; w = [1 - t, t]; }
      var re = 0, im = 0;
      for (var k = 0; k < taps.length; k++) {
        var ph = 2 * Math.PI * f * (taps[k] + u);
        re += w[k] * Math.cos(ph);
        im += w[k] * Math.sin(ph);
      }
      var dr = 1 - (1 - alpha) * re, di = -(1 - alpha) * im;
      return alpha / Math.sqrt(dr * dr + di * di);
    }

    var LX0 = 70, LX1 = 350, Y0 = 290, Y1 = 64, RX0 = 440, RX1 = 740, XR = 8;
    function fx(f) { return LX0 + (LX1 - LX0) * f / 0.5; }
    function vy(v) { return Y0 + (Y1 - Y0) * Math.max(-0.08, Math.min(1.08, v)); }
    function rx(x) { return RX0 + (RX1 - RX0) * (x + XR) / (2 * XR); }
    var frame = B.svg("g", null, svg);
    [0, 0.5, 1].forEach(function (v) {
      B.svg("path", { d: "M" + LX0 + " " + vy(v) + "H" + LX1, "class": "grid", "stroke-width": 1 }, frame);
      label(frame, LX0 - 8, vy(v) + 5, String(v), { "text-anchor": "end" });
      B.svg("path", { d: "M" + RX0 + " " + vy(v) + "H" + RX1, "class": "grid", "stroke-width": 1 }, frame);
      label(frame, RX0 - 8, vy(v) + 5, String(v), { "text-anchor": "end" });
    });
    [0, 0.1, 0.2, 0.3, 0.4, 0.5].forEach(function (f) {
      B.svg("path", { d: "M" + fx(f) + " " + Y0 + "v6", "class": "ax", "stroke-width": 1 }, frame);
      label(frame, fx(f), Y0 + 24, String(f), { "text-anchor": "middle" });
    });
    [-8, -4, 0, 4, 8].forEach(function (x) {
      B.svg("path", { d: "M" + rx(x) + " " + Y0 + "v6", "class": "ax", "stroke-width": 1 }, frame);
      label(frame, rx(x), Y0 + 24, String(x), { "text-anchor": "middle" });
    });
    B.svg("path", { d: "M" + LX0 + " " + (Y1 - 8) + "V" + Y0 + "H" + (LX1 + 6), "class": "ax", "stroke-width": 1.2 }, frame);
    B.svg("path", { d: "M" + RX0 + " " + (Y1 - 8) + "V" + Y0 + "H" + (RX1 + 6), "class": "ax", "stroke-width": 1.2 }, frame);
    label(frame, LX1, Y0 + 46, "frequency, cycles a pixel", { "font-size": 15, "text-anchor": "end" });
    label(frame, RX1, Y0 + 46, "pixels from the edge", { "font-size": 15, "text-anchor": "end" });
    label(frame, LX0 - 4, 36, "contrast the history keeps", { "font-size": 15 });
    label(frame, RX0 - 4, 36, "a moving edge, in its own frame", { "font-size": 15 });
    var dyn = B.svg("g", null, svg);

    function draw() {
      var u = parseFloat(uIn.value), alpha = parseFloat(aIn.value);
      B.clear(dyn);
      var bil = [], cr = [];
      for (var f = 0; f <= 0.5 + 1e-9; f += 0.005) {
        bil.push([fx(f), vy(response(f, u, alpha, false))]);
        cr.push([fx(f), vy(response(f, u, alpha, true))]);
      }
      B.svg("path", { d: B.path(bil), "class": "s-b nf", "stroke-width": 2.2, "stroke-dasharray": "6 4", opacity: 0.75 }, dyn);
      B.svg("path", { d: B.path(cr), "class": "s-b nf", "stroke-width": 2.8 }, dyn);
      var qb = response(0.25, u, alpha, false), qc = response(0.25, u, alpha, true);
      B.svg("path", { d: "M" + fx(0.25) + " " + Y0 + "V" + vy(Math.max(qb, qc)), "class": "s-m", "stroke-width": 1, "stroke-dasharray": "2 4" }, dyn);
      B.svg("circle", { cx: fx(0.25), cy: vy(qb), r: 4, "class": "f-w" }, dyn);
      B.svg("circle", { cx: fx(0.25), cy: vy(qc), r: 4, "class": "f-w" }, dyn);
      label(dyn, fx(0.31), vy(response(0.31, u, alpha, true)) - 10, "Catmull–Rom", { "class": "t-b" });
      label(dyn, fx(0.36), vy(response(0.36, u, alpha, false)) + 22, "bilinear", { "class": "t-b", opacity: 0.85 });

      var sb = simulate(u, alpha, false), sc = simulate(u, alpha, true);
      function profile(h, e) {
        var pts = [], b0 = Math.floor(e);
        for (var b = b0 - XR - 1; b <= b0 + XR + 1; b++) {
          var xr = b + 0.5 - e;
          if (xr >= -XR && xr <= XR) pts.push([rx(xr), vy(h ? h[mod(b)] : coverage(mod(b), e))]);
        }
        return pts;
      }
      B.svg("path", { d: B.path(profile(null, sb.e)), "class": "s-w nf", "stroke-width": 1.6, "stroke-dasharray": "5 4", opacity: 0.85 }, dyn);
      B.svg("path", { d: B.path(profile(sb.h, sb.e)), "class": "s-b nf", "stroke-width": 2.2, "stroke-dasharray": "6 4", opacity: 0.75 }, dyn);
      B.svg("path", { d: B.path(profile(sc.h, sc.e)), "class": "s-b nf", "stroke-width": 2.8 }, dyn);
      label(dyn, rx(1.4), vy(0.16), "dashed white: the edge", { "font-size": 13 });
      label(dyn, rx(1.4), vy(0.16) + 17, "as this frame renders it", { "font-size": 13 });

      var uf = u - Math.floor(u);
      var pred = uf * (1 - uf) * (1 - alpha) / alpha;
      readout.innerHTML = "Blur the history adds to the moving edge, measured: bilinear <b>" + fixed(sb.blur, 2) +
        " px²</b> (equation 13.10 predicts " + pred.toFixed(2) + ", a standard deviation of " +
        Math.sqrt(pred).toFixed(2) + " px); Catmull–Rom <b>" + fixed(sc.blur, 2) + " px²</b>. At a quarter of a " +
        "cycle a pixel the history keeps <b>" + Math.round(100 * qb) + "%</b> of the contrast with bilinear reads " +
        "and <b>" + Math.round(100 * qc) + "%</b> with Catmull–Rom.";
    }
    B.range(uIn, document.getElementById("blur-u-out"), function (v) { return v.toFixed(2) + " px"; }, draw);
    B.range(aIn, document.getElementById("blur-alpha-out"), function (v) { return "α = " + v.toFixed(2); }, draw);
  })();

  /* ---- figure 13.5: clamp against clip in a colour plane ------------------------------------------------------ */
  (function () {
    var svg = document.getElementById("clip-fig");
    if (!svg) return;
    var gIn = document.getElementById("clip-gamma"), readout = document.getElementById("clip-readout");
    var presets = {
      edge: (function () {
        // Two colours meet at the pixel: four neighbours on each side and the pixel itself a blend of both, mostly
        // the first.
        var a = [0.28, 0.30], b = [0.72, 0.66], ts = [0, 0.06, 0.03, 0.1, 0.35, 0.92, 0.97, 1, 0.94];
        var off = [0.02, -0.03, 0.035, 0, 0.01, -0.02, 0.03, -0.01, 0.025];
        var nx = -(b[1] - a[1]), ny = b[0] - a[0], nl = Math.sqrt(nx * nx + ny * ny);
        return ts.map(function (t, i) {
          return [a[0] + t * (b[0] - a[0]) + off[i] * nx / nl, a[1] + t * (b[1] - a[1]) + off[i] * ny / nl];
        });
      })(),
      noise: [[-0.08, 0.05], [0.06, 0.09], [0.1, -0.04], [-0.03, -0.1], [0.01, 0.02], [0.09, 0.06], [-0.11, -0.02],
        [0.03, -0.07], [-0.05, 0.1]].map(function (d) { return [0.5 + d[0], 0.5 + d[1]]; }),
      outlier: [[0.37, 0.48], [0.43, 0.42], [0.36, 0.41], [0.44, 0.49], [0.4, 0.45], [0.41, 0.4], [0.35, 0.45],
        [0.45, 0.46], [0.86, 0.3]]
    };
    var CENTRE = 4, RING = 32;
    var state = { preset: "edge", box: "var", ring: false, h: [0.05, 0.75] };
    var PX0 = 56, S = 360, PY0 = 392;
    function px(a) { return PX0 + S * a; }
    function py(b) { return PY0 - S * b; }

    var frame = B.svg("g", null, svg);
    B.svg("rect", { x: PX0, y: PY0 - S, width: S, height: S, "class": "f-w", "fill-opacity": 0.03 }, frame);
    [0.25, 0.5, 0.75].forEach(function (v) {
      B.svg("path", { d: "M" + px(v) + " " + (PY0 - S) + "V" + PY0 + "M" + PX0 + " " + py(v) + "H" + (PX0 + S), "class": "grid", "stroke-width": 1 }, frame);
    });
    B.svg("path", { d: "M" + PX0 + " " + (PY0 - S) + "V" + PY0 + "H" + (PX0 + S), "class": "ax", "stroke-width": 1.2 }, frame);
    label(frame, PX0 + S, PY0 + 22, "first colour channel (Co)", { "text-anchor": "end" });
    label(frame, PX0, PY0 - S - 10, "second colour channel (Cg)");
    // The key.
    var KX = 448;
    function keyRow(y, draw, text) { draw(y); label(frame, KX + 26, y + 5, text, { "font-size": 13.5 }); }
    keyRow(54, function (y) { B.svg("circle", { cx: KX + 8, cy: y, r: 4, "class": "f-v" }, frame); }, "this frame's 3 × 3 colours");
    keyRow(78, function (y) {
      B.svg("circle", { cx: KX + 8, cy: y, r: 4, "class": "f-v" }, frame);
      B.svg("circle", { cx: KX + 8, cy: y, r: 8, "class": "s-v nf", "stroke-width": 1.4 }, frame);
    }, "c: the pixel's own sample");
    keyRow(102, function (y) { B.svg("rect", { x: KX, y: y - 7, width: 16, height: 14, "class": "f-w", "fill-opacity": 0.14 }, frame); }, "their hull: every blend of them");
    keyRow(126, function (y) { B.svg("path", { d: "M" + KX + " " + y + "h18", "class": "s-w", "stroke-width": 1.6 }, frame); }, "the box the history must enter");
    keyRow(150, function (y) { B.svg("circle", { cx: KX + 8, cy: y, r: 8, "class": "s-b nf", "stroke-width": 2.4 }, frame); }, "the history (drag it)");
    var names = ["clamp, channel by channel", "clip toward the average (Karis)", "clip toward c (Salvi)", "clip toward the box's centre (Pedersen)"];
    names.forEach(function (n, i) {
      keyRow(186 + 24 * i, function (y) {
        B.svg("circle", { cx: KX + 8, cy: y, r: 8, "class": "f-b" }, frame);
        label(frame, KX + 8, y + 4, String(i + 1), { "font-size": 11, "text-anchor": "middle", style: "fill:#1c2230", "font-weight": "bold", "class": "" });
      }, n);
    });
    var dyn = B.svg("g", null, svg);
    var handle = B.svg("circle", { r: 15, "class": "f-b", "fill-opacity": 0.001, tabindex: 0, role: "button",
      "aria-label": "The history colour. Drag it, or use the arrow keys to move it.", style: "cursor:grab;touch-action:none" }, svg);

    function stats(pts) {
      var m = [0, 0], q = [0, 0], lo = [1e9, 1e9], hi = [-1e9, -1e9];
      pts.forEach(function (p) {
        for (var k = 0; k < 2; k++) {
          m[k] += p[k] / pts.length; q[k] += p[k] * p[k] / pts.length;
          lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]);
        }
      });
      return { mean: m, sd: [Math.sqrt(Math.max(q[0] - m[0] * m[0], 0)), Math.sqrt(Math.max(q[1] - m[1] * m[1], 0))], lo: lo, hi: hi };
    }
    function box(st, gamma) {
      if (state.box === "mm") return { lo: st.lo.slice(), hi: st.hi.slice() };
      // Salvi's variance box, no larger than the min-max box.
      var lo = [], hi = [];
      for (var k = 0; k < 2; k++) {
        lo.push(Math.max(st.mean[k] - gamma * st.sd[k], st.lo[k]));
        hi.push(Math.min(st.mean[k] + gamma * st.sd[k], st.hi[k]));
      }
      return { lo: lo, hi: hi };
    }
    function inside(p, bx) { return p[0] >= bx.lo[0] && p[0] <= bx.hi[0] && p[1] >= bx.lo[1] && p[1] <= bx.hi[1]; }
    function clamp(p, bx) { return [Math.min(Math.max(p[0], bx.lo[0]), bx.hi[0]), Math.min(Math.max(p[1], bx.lo[1]), bx.hi[1])]; }
    // The largest t <= 1 that puts target + t (h - target) inside the box (13.12).
    function clip(h, target, bx) {
      if (inside(h, bx)) return h.slice();
      var t = 1;
      for (var k = 0; k < 2; k++) {
        var dk = h[k] - target[k];
        if (h[k] > bx.hi[k]) t = Math.min(t, (bx.hi[k] - target[k]) / dk);
        if (h[k] < bx.lo[k]) t = Math.min(t, (bx.lo[k] - target[k]) / dk);
      }
      t = Math.max(0, t);
      return [target[0] + t * (h[0] - target[0]), target[1] + t * (h[1] - target[1])];
    }
    function hull(pts) {
      var p = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
      function cross(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
      var lower = [], upper = [], i;
      for (i = 0; i < p.length; i++) {
        while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p[i]) <= 0) lower.pop();
        lower.push(p[i]);
      }
      for (i = p.length - 1; i >= 0; i--) {
        while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p[i]) <= 0) upper.pop();
        upper.push(p[i]);
      }
      upper.pop(); lower.pop();
      return lower.concat(upper);
    }
    function onCorner(p, bx) {
      var e = 1e-6;
      return (Math.abs(p[0] - bx.lo[0]) < e || Math.abs(p[0] - bx.hi[0]) < e) &&
        (Math.abs(p[1] - bx.lo[1]) < e || Math.abs(p[1] - bx.hi[1]) < e);
    }

    // A ring of histories around the box, each sent into it by the clamp and by the clip toward the average: the
    // clamp collects every history beyond a corner on that corner.
    function drawRing(st, bx) {
      var cx = (bx.lo[0] + bx.hi[0]) / 2, cy = (bx.lo[1] + bx.hi[1]) / 2, n = 0, corners = 0, clipCorners = 0;
      var r = Math.min(0.4, cx - 0.02, 0.98 - cx, cy - 0.02, 0.98 - cy);
      for (var i = 0; i < RING; i++) {
        var a = 2 * Math.PI * (i + 0.5) / RING, h = [cx + r * Math.cos(a), cy + r * Math.sin(a)];
        if (inside(h, bx)) continue;
        n++;
        var cl = clamp(h, bx), ck = clip(h, st.mean, bx);
        if (onCorner(cl, bx)) corners++;
        if (onCorner(ck, bx)) clipCorners++;
        B.svg("path", { d: "M" + px(h[0]) + " " + py(h[1]) + "L" + px(cl[0]) + " " + py(cl[1]), "class": "s-m", "stroke-width": 0.8, opacity: 0.6 }, dyn);
        B.svg("path", { d: "M" + px(h[0]) + " " + py(h[1]) + "L" + px(ck[0]) + " " + py(ck[1]), "class": "s-b", "stroke-width": 0.8, "stroke-dasharray": "2 3", opacity: 0.8 }, dyn);
        B.svg("circle", { cx: px(h[0]), cy: py(h[1]), r: 3.4, "class": "s-b nf", "stroke-width": 1.4 }, dyn);
        B.svg("rect", { x: px(cl[0]) - 3, y: py(cl[1]) - 3, width: 6, height: 6, "class": "f-w", "fill-opacity": 0.8 }, dyn);
        B.svg("circle", { cx: px(ck[0]), cy: py(ck[1]), r: 2.8, "class": "f-b" }, dyn);
      }
      return { n: n, corners: corners, clipCorners: clipCorners };
    }

    function draw() {
      var gamma = parseFloat(gIn.value);
      var pts = presets[state.preset], st = stats(pts), bx = box(st, gamma), hl = hull(pts);
      var c = pts[CENTRE], h = state.h;
      B.clear(dyn);
      B.svg("path", { d: B.path(hl.map(function (p) { return [px(p[0]), py(p[1])]; })) + "Z", "class": "f-w s-w", "fill-opacity": 0.12, "stroke-opacity": 0.35, "stroke-width": 1 }, dyn);
      if (state.box === "var") {
        B.svg("rect", { x: px(st.lo[0]), y: py(st.hi[1]), width: S * (st.hi[0] - st.lo[0]), height: S * (st.hi[1] - st.lo[1]), "class": "s-m nf", "stroke-width": 1.2, "stroke-dasharray": "4 4" }, dyn);
        label(dyn, px(st.hi[0]), py(st.lo[1]) + 18, "min–max box", { "font-size": 12, "text-anchor": "end" });
      }
      B.svg("rect", { x: px(bx.lo[0]), y: py(bx.hi[1]), width: S * (bx.hi[0] - bx.lo[0]), height: S * (bx.hi[1] - bx.lo[1]), "class": "s-w nf", "stroke-width": 1.6 }, dyn);
      pts.forEach(function (p) { B.svg("circle", { cx: px(p[0]), cy: py(p[1]), r: 4.2, "class": "f-v" }, dyn); });
      B.svg("circle", { cx: px(c[0]), cy: py(c[1]), r: 8, "class": "s-v nf", "stroke-width": 1.4 }, dyn);
      label(dyn, px(c[0]) + 10, py(c[1]) + 16, "c", { "class": "m t-v", "font-size": 16 });
      var centre = [(bx.lo[0] + bx.hi[0]) / 2, (bx.lo[1] + bx.hi[1]) / 2];
      B.svg("path", { d: "M" + (px(st.mean[0]) - 5) + " " + py(st.mean[1]) + "h10M" + px(st.mean[0]) + " " + (py(st.mean[1]) - 5) + "v10", "class": "s-w", "stroke-width": 1.6 }, dyn);
      if (state.ring) {
        var rs = drawRing(st, bx);
        handle.setAttribute("cx", -100);
        handle.setAttribute("cy", -100);
        readout.innerHTML = "Of the <b>" + rs.n + "</b> histories on the ring, the clamp (white squares) sends <b>" +
          rs.corners + "</b> to the box's four corners, one colour for each quadrant; the clip toward the average " +
          "(blue dots) sends <b>" + rs.clipCorners + "</b> there, and spreads the rest along the faces.";
        return;
      }
      var results = [clamp(h, bx), clip(h, st.mean, bx), clip(h, clamp(c, bx), bx), clip(h, centre, bx)];
      results.forEach(function (r) {
        B.svg("path", { d: "M" + px(h[0]) + " " + py(h[1]) + "L" + px(r[0]) + " " + py(r[1]), "class": "s-b", "stroke-width": 1, "stroke-dasharray": "3 3", opacity: 0.7 }, dyn);
      });
      // Draw coincident results once, numbered together.
      var drawn = [];
      results.forEach(function (r, i) {
        for (var j = 0; j < drawn.length; j++) {
          if (Math.abs(drawn[j].r[0] - r[0]) + Math.abs(drawn[j].r[1] - r[1]) < 0.004) { drawn[j].n.push(i + 1); return; }
        }
        drawn.push({ r: r, n: [i + 1] });
      });
      // A marker sized to its numbers: a circle for one, a pill for results that coincide.
      drawn.forEach(function (d) {
        var w = 16 + 9 * (d.n.length - 1);
        B.svg("rect", { x: px(d.r[0]) - w / 2, y: py(d.r[1]) - 8, width: w, height: 16, rx: 8, "class": "f-b" }, dyn);
        label(dyn, px(d.r[0]), py(d.r[1]) + 4, d.n.join(" "), { "font-size": 11, "text-anchor": "middle", style: "fill:#1c2230", "font-weight": "bold", "class": "" });
      });
      B.svg("circle", { cx: px(h[0]), cy: py(h[1]), r: 8, "class": "s-b nf", "stroke-width": 2.4 }, dyn);
      handle.setAttribute("cx", px(h[0]));
      handle.setAttribute("cy", py(h[1]));
      svg.appendChild(handle);

      if (inside(h, bx)) {
        readout.innerHTML = "The history lies inside the box, so every method keeps it as it is.";
      } else {
        var where = onCorner(results[0], bx) ?
          "on a <b>corner</b> of the box, where every history beyond that corner lands too" :
          "on a <b>face</b> of the box: only the channel that was out of range changed";
        // A variance box is centred on the average unless the min-max box trims it (one outlier can).
        var centred = Math.abs(centre[0] - st.mean[0]) + Math.abs(centre[1] - st.mean[1]) < 1e-6;
        var same = state.box !== "var" ? "" : centred ?
          "; for this box 4 is the same point as 2, since its centre is the average" :
          "; the min–max box trims this variance box, so its centre is no longer the average and 4 can part from 2";
        readout.innerHTML = "1, the clamp, lands " + where + ". Each clip lands where the line from the history " +
          "to its target crosses the box, a blend of the two: 2 toward the average, 3 toward c, 4 toward the box's " +
          "centre" + same + ".";
      }
    }

    function setPreset(name) {
      state.preset = name;
      ["edge", "noise", "outlier"].forEach(function (n) {
        document.getElementById("clip-" + n).setAttribute("aria-pressed", n === name ? "true" : "false");
      });
      draw();
    }
    function setBox(name) {
      state.box = name;
      document.getElementById("clip-boxmm").setAttribute("aria-pressed", name === "mm" ? "true" : "false");
      document.getElementById("clip-boxvar").setAttribute("aria-pressed", name === "var" ? "true" : "false");
      gIn.disabled = name === "mm";
      draw();
    }
    ["edge", "noise", "outlier"].forEach(function (n) {
      document.getElementById("clip-" + n).addEventListener("click", function () { setPreset(n); });
    });
    document.getElementById("clip-boxmm").addEventListener("click", function () { setBox("mm"); });
    document.getElementById("clip-boxvar").addEventListener("click", function () { setBox("var"); });
    var ringButton = document.getElementById("clip-ring");
    ringButton.addEventListener("click", function () {
      state.ring = !state.ring;
      ringButton.setAttribute("aria-pressed", state.ring ? "true" : "false");
      draw();
    });

    // A pointer's position in the plane's coordinates, unclamped.
    function toPlane(ev) {
      var pt = svg.createSVGPoint();
      pt.x = ev.clientX; pt.y = ev.clientY;
      var m = svg.getScreenCTM();
      if (!m) return null;
      var p = pt.matrixTransform(m.inverse());
      return [(p.x - PX0) / S, (PY0 - p.y) / S];
    }
    function toColour(ev) {
      var c = toPlane(ev);
      return c ? [Math.min(Math.max(c[0], 0), 1), Math.min(Math.max(c[1], 0), 1)] : null;
    }
    var dragging = false;
    handle.addEventListener("pointerdown", function (ev) {
      dragging = true;
      handle.setPointerCapture(ev.pointerId);
      handle.style.cursor = "grabbing";
      ev.preventDefault();
    });
    handle.addEventListener("pointermove", function (ev) {
      if (!dragging) return;
      var c = toColour(ev);
      if (c) { state.h = c; draw(); }
    });
    function stop() { dragging = false; handle.style.cursor = "grab"; }
    handle.addEventListener("pointerup", stop);
    handle.addEventListener("pointercancel", stop);
    // A click in the plane moves the history there.
    svg.addEventListener("click", function (ev) {
      if (ev.target === handle) return;
      var c = toPlane(ev);
      if (!c || c[0] < 0 || c[0] > 1 || c[1] < 0 || c[1] > 1) return;
      state.h = c;
      draw();
    });
    handle.addEventListener("keydown", function (ev) {
      var step = ev.shiftKey ? 0.05 : 0.01, d = null;
      if (ev.key === "ArrowLeft") d = [-step, 0];
      else if (ev.key === "ArrowRight") d = [step, 0];
      else if (ev.key === "ArrowUp") d = [0, step];
      else if (ev.key === "ArrowDown") d = [0, -step];
      if (!d) return;
      ev.preventDefault();
      state.h = [Math.min(Math.max(state.h[0] + d[0], 0), 1), Math.min(Math.max(state.h[1] + d[1], 0), 1)];
      draw();
    });
    B.range(gIn, document.getElementById("clip-gamma-out"), function (v) { return "γ = " + v.toFixed(2); }, draw);
  })();

  /* ---- figure 13.10: three defences against a stale history --------------------------------------------------- */
  (function () {
    var svg = document.getElementById("defence-fig");
    if (!svg) return;
    var nIn = document.getElementById("def-noise"), readout = document.getElementById("def-readout");
    var N = 120, HI = 0.8, LO = 0.1, DOWN = 40, UP = 85, TEX = 0.04, K = 9, RHO = 0.75, ALPHA = 0.1;
    var RUNS = 120, LONG = 3000;
    var seed = 3, sets = [], still = null;
    function truth(i) { return i >= DOWN && i < UP ? LO : HI; }
    // Standard normal draws for one pixel over n frames: its sample, its eight neighbours', the K strata the
    // gradient re-shades, and the fixed texture that tells the neighbours apart. The noise level scales them later,
    // so the slider changes the noise without redrawing it.
    function noiseSet(g, n) {
      var s = { z: new Float64Array(n), zn: new Float64Array(8 * n), gp: new Float64Array(K * n),
        gq: new Float64Array(K * n), tex: [] };
      for (var i = 0; i < n; i++) s.z[i] = g();
      for (i = 0; i < 8 * n; i++) s.zn[i] = g();
      for (i = 0; i < K * n; i++) { s.gp[i] = g(); s.gq[i] = g(); }
      for (i = 0; i < 8; i++) s.tex.push(TEX * g());
      return s;
    }
    function makeNoise() {
      var g = gaussian(B.rng(seed * 104729 + 7));
      sets = [];
      for (var r = 0; r < RUNS; r++) sets.push(noiseSet(g, N));
      still = noiseSet(g, LONG);
    }
    // One pass over a run of frames: a plain average, the same with its history clipped to the 3 x 3
    // neighbourhood's variance box (gamma = 1), and the same with its blend weight set by a temporal gradient.
    // The gradient re-shades K strata with last frame's random numbers: exactly zero where the light held still,
    // correlated by RHO with the previous shading where it changed (13.22 to 13.24).
    function run(noise, n, tr, s) {
      var plain = [], clipped = [], grad = [], lam = [], x0 = [];
      var hp = 0, hc = 0, hg = 0;
      for (var i = 0; i < n; i++) {
        var t = tr(i), x = t + noise * s.z[i];
        var s1 = x, s2 = x * x;
        for (var k = 0; k < 8; k++) {
          var y = t + s.tex[k] + noise * s.zn[8 * i + k];
          s1 += y; s2 += y * y;
        }
        var mu = s1 / 9, sd = Math.sqrt(Math.max(s2 / 9 - mu * mu, 0));
        var l = 0;
        if (i === 0) { hp = hc = hg = x; }
        else {
          hp = ALPHA * x + (1 - ALPHA) * hp;
          hc = ALPHA * x + (1 - ALPHA) * Math.min(Math.max(hc, mu - sd), mu + sd);
          var tp = tr(i - 1);
          if (t !== tp) {
            var d = 0, D = 0;
            for (var j = 0; j < K; j++) {
              var a0 = s.gp[K * i + j], a1 = RHO * a0 + Math.sqrt(1 - RHO * RHO) * s.gq[K * i + j];
              var fp = tp + noise * a0, fn = t + noise * a1;
              d += fn - fp; D += Math.max(fn, fp);
            }
            l = D > 1e-6 ? Math.min(1, Math.abs(d) / D) : 1;
          }
          var a = (1 - l) * ALPHA + l;
          hg = a * x + (1 - a) * hg;
        }
        plain.push(hp); clipped.push(hc); grad.push(hg); lam.push(l); x0.push(x);
      }
      return { plain: plain, clipped: clipped, grad: grad, lam: lam, x: x0 };
    }

    var X0 = 62, X1 = 740, Y0 = 272, Y1 = 52, VMIN = -0.15, VMAX = 1.15, LY0 = 362, LY1 = 318;
    function sx(i) { return X0 + (X1 - X0) * i / (N - 1); }
    function sy(v) { return Y0 + (Y1 - Y0) * (Math.max(VMIN, Math.min(VMAX, v)) - VMIN) / (VMAX - VMIN); }
    var frame = B.svg("g", null, svg);
    [0, 0.25, 0.5, 0.75, 1].forEach(function (v) {
      B.svg("path", { d: "M" + X0 + " " + sy(v) + "H" + X1, "class": "grid", "stroke-width": 1 }, frame);
      label(frame, X0 - 8, sy(v) + 5, String(v), { "text-anchor": "end" });
    });
    B.svg("path", { d: "M" + X0 + " " + (Y1 - 8) + "V" + Y0 + "H" + (X1 + 6), "class": "ax", "stroke-width": 1.2 }, frame);
    B.svg("path", { d: "M" + X0 + " " + LY1 + "V" + LY0 + "H" + (X1 + 6), "class": "ax", "stroke-width": 1.2 }, frame);
    B.svg("path", { d: "M" + X0 + " " + LY1 + "H" + X1, "class": "grid", "stroke-width": 1 }, frame);
    label(frame, X0 - 8, LY1 + 5, "1", { "text-anchor": "end" });
    label(frame, X0 - 8, LY0 + 5, "0", { "text-anchor": "end" });
    label(frame, X0 + 6, LY1 - 8, "relative change λ the gradient measured", { "class": "t-y", "font-size": 13.5 });
    [0, 20, 40, 60, 80, 100, 119].forEach(function (i) {
      B.svg("path", { d: "M" + sx(i) + " " + LY0 + "v6", "class": "ax", "stroke-width": 1 }, frame);
      label(frame, sx(i), LY0 + 22, String(i), { "text-anchor": "middle" });
    });
    label(frame, X1, LY0 + 44, "frame", { "font-size": 15, "text-anchor": "end" });
    [
      { x: X0 + 2, label: "true light", cls: "s-w", w: 1.6, dash: "5 4" },
      { x: X0 + 116, label: "sample", dot: true },
      { x: X0 + 200, label: "plain average", cls: "s-m", w: 2.2 },
      { x: X0 + 340, label: "variance clipping", cls: "s-b", w: 2.4, dash: "7 4" },
      { x: X0 + 500, label: "temporal gradient", cls: "s-b", w: 2.8 }
    ].forEach(function (l) {
      if (l.dot) B.svg("circle", { cx: l.x + 12, cy: 22, r: 3, "class": "f-v" }, frame);
      else {
        var a = { d: "M" + l.x + " 22h24", "class": l.cls + " nf", "stroke-width": l.w };
        if (l.dash) a["stroke-dasharray"] = l.dash;
        B.svg("path", a, frame);
      }
      label(frame, l.x + 30, 27, l.label, { "font-size": 13.5 });
    });
    var dyn = B.svg("g", null, svg);

    // Old light left: the share of the drop not yet followed, averaged over the 20 frames after it.
    function left(o) {
      var s = 0;
      for (var j = DOWN; j < DOWN + 20; j++) s += (o[j] - LO) / (HI - LO);
      return s / 20;
    }
    function rms(o) {
      var s = 0, n = 0;
      for (var j = 200; j < o.length; j++) { s += (o[j] - HI) * (o[j] - HI); n++; }
      return Math.sqrt(s / n).toFixed(3);
    }
    function pct(v) { return Math.round(100 * v) + "%"; }

    function draw() {
      var noise = parseFloat(nIn.value);
      var r = run(noise, N, truth, sets[0]);
      B.clear(dyn);
      var tp = [];
      for (var i = 0; i < N; i++) tp.push([sx(i), sy(truth(i))]);
      B.svg("path", { d: B.path(tp), "class": "s-w nf", "stroke-width": 1.6, "stroke-dasharray": "5 4", opacity: 0.8 }, dyn);
      r.x.forEach(function (v, k) {
        if (v >= VMIN && v <= VMAX) B.svg("circle", { cx: sx(k), cy: sy(v), r: 2.2, "class": "f-v", "fill-opacity": 0.6 }, dyn);
      });
      function pts(o) { return o.map(function (v, j) { return [sx(j), sy(v)]; }); }
      B.svg("path", { d: B.path(pts(r.plain)), "class": "s-m nf", "stroke-width": 2.2 }, dyn);
      B.svg("path", { d: B.path(pts(r.clipped)), "class": "s-b nf", "stroke-width": 2.4, "stroke-dasharray": "7 4", opacity: 0.85 }, dyn);
      B.svg("path", { d: B.path(pts(r.grad)), "class": "s-b nf", "stroke-width": 2.8 }, dyn);
      var bw = (X1 - X0) / (N - 1) * 0.7;
      r.lam.forEach(function (l, j) {
        if (l > 0) B.svg("rect", { x: sx(j) - bw / 2, y: LY0 - (LY0 - LY1) * l, width: bw, height: (LY0 - LY1) * l, "class": "f-y" }, dyn);
      });
      // The lag over many draws of the noise, so one restarted sample does not decide it.
      var lp = 0, lc = 0, lg = 0;
      for (var k = 0; k < RUNS; k++) {
        var rr = k === 0 ? r : run(noise, N, truth, sets[k]);
        lp += left(rr.plain) / RUNS; lc += left(rr.clipped) / RUNS; lg += left(rr.grad) / RUNS;
      }
      var st = run(noise, LONG, function () { return HI; }, still);
      readout.innerHTML = "Old light left over the 20 frames after the drop, averaged over " + RUNS +
        " draws of the noise: plain <b>" + pct(lp) + "</b>, clipped <b>" + pct(lc) + "</b>, gradient <b>" + pct(lg) +
        "</b>. Error of a pixel whose light holds still: plain <b>" + rms(st.plain) + "</b>, clipped <b>" +
        rms(st.clipped) + "</b>, gradient <b>" + rms(st.grad) + "</b>, against one sample's " + noise.toFixed(2) + ".";
    }
    makeNoise();
    B.range(nIn, document.getElementById("def-noise-out"), function (v) {
      return "σ = " + v.toFixed(2) + (v <= 0.06 ? ", like anti-aliasing" : v >= 0.5 ? ", like one ray" : "");
    }, draw);
    document.getElementById("def-reseed").addEventListener("click", function () { seed += 1; makeNoise(); draw(); });
  })();
})();
