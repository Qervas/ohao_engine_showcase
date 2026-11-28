/* Chapter 15's interactive figures. The decoder follows the published format to the bit (the Direct3D BC6H
   documentation and the Khronos Data Format Specification); the encoder follows Narkowicz's published method, scored
   on the exact decode. Figure 15.5: one region's palette in a chosen mode, against ASTC HDR's and the values' own.
   Figure 15.6: the spread of the blocks of figure 15.8's sky. Figure 15.7: the encoder's steps on one block.
   Figure 15.8: a procedural sky encoded and decoded in the page, through chapter 14's display transform. */
(function () {
  "use strict";

  // ==== the half float ================================================================================================
  var HALF_MAX = 65504, HALF_MAX_BITS = 0x7bff;
  var F32 = new Float32Array(1), U32 = new Uint32Array(F32.buffer);

  // A value's unsigned half pattern, rounded to nearest even. The encoder's input rules: NaN and negatives give 0,
  // anything at or above the largest finite half gives it.
  function halfBits(v) {
    if (!(v > 0)) return 0;
    if (v >= HALF_MAX) return HALF_MAX_BITS;
    if (v < 6.103515625e-5) {                                  // below 2^-14: a subnormal, m 2^-24
      var s = v * 16777216, r = Math.floor(s), fr = s - r;
      if (fr > 0.5 || (fr === 0.5 && (r & 1))) r++;
      return r;
    }
    F32[0] = v;
    var x = U32[0], e = ((x >>> 23) & 0xff) - 112, m = x & 0x7fffff, h = m >>> 13, rem = m & 0x1fff;
    if (rem > 0x1000 || (rem === 0x1000 && (h & 1))) h++;
    var bits = (e << 10) + h;                                  // a carry out of the mantissa moves the exponent on
    return bits > HALF_MAX_BITS ? HALF_MAX_BITS : bits;
  }
  function halfValue(h) {
    var e = h >> 10, m = h & 1023;
    return e === 0 ? m * 5.9604644775390625e-8 : Math.pow(2, e - 15) * (1 + m / 1024);
  }
  function lg(v) { return Math.log2(Math.max(v, 5.9604644775390625e-8)); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  // ==== the decoder (Direct3D's BC6H documentation; Khronos Data Format Specification 1.3.1, section 20.2) ============
  var W3 = [0, 9, 18, 27, 37, 46, 55, 64];
  var W4 = [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64];
  var SHAPES = ["0011001100110011", "0001000100010001", "0111011101110111", "0001001100110111", "0000000100010011",
    "0011011101111111", "0001001101111111", "0000000100110111", "0000000000010011", "0011011111111111",
    "0000000101111111", "0000000000010111", "0001011111111111", "0000000011111111", "0000111111111111",
    "0000000000001111", "0000100011101111", "0111000100000000", "0000000010001110", "0111001100010000",
    "0011000100000000", "0000100011001110", "0000000010001100", "0111001100110001", "0011000100010000",
    "0000100010001100", "0110011001100110", "0011011001101100", "0001011111101000", "0000111111110000",
    "0111000110001110", "0011100110011100"].map(function (s) { return s.split("").map(Number); });
  var ANCHOR = [15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15,
    15, 2, 8, 2, 2, 8, 8, 15, 2, 8, 2, 2, 8, 8, 2, 2];
  // Modes as in the Direct3D documentation: regions, base bits p, difference bits (null where endpoints are explicit).
  var MODES = {
    1: { regions: 2, p: 10, d: [5, 5, 5], name: "10.5" }, 2: { regions: 2, p: 7, d: [6, 6, 6], name: "7.6" },
    3: { regions: 2, p: 11, d: [5, 4, 4], name: "11.5/4" }, 4: { regions: 2, p: 11, d: [4, 5, 4], name: "11.5/4" },
    5: { regions: 2, p: 11, d: [4, 4, 5], name: "11.5/4" }, 6: { regions: 2, p: 9, d: [5, 5, 5], name: "9.5" },
    7: { regions: 2, p: 8, d: [6, 5, 5], name: "8.6/5" }, 8: { regions: 2, p: 8, d: [5, 6, 5], name: "8.6/5" },
    9: { regions: 2, p: 8, d: [5, 5, 6], name: "8.6/5" }, 10: { regions: 2, p: 6, d: null, name: "6 bits" },
    11: { regions: 1, p: 10, d: null, name: "10.10" }, 12: { regions: 1, p: 11, d: [9, 9, 9], name: "11.9" },
    13: { regions: 1, p: 12, d: [8, 8, 8], name: "12.8" }, 14: { regions: 1, p: 16, d: [4, 4, 4], name: "16.4" }
  };

  // (15.5): a p-bit endpoint code to sixteen bits. (15.6): the weighted mean. (15.7): into the half's range.
  function unq(c, p) {
    if (p >= 15) return c;
    if (c === 0) return 0;
    if (c === (1 << p) - 1) return 0xffff;
    return ((c << 16) + 0x8000) >> p;
  }
  function lerp6(a, b, w) { return (a * (64 - w) + b * w + 32) >> 6; }
  function fin(c) { return (c * 31) >> 6; }

  // A block is { mode, shape (-1 for one region), e: endpoint codes [[r, g, b], ...] with the differences already
  // added to the base, idx: sixteen indices }. Decoding gives each texel's three half patterns.
  function decodeBlock(blk) {
    var md = MODES[blk.mode], W = md.regions === 1 ? W4 : W3, sh = blk.shape >= 0 ? SHAPES[blk.shape] : null;
    var u = blk.e.map(function (e) { return [unq(e[0], md.p), unq(e[1], md.p), unq(e[2], md.p)]; });
    var out = new Array(16);
    for (var i = 0; i < 16; i++) {
      var r = sh ? sh[i] : 0, a = u[2 * r], b = u[2 * r + 1], w = W[blk.idx[i]];
      out[i] = [fin(lerp6(a[0], b[0], w)), fin(lerp6(a[1], b[1], w)), fin(lerp6(a[2], b[2], w))];
    }
    return out;
  }
  function regionPalette(blk, r) {
    var md = MODES[blk.mode], W = md.regions === 1 ? W4 : W3, out = [];
    var a = blk.e[2 * r].map(function (c) { return unq(c, md.p); }), b = blk.e[2 * r + 1].map(function (c) { return unq(c, md.p); });
    for (var i = 0; i < W.length; i++) out.push([fin(lerp6(a[0], b[0], W[i])), fin(lerp6(a[1], b[1], W[i])), fin(lerp6(a[2], b[2], W[i]))]);
    return out;
  }

  // ==== the encoder (Narkowicz 2015, 2016) ============================================================================
  // His quantisation: the code of the interval a pattern falls in. Mode 14's 16-bit base takes the pattern exactly.
  function quantFloor(h, p) {
    if (p >= 16) return Math.min(65535, Math.ceil(h * 64 / 31));
    return Math.min((1 << p) - 1, Math.floor(h * (1 << p) / 31744));
  }
  var LUMA = [0.299, 0.587, 0.114];                            // Rec. 601's luma weights, as in his score
  function texelErr(x, h) {
    var s = 0;
    for (var c = 0; c < 3; c++) {
      var d = Math.log2((halfValue(h[c]) + 1) / (x[c] + 1));
      s += LUMA[c] * d * d;
    }
    return s;
  }
  function blockErr(tx, blk) {
    var dec = decodeBlock(blk), s = 0;
    for (var i = 0; i < 16; i++) s += texelErr(tx[i], dec[i]);
    return s;
  }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function boxOf(tx, sel) {
    var mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (var i = 0; i < 16; i++) {
      if (sel && !sel(i)) continue;
      for (var c = 0; c < 3; c++) {
        if (tx[i][c] < mn[c]) mn[c] = tx[i][c];
        if (tx[i][c] > mx[c]) mx[c] = tx[i][c];
      }
    }
    return [mn, mx];
  }
  // The line's direction, normalised so its components sum to one (signed: by their absolute values, for the
  // anti-diagonal of figure 15.7). A texel's position on it is its dot product, read as a half's bit pattern.
  function dirOf(a, b, signed) {
    var d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    var s = signed ? Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]) : d[0] + d[1] + d[2];
    return s !== 0 && isFinite(s) ? [d[0] / s, d[1] / s, d[2] / s] : null;
  }
  function posOf(x, dir, signed) {
    var t = dot(x, dir);
    return signed && t < 0 ? -halfBits(-t) : halfBits(t);
  }
  function indexOf(t, p0, p1, n) {
    if (p1 === p0) return 0;
    var r = (t - p0) / (p1 - p0);
    var k = Math.floor(n === 16 ? r * 14.93333 + 0.03333 + 0.5 : r * 6.98182 + 0.00909 + 0.5);
    return k < 0 ? 0 : (k > n - 1 ? n - 1 : k);
  }
  // The inset, in log2(1 + x): each side moves toward the next texel in, by at most a thirty-second of the extent.
  function inset(tx, mn, mx) {
    var rmn = mx.slice(), rmx = mn.slice(), c, i;
    for (i = 0; i < 16; i++) {
      for (c = 0; c < 3; c++) {
        var v = tx[i][c];
        if (v !== mn[c] && v < rmn[c]) rmn[c] = v;
        if (v !== mx[c] && v > rmx[c]) rmx[c] = v;
      }
    }
    for (c = 0; c < 3; c++) {
      var lmn = Math.log2(mn[c] + 1), lmx = Math.log2(mx[c] + 1), ext = (lmx - lmn) / 32;
      lmn += Math.min(Math.log2(rmn[c] + 1) - lmn, ext);
      lmx -= Math.min(lmx - Math.log2(rmx[c] + 1), ext);
      mn[c] = Math.pow(2, lmn) - 1;
      mx[c] = Math.pow(2, lmx) - 1;
    }
  }
  // (15.10) and (15.11): with the indices from the projection, the endpoints of least squared error in the half's bit
  // patterns. The 2x2 matrix depends on the indices alone, so one inverse serves the three channels.
  function refit(tx, sel, n, a, b, lo, hi, signed) {
    var dir = dirOf(a, b, signed);
    if (!dir) return;
    var p0 = posOf(a, dir, signed), p1 = posOf(b, dir, signed);
    var at = [0, 0, 0], bt = [0, 0, 0], ab = 0, aa = 0, bb = 0, c;
    for (var i = 0; i < 16; i++) {
      if (sel && !sel(i)) continue;
      var k = indexOf(posOf(tx[i], dir, signed), p0, p1, n), beta = k / (n - 1), alpha = 1 - beta;
      for (c = 0; c < 3; c++) {
        var h = halfBits(tx[i][c]);
        at[c] += alpha * h;
        bt[c] += beta * h;
      }
      ab += alpha * beta; aa += alpha * alpha; bb += beta * beta;
    }
    var det = aa * bb - ab * ab;
    if (!(Math.abs(det) > 1e-5)) return;                       // every texel took one index: keep the box
    for (c = 0; c < 3; c++) {
      var na = halfValue(Math.floor(clamp((at[c] * bb - bt[c] * ab) / det, 0, HALF_MAX_BITS)));
      var nb = halfValue(Math.floor(clamp((bt[c] * aa - at[c] * ab) / det, 0, HALF_MAX_BITS)));
      if (lo) { na = clamp(na, lo[c], hi[c]); nb = clamp(nb, lo[c], hi[c]); }
      a[c] = na; b[c] = nb;
    }
  }
  // Mode 11 from float endpoints: order them for the anchor, index the texels, quantise, score on the exact decode.
  function finishOne(tx, a, b, signed) {
    var dir = dirOf(a, b, signed) || [1 / 3, 1 / 3, 1 / 3];
    var p0 = posOf(a, dir, signed), p1 = posOf(b, dir, signed), t;
    if (indexOf(posOf(tx[0], dir, signed), p0, p1, 16) > 7) {
      t = a; a = b; b = t; t = p0; p0 = p1; p1 = t;
    }
    var idx = [];
    for (var i = 0; i < 16; i++) idx.push(indexOf(posOf(tx[i], dir, signed), p0, p1, 16));
    idx[0] = Math.min(idx[0], 7);                              // the anchor's top bit is not stored
    var blk = { mode: 11, shape: -1, idx: idx, fa: a.slice(), fb: b.slice(),
      e: [a.map(function (v) { return quantFloor(halfBits(v), 10); }), b.map(function (v) { return quantFloor(halfBits(v), 10); })] };
    blk.err = blockErr(tx, blk);
    return blk;
  }
  // The single-region fit in its three stages (box, inset, least squares), each finished as a block. flip marks the
  // channels whose endpoints are exchanged, to follow the box's other diagonal; Narkowicz's encoder never flips.
  function fitOne(tx, flip, all) {
    var box = boxOf(tx), lo = box[0], hi = box[1], signed = !!(flip && (flip[0] || flip[1] || flip[2]));
    function ends(mn, mx) {
      var a = [], b = [];
      for (var c = 0; c < 3; c++) {
        a[c] = flip && flip[c] ? mx[c] : mn[c];
        b[c] = flip && flip[c] ? mn[c] : mx[c];
      }
      return [a, b];
    }
    var imn = lo.slice(), imx = hi.slice();
    inset(tx, imn, imx);
    var s2 = ends(imn, imx), s3 = [s2[0].slice(), s2[1].slice()];
    refit(tx, null, 16, s3[0], s3[1], lo, hi, signed);
    if (!all) return finishOne(tx, s3[0], s3[1], signed);
    var s1 = ends(lo, hi);
    return [s1, s2, s3].map(function (s) {
      var blk = finishOne(tx, s[0].slice(), s[1].slice(), signed);
      blk.raw = s;
      return blk;
    });
  }
  // Modes 12 to 14, which Narkowicz's presets do not try: mode 11's float endpoints and indices, a finer base and a
  // difference clamped to its reach.
  function encodeFine(tx, one, mode) {
    var md = MODES[mode], lim = 1 << (md.d[0] - 1);
    var q0 = one.fa.map(function (v) { return quantFloor(halfBits(v), md.p); });
    var q1 = one.fb.map(function (v, c) { return q0[c] + clamp(quantFloor(halfBits(v), md.p) - q0[c], -lim, lim - 1); });
    var blk = { mode: mode, shape: -1, e: [q0, q1], idx: one.idx.slice() };
    blk.err = blockErr(tx, blk);
    return blk;
  }
  // The partition test: each region's squared distance from the line through its box's corners, in linear RGB.
  function shapeScore(tx, s) {
    var sh = SHAPES[s], score = 0;
    for (var r = 0; r < 2; r++) {
      var box = boxOf(tx, regionSel(sh, r)), mn = box[0], d = [box[1][0] - mn[0], box[1][1] - mn[1], box[1][2] - mn[2]];
      var len = Math.sqrt(dot(d, d));
      if (len > 0) d = [d[0] / len, d[1] / len, d[2] / len];
      for (var i = 0; i < 16; i++) {
        if (sh[i] !== r) continue;
        var w = [tx[i][0] - mn[0], tx[i][1] - mn[1], tx[i][2] - mn[2]], t = len > 0 ? dot(w, d) : 0;
        var x = [w[0] - t * d[0], w[1] - t * d[1], w[2] - t * d[2]];
        score += dot(x, x);
      }
    }
    return score;
  }
  function regionSel(sh, r) { return function (i) { return sh[i] === r; }; }
  // The chosen shape in modes 2 and 6: per region a box and a least-squares fit (no inset), the anchors' order fixed
  // before the endpoints are quantised, the differences clamped to what their bits hold, the better mode kept.
  function encodeTwo(tx, s) {
    var sh = SHAPES[s], anchor = ANCHOR[s], ends = [], dirs = [], pos = [];
    for (var r = 0; r < 2; r++) {
      var sel = regionSel(sh, r), box = boxOf(tx, sel), a = box[0].slice(), b = box[1].slice();
      refit(tx, sel, 8, a, b, null, null, false);
      var dir = dirOf(a, b, false) || [1 / 3, 1 / 3, 1 / 3], p0 = posOf(a, dir), p1 = posOf(b, dir), t;
      if (indexOf(posOf(tx[r ? anchor : 0], dir), p0, p1, 8) > 3) {
        t = a; a = b; b = t; t = p0; p0 = p1; p1 = t;
      }
      ends.push(a, b); dirs.push(dir); pos.push([p0, p1]);
    }
    var idx = [];
    for (var i = 0; i < 16; i++) idx.push(indexOf(posOf(tx[i], dirs[sh[i]]), pos[sh[i]][0], pos[sh[i]][1], 8));
    idx[0] = Math.min(idx[0], 3);
    idx[anchor] = Math.min(idx[anchor], 3);
    var best = null;
    [[2, 7, 31], [6, 9, 15]].forEach(function (m) {
      var q = ends.map(function (v) { return v.map(function (x) { return quantFloor(halfBits(x), m[1]); }); });
      var e = [q[0]];
      for (var k = 1; k < 4; k++) e.push(q[k].map(function (x, c) { return q[0][c] + clamp(x - q[0][c], -m[2], m[2]); }));
      var blk = { mode: m[0], shape: s, e: e, idx: idx };
      blk.err = blockErr(tx, blk);
      if (!best || blk.err < best.err) best = blk;
    });
    return best;
  }
  function encodeBlock(tx, opt) {
    var one = fitOne(tx, null, false), best = one;
    if (opt.fine) {
      [12, 13, 14].forEach(function (m) {
        var b = encodeFine(tx, one, m);
        if (b.err < best.err) best = b;
      });
    }
    if (opt.quality) {
      var bs = 0, bsc = Infinity;
      for (var s = 0; s < 32; s++) {
        var sc = shapeScore(tx, s);
        if (sc < bsc) { bsc = sc; bs = s; }
      }
      var two = encodeTwo(tx, bs);
      if (two.err < best.err) best = two;
    }
    return best;
  }

  // ==== a procedural sky: the sun some fifteen stops above the clouds, a building, a red beacon ======================
  var SW = 256, SH = 128;
  function hash(i, j, k) {
    var h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function vnoise(x, y, k) {
    var i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    var a = hash(i, j, k), b = hash(i + 1, j, k), c = hash(i, j + 1, k), d = hash(i + 1, j + 1, k);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }
  function fbm(x, y, k) {
    var s = 0, amp = 0.5, fq = 1;
    for (var o = 0; o < 5; o++) { s += amp * vnoise(x * fq, y * fq, k + o); fq *= 2; amp *= 0.5; }
    return s / 0.96875;
  }
  function smooth(e0, e1, x) { var t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function makeSky() {
    var out = new Float32Array(SW * SH * 3), SUNX = 176.5, SUNY = 40.5;
    var zen = [0.07, 0.16, 0.46], hor = [0.95, 0.9, 0.82];
    for (var y = 0; y < SH; y++) {
      for (var x = 0; x < SW; x++) {
        var px = x + 0.5, py = y + 0.5, col;
        var horizon = 86 - 7 * fbm(px / 40, 3.5, 11) - 3 * Math.sin(px / 23 + 1.2);
        if (py < horizon) {
          var t = Math.pow(clamp(py / horizon, 0, 1), 1.7);
          col = mix(zen, hor, t);
          var dx = px - SUNX, dy = py - SUNY, dist = Math.sqrt(dx * dx + dy * dy);
          var glow = 2.4 * Math.exp(-dist / 4.5) + 0.7 * Math.exp(-dist / 24);
          col = [col[0] + 1.0 * glow, col[1] + 0.82 * glow, col[2] + 0.56 * glow];
          // clouds: a band of noise, lit on the side that faces the sun
          var band = smooth(10, 26, py) * (1 - smooth(48, 66, py));
          var n = fbm(px / 34, py / 13, 7) * band;
          var dens = smooth(0.36, 0.5, n);
          if (dens > 0) {
            var ux = -dx / (dist + 1e-6), uy = -dy / (dist + 1e-6);
            var n2 = fbm((px - 2.5 * ux) / 34, (py - 2.5 * uy) / 13, 7) * band;
            var lit = clamp(0.45 + (n - n2) * 9, 0, 1);
            var bright = 1 + 2.6 * Math.exp(-dist / 28);
            var cloud = mix([0.34, 0.37, 0.45], [2.7 * bright, 2.5 * bright, 2.2 * bright], lit);
            col = mix(col, cloud, dens);
          }
          var cov = clamp(2.9 - dist, 0, 1);                   // the sun's disc, its rim covered in part
          if (cov > 0) col = mix(col, [32000, 30000, 27000], cov);
        } else {
          var g = 0.55 + 0.9 * fbm(px / 5, py / 4, 3);
          col = [0.03 * g, 0.036 * g, 0.026 * g];
        }
        // a building with lit windows, an antenna and its red beacon
        if (px >= 16 && px < 76 && py >= 46) {
          var f = 0.8 + 0.4 * hash(x, y, 5);
          col = [0.011 * f, 0.010 * f, 0.009 * f];
          var wx = (x - 19) % 6, wy = (y - 50) % 7, ci = Math.floor((x - 19) / 6), cj = Math.floor((y - 50) / 7);
          if (x >= 19 && x < 73 && y >= 50 && wx < 3 && wy < 4 && hash(ci, cj, 9) > 0.45) {
            var k2 = 0.6 + 0.9 * hash(ci, cj, 4);
            col = [2.4 * k2, 1.35 * k2, 0.5 * k2];
          }
        }
        if (px >= 47 && px < 49 && py >= 28 && py < 46) col = [0.02, 0.019, 0.018];
        var bx = px - 48, by = py - 27;
        if (bx * bx + by * by < 3.2) col = [4.2, 0.24, 0.16];
        var o = (y * SW + x) * 3;
        out[o] = halfValue(halfBits(col[0]));                  // the source is half floats
        out[o + 1] = halfValue(halfBits(col[1]));
        out[o + 2] = halfValue(halfBits(col[2]));
      }
    }
    return out;
  }
  function blockTexels(img, bx, by) {
    var tx = [];
    for (var j = 0; j < 4; j++) {
      for (var i = 0; i < 4; i++) {
        var o = ((by * 4 + j) * SW + bx * 4 + i) * 3;
        tx.push([img[o], img[o + 1], img[o + 2]]);
      }
    }
    return tx;
  }

  var core = { halfBits: halfBits, halfValue: halfValue, unq: unq, fin: fin, lerp6: lerp6, decodeBlock: decodeBlock,
    encodeBlock: encodeBlock, fitOne: fitOne, makeSky: makeSky, blockTexels: blockTexels, MODES: MODES,
    SHAPES: SHAPES, ANCHOR: ANCHOR, SW: SW, SH: SH };
  if (typeof module === "object" && module.exports) module.exports = core;
  if (typeof document === "undefined" || !window.Book) return;
  var B = window.Book;

  // ==== chapter 14's display transform: GT7's operator (Yasutomi, Suzuki and Uchimura 2025) and the sRGB encode ======
  var P = 2.5, ALPHA = 0.25, MID = 0.538, LIN = 0.444, TOE = 1.28, BLEND = 0.6, F0 = 0.98, F1 = 1.16;
  var K = (LIN - 1) / (ALPHA - 1), KA = P * LIN + P * K, KB = -P * K * Math.exp(LIN / K), KC = -1 / (K * P);
  function curve(x) {
    if (x < 0) return 0;
    if (x >= LIN * P) return KA + KB * Math.exp(x * KC);
    var w = smooth(0, MID, x);
    return (1 - w) * MID * Math.pow(x / MID, TOE) + w * x;
  }
  var m1 = 0.1593017578125, m2 = 78.84375, c1 = 0.8359375, c2 = 18.8515625, c3 = 18.6875;
  function pq(v) {
    var y = Math.pow(Math.max(v / 100, 0), m1);
    return Math.pow((c1 + c2 * y) / (1 + c3 * y), m2);
  }
  function pqInv(n) {
    n = clamp(n, 0, 1);
    var p = Math.pow(n, 1 / m2);
    return Math.pow(Math.max(p - c1, 0) / (c2 - c3 * p), 1 / m1) * 100;
  }
  function ictcp(r, g, b) {
    var L = pq((r * 1688 + g * 2146 + b * 262) / 4096);
    var M = pq((r * 683 + g * 2951 + b * 462) / 4096);
    var S = pq((r * 99 + g * 309 + b * 3688) / 4096);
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
  var IPEAK = ictcp(P, P, P)[0];
  function gt7(r, g, b) {
    var x = [Math.max(0.627403896 * r + 0.329283039 * g + 0.043313065 * b, 0) * P,
             Math.max(0.069097289 * r + 0.919540395 * g + 0.011362316 * b, 0) * P,
             Math.max(0.016391439 * r + 0.088013308 * g + 0.895595253 * b, 0) * P];
    var ucs = ictcp(x[0], x[1], x[2]);
    var sk = [curve(x[0]), curve(x[1]), curve(x[2])];
    var chroma = 1 - smooth(F0, F1, ucs[0] / IPEAK);
    var sc = fromIctcp(ictcp(sk[0], sk[1], sk[2])[0], ucs[1] * chroma, ucs[2] * chroma);
    var o = [0, 1, 2].map(function (i) { return Math.min((1 - BLEND) * sk[i] + BLEND * sc[i], P) / P; });
    return [clamp(1.660491 * o[0] - 0.587641 * o[1] - 0.072850 * o[2], 0, 1),
            clamp(-0.124550 * o[0] + 1.132900 * o[1] - 0.008349 * o[2], 0, 1),
            clamp(-0.018151 * o[0] - 0.100579 * o[1] + 1.118730 * o[2], 0, 1)];
  }
  function enc(v) { return v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; }
  function css(rgb, k) {
    var d = gt7(rgb[0] * k, rgb[1] * k, rgb[2] * k);
    return "rgb(" + d.map(function (v) { return Math.round(enc(v) * 255); }).join(",") + ")";
  }
  function fmt(v, n) { return (v < 0 ? "−" : "") + Math.abs(v).toFixed(n === undefined ? 1 : n); }
  function txt(parent, x, y, s, attrs) {
    var a = { x: x, y: y };
    if (attrs) Object.keys(attrs).forEach(function (k) { a[k] = attrs[k]; });
    var t = B.svg("text", a, parent);
    t.textContent = s;
    return t;
  }
  function pressGroup(root, attr, on) {
    var bs = root.querySelectorAll("button[" + attr + "]");
    Array.prototype.forEach.call(bs, function (b) {
      b.addEventListener("click", function () {
        Array.prototype.forEach.call(bs, function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
        on(b.getAttribute(attr));
      });
    });
  }

  // The sky, made once and shared by figures 15.6 and 15.8.
  var SKY = null;
  function sky() { return SKY || (SKY = makeSky()); }

  // ==== figure 15.5: a palette in a chosen mode ======================================================================
  (function () {
    var root = document.getElementById("fig-15-5");
    if (!root) return;
    var svg = root.querySelector("svg");
    var X0 = 50, X1 = 730, LO = -8, HI = 16;
    function sx(st) { return X0 + (st - LO) / (HI - LO) * (X1 - X0); }
    var ROWS = [64, 136, 208], EY0 = 396, EY1 = 326;
    var axis = B.svg("g", {}, svg);
    for (var s = LO; s <= HI; s += 2) {
      B.svg("path", { d: "M" + sx(s) + " 30V230", "class": "grid", "stroke-width": s === 0 ? 1.3 : 0.8 }, axis);
      if (s % 4 === 0) txt(axis, sx(s), 252, s < 0 ? "−" + (-s) : String(s), { "font-size": 14, "text-anchor": "middle", "class": "t-m" });
    }
    B.svg("path", { d: "M" + X0 + " 234H" + X1, "class": "ax", "stroke-width": 1.2 }, axis);
    txt(axis, (X0 + X1) / 2, 272, "log₂ of the value (the largest half is just below 2¹⁶)", { "font-size": 14, "text-anchor": "middle", "class": "lab" });
    var l1 = txt(axis, X0, ROWS[0] - 30, "", { "font-size": 15, "class": "t-b" });
    txt(axis, X0, ROWS[1] - 30, "ASTC HDR: the same endpoints and weights, its three-piece mantissa", { "font-size": 15, "class": "t-g" });
    txt(axis, X0, ROWS[2] - 30, "the same weights applied to the values themselves", { "font-size": 15, "class": "t-m" });
    B.svg("path", { d: "M" + X0 + " " + EY0 + "H" + X1, "class": "ax", "stroke-width": 1.1 }, axis);
    txt(axis, X0, EY1 - 14, "error of a value that takes its nearest entry, stops", { "font-size": 14, "class": "lab" });
    var eTop = txt(axis, X0 - 6, EY1 + 4, "", { "font-size": 12.5, "class": "t-m", "text-anchor": "end" });
    txt(axis, X0 - 6, EY0 + 4, "0", { "font-size": 12.5, "class": "t-m", "text-anchor": "end" });
    B.svg("path", { d: "M" + X0 + " " + EY1 + "H" + X1, "class": "grid", "stroke-width": 0.8 }, axis);
    var dyn = B.svg("g", {}, svg);
    var readout = root.querySelector(".readout");
    var inputs = root.querySelectorAll("input[type=range]"), outs = root.querySelectorAll("output");
    var ea = parseFloat(inputs[0].value), eb = parseFloat(inputs[1].value), mode = 11;

    function astcLns(C) {
      var E = C >> 11, M = C & 0x7ff, Mt = M < 512 ? 3 * M : (M >= 1536 ? 5 * M - 2048 : 4 * M - 512);
      var cf = (E << 10) + (Mt >> 3);
      return cf >= 0x7c00 ? HALF_MAX_BITS : cf;
    }
    function astcCode(h) {                                     // the 12-bit endpoint nearest a half pattern
      var E = h >> 10, fr = (h & 1023) / 1024;
      var x = fr < 0.1875 ? fr / 0.75 : (fr < 0.6875 ? fr + 0.0625 : (fr + 0.25) / 1.25);
      var c0 = Math.round((E * 2048 + x * 2048) / 16), best = c0, bd = Infinity;
      for (var c = c0 - 2; c <= c0 + 2; c++) {
        if (c < 0 || c > 4095) continue;
        var d = Math.abs(astcLns(c << 4) - h);
        if (d < bd) { bd = d; best = c; }
      }
      return best;
    }
    function nearest(h, p) {
      var q = quantFloor(h, p), top = p >= 16 ? 65535 : (1 << p) - 1, best = q, bd = Infinity;
      for (var k = q - 2; k <= q + 2; k++) {
        if (k < 0 || k > top) continue;
        var d = Math.abs(fin(unq(k, p)) - h);
        if (d < bd) { bd = d; best = k; }
      }
      return best;
    }
    function spacing(vals) {
      var v = vals.filter(function (x) { return x > 0; }).sort(function (x, y) { return x - y; });
      var lo = Infinity, hi = 0, first = 0, last = 0;
      for (var i = 1; i < v.length; i++) {
        var d = Math.log2(v[i] / v[i - 1]);
        if (i === 1) first = d;
        last = d;
        if (d > 0) { lo = Math.min(lo, d); hi = Math.max(hi, d); }
      }
      return { lo: lo, hi: hi, first: first, last: last };
    }
    function draw() {
      B.clear(dyn);
      var md = MODES[mode], W = md.regions === 1 ? W4 : W3, p = md.p;
      l1.textContent = "BC6H, mode " + mode + " (" + md.name + "): interpolated in the half's bit pattern";
      var qa = nearest(halfBits(Math.pow(2, ea)), p), qbWant = nearest(halfBits(Math.pow(2, eb)), p), qb = qbWant, out = false;
      if (md.d) {
        var lim = 1 << (md.d[0] - 1);
        if (qb - qa > lim - 1) { qb = qa + lim - 1; out = true; }
        if (qb - qa < -lim) { qb = qa - lim; out = true; }
      }
      var ua = unq(qa, p), ub = unq(qb, p), ha = fin(ua), hb = fin(ub);
      var va = halfValue(ha), vb = halfValue(hb);
      var Ca = astcCode(ha) << 4, Cb = astcCode(hb) << 4;
      var bc = [], as = [], lin = [];
      for (var i = 0; i < W.length; i++) {
        bc.push(halfValue(fin(lerp6(ua, ub, W[i]))));
        as.push(halfValue(astcLns(lerp6(Ca, Cb, W[i]))));
        lin.push(va + (vb - va) * W[i] / 64);
      }
      [bc, as, lin].forEach(function (pal, r) {
        var y = ROWS[r], cls = ["s-b", "s-g", "s-w"][r];
        var xa = sx(lg(va)), xb = sx(lg(vb));
        B.svg("path", { d: "M" + Math.min(xa, xb) + " " + y + "H" + Math.max(xa, xb), "class": r === 2 ? "s-m" : cls, "stroke-width": 1.4, opacity: 0.6 }, dyn);
        pal.forEach(function (v, k) {
          if (!(v > 0)) return;
          B.svg("path", { d: "M" + sx(lg(v)).toFixed(2) + " " + (y - 15) + "V" + (y + 15), "class": cls,
            "stroke-width": k === 0 || k === pal.length - 1 ? 3 : 2, opacity: r === 2 ? 0.75 : 1 }, dyn);
        });
        [va, vb].forEach(function (v, k) {
          B.svg("circle", { cx: sx(lg(v)).toFixed(2), cy: y, r: 6.5, "class": "f-plate " + (k === 1 && out && r === 0 ? "s-r" : "s-w"),
            "stroke-width": k === 1 && out && r === 0 ? 3 : 2 }, dyn);
        });
      });
      if (out) {
        B.svg("circle", { cx: sx(eb).toFixed(2), cy: ROWS[0], r: 5, "class": "nf s-r", "stroke-width": 1.6, "stroke-dasharray": "2 2" }, dyn);
      }
      // the error of a value between the endpoints that takes its nearest entry
      var la = lg(va), lb = lg(vb), lmin = Math.min(la, lb), lmax = Math.max(la, lb), curves = [[], []], emax = [0, 0];
      var logs = [bc, as].map(function (pal) { return pal.filter(function (v) { return v > 0; }).map(Math.log2); });
      for (var k = 0; k <= 400; k++) {
        var l = lmin + (lmax - lmin) * k / 400;
        for (var r = 0; r < 2; r++) {
          var e = Infinity;
          logs[r].forEach(function (x) { e = Math.min(e, Math.abs(l - x)); });
          if (!isFinite(e)) e = 0;
          curves[r].push([sx(l), e]);
          emax[r] = Math.max(emax[r], e);
        }
      }
      var top = [0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5].filter(function (v) { return v >= Math.max(emax[0], emax[1]) * 1.05; })[0] || 5;
      eTop.textContent = String(top);
      curves.forEach(function (c, r) {
        if (lmax - lmin < 1e-9) return;
        B.svg("path", { d: B.path(c.map(function (q) { return [q[0], EY0 - q[1] / top * (EY0 - EY1)]; })),
          "class": (r ? "s-g" : "s-b") + " nf", "stroke-width": r ? 1.6 : 2 }, dyn);
      });
      if (!readout) return;
      if (qa === qb) {
        readout.textContent = "The two endpoints quantise to the same code, so every entry is equal.";
        return;
      }
      var sb = spacing(bc), sa = spacing(as), sl = spacing(lin);
      var head = "Endpoints stored as " + p + "-bit codes " + qa + " and " + qb + ". ";
      if (out) {
        head = "The second endpoint lies " + Math.abs(qbWant - qa) + " codes from the first, beyond what mode " + mode +
          "'s " + md.d[0] + "-bit difference holds (−" + (1 << (md.d[0] - 1)) + " to " + ((1 << (md.d[0] - 1)) - 1) +
          "): it is clamped, ringed in red. ";
      }
      readout.innerHTML = head + "Neighbouring BC6H entries are <b>" + sb.lo.toFixed(2) + " to " + sb.hi.toFixed(2) +
        " stops</b> apart, ASTC HDR's " + sa.lo.toFixed(2) + " to " + sa.hi.toFixed(2) + "; the values' own steps run from <b>" +
        sl.first.toFixed(2) + "</b> stops at the dim end to <b>" + sl.last.toFixed(2) + "</b> at the bright end. The largest error " +
        "of a value that takes its nearest entry is <b>" + emax[0].toFixed(3) + " stops</b> for BC6H and " + emax[1].toFixed(3) + " for ASTC HDR.";
    }
    B.range(inputs[0], outs[0], fmt, function (v) { ea = v; draw(); });
    B.range(inputs[1], outs[1], fmt, function (v) { eb = v; draw(); });
    pressGroup(root, "data-mode", function (m) { mode = parseInt(m, 10); draw(); });
  })();

  // ==== a block in the log R-G plane (figures 15.7 and 15.8) =========================================================
  // tx: the source texels; dec: decoded patterns or null; pal: per region a list of palette patterns; ends: per
  // region [a, b] as patterns; raw: optional continuous endpoints (values) for a stage before quantisation.
  function drawPlane(g, box, d) {
    var pts = [];
    d.tx.forEach(function (t) { pts.push([lg(t[0]), lg(t[1])]); });
    if (d.dec) d.dec.forEach(function (h) { pts.push([lg(halfValue(h[0])), lg(halfValue(h[1]))]); });
    d.lines.forEach(function (ln) { ln.pal.forEach(function (q) { pts.push(q); }); });
    var xmn = Infinity, xmx = -Infinity, ymn = Infinity, ymx = -Infinity;
    pts.forEach(function (q) { xmn = Math.min(xmn, q[0]); xmx = Math.max(xmx, q[0]); ymn = Math.min(ymn, q[1]); ymx = Math.max(ymx, q[1]); });
    var cx = (xmn + xmx) / 2, cy = (ymn + ymx) / 2, span = Math.max(xmx - xmn, ymx - ymn, 0.5) * 1.18 / 2;
    var w = box[2] - box[0], h = box[3] - box[1];
    var sxs = Math.max(span, span * w / h), sys = Math.max(span, span * h / w);
    function X(v) { return box[0] + (v - (cx - sxs)) / (2 * sxs) * w; }
    function Y(v) { return box[3] - (v - (cy - sys)) / (2 * sys) * h; }
    // grid at whole stops
    var step = sxs > 8 ? 4 : (sxs > 4 ? 2 : (sxs > 1.6 ? 1 : (sxs > 0.7 ? 0.5 : (sxs > 0.3 ? 0.25 : 0.1))));
    var gg = B.svg("g", {}, g);
    for (var v = Math.ceil((cx - sxs) / step) * step; v <= cx + sxs; v += step) {
      B.svg("path", { d: "M" + X(v).toFixed(1) + " " + box[1] + "V" + box[3], "class": "grid", "stroke-width": 0.8 }, gg);
      txt(gg, X(v), box[3] + 16, fmt(v, step < 0.5 ? 2 : (step < 1 ? 1 : 0)), { "font-size": 12, "text-anchor": "middle", "class": "t-m" });
    }
    for (v = Math.ceil((cy - sys) / step) * step; v <= cy + sys; v += step) {
      B.svg("path", { d: "M" + box[0] + " " + Y(v).toFixed(1) + "H" + box[2], "class": "grid", "stroke-width": 0.8 }, gg);
      txt(gg, box[0] - 6, Y(v) + 4, fmt(v, step < 0.5 ? 2 : (step < 1 ? 1 : 0)), { "font-size": 12, "text-anchor": "end", "class": "t-m" });
    }
    B.svg("path", { d: "M" + box[0] + " " + box[3] + "H" + box[2] + "M" + box[0] + " " + box[3] + "V" + box[1], "class": "ax", "stroke-width": 1.2 }, gg);
    txt(gg, (box[0] + box[2]) / 2, box[3] + 34, "log₂ red", { "font-size": 13, "text-anchor": "middle", "class": "lab" });
    txt(gg, box[0] - 38, (box[1] + box[3]) / 2, "log₂ green", { "font-size": 13, "text-anchor": "middle", "class": "lab",
      transform: "rotate(-90 " + (box[0] - 38) + " " + (box[1] + box[3]) / 2 + ")" });
    if (d.box) {
      var bx0 = X(lg(d.box[0][0])), bx1 = X(lg(d.box[1][0])), by0 = Y(lg(d.box[1][1])), by1 = Y(lg(d.box[0][1]));
      B.svg("rect", { x: bx0.toFixed(1), y: by0.toFixed(1), width: Math.max(bx1 - bx0, 0.5).toFixed(1), height: Math.max(by1 - by0, 0.5).toFixed(1),
        "class": "nf s-m", "stroke-width": 1.2, "stroke-dasharray": "6 5" }, g);
    }
    if (d.inset) {
      var ix0 = X(lg(d.inset[0][0])), ix1 = X(lg(d.inset[1][0])), iy0 = Y(lg(d.inset[1][1])), iy1 = Y(lg(d.inset[0][1]));
      B.svg("rect", { x: ix0.toFixed(1), y: iy0.toFixed(1), width: Math.max(ix1 - ix0, 0.5).toFixed(1), height: Math.max(iy1 - iy0, 0.5).toFixed(1),
        "class": "nf s-w", "stroke-width": 0.9, "stroke-dasharray": "2 4", opacity: 0.7 }, g);
    }
    // links from each texel to the entry it takes
    if (d.take) {
      var links = "";
      d.tx.forEach(function (t, i) {
        var q = d.take[i];
        links += "M" + X(lg(t[0])).toFixed(1) + " " + Y(lg(t[1])).toFixed(1) + "L" + X(q[0]).toFixed(1) + " " + Y(q[1]).toFixed(1);
      });
      B.svg("path", { d: links, "class": "s-v", "stroke-width": 1.2, opacity: 0.85 }, g);
    }
    d.lines.forEach(function (ln) {
      var a = ln.pal[0], b = ln.pal[ln.pal.length - 1];
      B.svg("path", { d: "M" + X(a[0]).toFixed(1) + " " + Y(a[1]).toFixed(1) + "L" + X(b[0]).toFixed(1) + " " + Y(b[1]).toFixed(1),
        "class": ln.cls, "stroke-width": 2.2, opacity: 0.9 }, g);
      ln.pal.forEach(function (q) {
        B.svg("circle", { cx: X(q[0]).toFixed(1), cy: Y(q[1]).toFixed(1), r: 2.6, "class": ln.fill }, g);
      });
      [a, b].forEach(function (q) {
        B.svg("rect", { x: (X(q[0]) - 5.5).toFixed(1), y: (Y(q[1]) - 5.5).toFixed(1), width: 11, height: 11, "class": ln.fill }, g);
      });
    });
    d.tx.forEach(function (t, i) {
      var reg = d.region ? d.region[i] : 0;
      B.svg("circle", { cx: X(lg(t[0])).toFixed(1), cy: Y(lg(t[1])).toFixed(1), r: 4.6, "class": reg ? "f-p" : "f-w" }, g);
      if (d.anchors && d.anchors.indexOf(i) >= 0) {
        B.svg("circle", { cx: X(lg(t[0])).toFixed(1), cy: Y(lg(t[1])).toFixed(1), r: 8, "class": "nf s-y", "stroke-width": 1.6 }, g);
      }
    });
  }
  function patPt(h) { return [lg(halfValue(h[0])), lg(halfValue(h[1]))]; }
  // The plane's data for an encoded block.
  function planeData(tx, blk) {
    var dec = decodeBlock(blk), md = MODES[blk.mode], lines = [];
    for (var r = 0; r < md.regions; r++) {
      lines.push({ pal: regionPalette(blk, r).map(patPt), cls: r ? "s-p" : "s-b", fill: r ? "f-p" : "f-b" });
    }
    var region = tx.map(function (t, i) { return blk.shape >= 0 ? SHAPES[blk.shape][i] : 0; });
    return { tx: tx, dec: dec, lines: lines, take: dec.map(patPt), region: region,
      anchors: blk.shape >= 0 ? [0, ANCHOR[blk.shape]] : [0] };
  }

  // ==== figure 15.7: the encoder's steps on one block ================================================================
  (function () {
    var root = document.getElementById("fig-15-7");
    if (!root) return;
    var svg = root.querySelector("svg"), g = B.svg("g", {}, svg), readout = root.querySelector(".readout");
    var rng = B.rng(1507);
    function jit(a) { return 1 + (rng() - 0.5) * a; }
    var PRESETS = { sky: [], sun: [], frame: [], edge: [] }, i, u;
    for (i = 0; i < 16; i++) {
      u = ((i % 4) * 0.35 + Math.floor(i / 4)) / 4.2 + (rng() - 0.5) * 0.08;
      PRESETS.sky.push([0.24 * Math.pow(2, 0.55 * u) * jit(0.03), 0.4 * Math.pow(2, 0.48 * u) * jit(0.03), 0.92 * Math.pow(2, 0.32 * u) * jit(0.03)]);
    }
    var sunVals = { 5: [2500, 2350, 2100], 6: [31000, 29000, 26000], 9: [11000, 10300, 9200], 10: [26.0, 23.0, 18.5], 2: [6.2, 5.6, 4.6] };
    for (i = 0; i < 16; i++) {
      PRESETS.sun.push(sunVals[i] ? sunVals[i] : [1.15 * jit(0.25), 1.05 * jit(0.22), 0.88 * jit(0.2)]);
    }
    for (i = 0; i < 16; i++) {
      var dark = (i % 4) < 2;
      PRESETS.frame.push(dark ? [0.03 * jit(0.4), 0.028 * jit(0.4), 0.025 * jit(0.4)] : [0.62 * jit(0.12), 0.78 * jit(0.12), 1.15 * jit(0.12)]);
    }
    for (i = 0; i < 16; i++) {
      var red = (i % 4) + Math.floor(i / 4) < 4;
      PRESETS.edge.push(red ? [2.4 * jit(0.2), 0.16 * jit(0.25), 0.12 * jit(0.25)] : [0.14 * jit(0.25), 1.3 * jit(0.2), 1.5 * jit(0.2)]);
    }
    var preset = "sky", stage = 0, cov = false;
    var STAGES = ["the box's corners", "the inset box", "the least-squares fit", "quantised to 10 bits and decoded"];
    function flipOf(tx) {
      // The covariance test, for the demonstration: exchange the endpoints of each channel that moves against the
      // channel of widest range (van Waveren and Castaño 2007 test the sign of one covariance in two dimensions).
      var L = tx.map(function (t) { return [lg(t[0]), lg(t[1]), lg(t[2])]; }), mean = [0, 0, 0], c, k;
      L.forEach(function (l) { for (c = 0; c < 3; c++) mean[c] += l[c] / 16; });
      var range = [0, 1, 2].map(function (c) {
        var a = Infinity, b = -Infinity;
        L.forEach(function (l) { a = Math.min(a, l[c]); b = Math.max(b, l[c]); });
        return b - a;
      });
      var main = range.indexOf(Math.max.apply(null, range)), flip = [false, false, false];
      for (c = 0; c < 3; c++) {
        if (c === main) continue;
        var s = 0;
        for (k = 0; k < 16; k++) s += (L[k][c] - mean[c]) * (L[k][main] - mean[main]);
        flip[c] = s < 0;
      }
      return flip;
    }
    function draw() {
      B.clear(g);
      var tx = PRESETS[preset], flip = cov ? flipOf(tx) : null, st = fitOne(tx, flip, true);
      var box = boxOf(tx), ins = [box[0].slice(), box[1].slice()];
      inset(tx, ins[0], ins[1]);
      var d, blk = st[Math.min(stage, 2)];
      if (stage < 3) {
        // the continuous palette of the stage's endpoints, before they are quantised
        var a = blk.raw[0].map(halfBits), b = blk.raw[1].map(halfBits), pal = [];
        for (var k = 0; k < 16; k++) {
          var t = W4[k] / 64;
          pal.push([lg(halfValue(Math.round(a[0] + (b[0] - a[0]) * t))), lg(halfValue(Math.round(a[1] + (b[1] - a[1]) * t)))]);
        }
        var dir = dirOf(blk.raw[0], blk.raw[1], !!flip) || [1 / 3, 1 / 3, 1 / 3];
        var p0 = posOf(blk.raw[0], dir, !!flip), p1 = posOf(blk.raw[1], dir, !!flip);
        var take = tx.map(function (x) { return pal[indexOf(posOf(x, dir, !!flip), p0, p1, 16)]; });
        d = { tx: tx, lines: [{ pal: pal, cls: "s-b", fill: "f-b" }], take: take, anchors: [0] };
      } else {
        d = planeData(tx, blk);
      }
      d.box = box;
      if (stage >= 1) d.inset = ins;
      drawPlane(g, [92, 26, 520, 300], d);
      if (readout) {
        var rms = function (b) { return Math.sqrt(b.err / 16).toFixed(4); };
        readout.innerHTML = "Endpoints: <b>" + STAGES[stage] + "</b>. The block's RMS error by (15.12), in stops, each stage " +
          "quantised and decoded exactly: box <b>" + rms(st[0]) + "</b>, inset <b>" + rms(st[1]) + "</b>, least squares <b>" +
          rms(st[2]) + "</b>" + (flip && (flip[0] || flip[1] || flip[2]) ? ", along one of the box's other diagonals." : ".");
      }
    }
    pressGroup(root, "data-preset", function (p) { preset = p; draw(); });
    pressGroup(root, "data-stage", function (s) { stage = parseInt(s, 10); draw(); });
    var cb = root.querySelector("input[type=checkbox]");
    if (cb) cb.addEventListener("change", function () { cov = cb.checked; draw(); });
    draw();
  })();

  // ==== figure 15.8: the block lab ===================================================================================
  (function () {
    var root = document.getElementById("fig-15-8");
    if (!root) return;
    var src = sky(), dec = new Float32Array(src.length), blocks = new Array(2048);
    var opt = { quality: true, fine: false }, ev = 0, sel = [8, 11];
    var imgs = root.querySelectorAll(".split img"), errC = root.querySelector("canvas.err"), modeC = root.querySelector("canvas.modes");
    var insp = root.querySelector("svg.inspect"), readout = root.querySelector(".readout.sum"), detail = root.querySelector(".readout.detail");
    var work = document.createElement("canvas");
    work.width = SW; work.height = SH;
    var wctx = work.getContext("2d");
    var MODE_CLS = { 11: "--p-blue", 12: "--p-green", 13: "--p-yellow", 14: "--p-orange", 6: "--p-violet", 2: "--p-pink" };
    var cs = getComputedStyle(document.documentElement);
    function colourOf(m) { return (cs.getPropertyValue(MODE_CLS[m]) || "#888").trim(); }

    function encodeAll() {
      for (var by = 0; by < 32; by++) {
        for (var bx = 0; bx < 64; bx++) {
          var tx = blockTexels(src, bx, by), blk = encodeBlock(tx, opt), out = decodeBlock(blk);
          blocks[by * 64 + bx] = blk;
          for (var k = 0; k < 16; k++) {
            var o = ((by * 4 + (k >> 2)) * SW + bx * 4 + (k & 3)) * 3;
            dec[o] = halfValue(out[k][0]); dec[o + 1] = halfValue(out[k][1]); dec[o + 2] = halfValue(out[k][2]);
          }
        }
      }
    }
    function paint(vals, img) {
      var id = wctx.createImageData(SW, SH), d = id.data, k = Math.pow(2, ev);
      for (var p = 0, n = SW * SH; p < n; p++) {
        var c = gt7(vals[3 * p] * k, vals[3 * p + 1] * k, vals[3 * p + 2] * k);
        d[4 * p] = Math.round(enc(c[0]) * 255);
        d[4 * p + 1] = Math.round(enc(c[1]) * 255);
        d[4 * p + 2] = Math.round(enc(c[2]) * 255);
        d[4 * p + 3] = 255;
      }
      wctx.putImageData(id, 0, 0);
      if (img) img.src = work.toDataURL();
    }
    function ramp(t) {                                         // dark plate to violet to orange to pale yellow
      var stops = [[28, 34, 48], [110, 80, 190], [236, 140, 80], [250, 236, 170]];
      t = clamp(t, 0, 1) * 3;
      var i = Math.min(Math.floor(t), 2), f = t - i, a = stops[i], b = stops[i + 1];
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
    }
    function maps() {
      var ectx = errC.getContext("2d"), mctx = modeC.getContext("2d");
      for (var b = 0; b < 2048; b++) {
        var bx = b % 64, by = b >> 6, blk = blocks[b], rms = Math.sqrt(blk.err / 16);
        var t = (Math.log10(Math.max(rms, 1e-3)) + 3) / 2.5, c = ramp(t);
        ectx.fillStyle = "rgb(" + c.map(Math.round).join(",") + ")";
        ectx.fillRect(bx * 4, by * 4, 4, 4);
        mctx.fillStyle = colourOf(blk.mode);
        mctx.fillRect(bx * 4, by * 4, 4, 4);
      }
      [ectx, mctx].forEach(function (c) {
        c.strokeStyle = "#ffffff";
        c.lineWidth = 1;
        c.strokeRect(sel[0] * 4 - 0.5, sel[1] * 4 - 0.5, 5, 5);
      });
    }
    function inspect() {
      B.clear(insp);
      var b = sel[1] * 64 + sel[0], blk = blocks[b], tx = blockTexels(src, sel[0], sel[1]), out = decodeBlock(blk), k = Math.pow(2, ev);
      var CELL = 26, T0 = [24, 54], T1 = [24 + 4 * CELL + 22, 54];
      txt(insp, T0[0], 40, "source", { "font-size": 13, "class": "lab" });
      txt(insp, T1[0], 40, "decoded", { "font-size": 13, "class": "lab" });
      for (var i = 0; i < 16; i++) {
        var x = i & 3, y = i >> 2, v = [halfValue(out[i][0]), halfValue(out[i][1]), halfValue(out[i][2])];
        B.svg("rect", { x: T0[0] + x * CELL, y: T0[1] + y * CELL, width: CELL, height: CELL, fill: css(tx[i], k) }, insp);
        B.svg("rect", { x: T1[0] + x * CELL, y: T1[1] + y * CELL, width: CELL, height: CELL, fill: css(v, k) }, insp);
        if (blk.shape >= 0 && SHAPES[blk.shape][i]) {
          [T0, T1].forEach(function (T) {
            B.svg("circle", { cx: T[0] + x * CELL + 6, cy: T[1] + y * CELL + 6, r: 2.6, "class": "f-p" }, insp);
          });
        }
      }
      var anchors = blk.shape >= 0 ? [0, ANCHOR[blk.shape]] : [0];
      anchors.forEach(function (a) {
        [T0, T1].forEach(function (T) {
          B.svg("rect", { x: T[0] + (a & 3) * CELL + 1.5, y: T[1] + (a >> 2) * CELL + 1.5, width: CELL - 3, height: CELL - 3,
            "class": "nf s-y", "stroke-width": 1.8 }, insp);
        });
      });
      [T0, T1].forEach(function (T) {
        B.svg("rect", { x: T[0], y: T[1], width: 4 * CELL, height: 4 * CELL, "class": "nf s-m", "stroke-width": 1 }, insp);
      });
      var md = MODES[blk.mode];
      var lines = ["mode " + blk.mode + " (" + md.name + ")", blk.shape >= 0 ? "shape " + blk.shape + ", anchors 0 and " + ANCHOR[blk.shape] : "one region, anchor 0",
        "RMS error " + Math.sqrt(blk.err / 16).toFixed(4) + " stops"];
      lines.forEach(function (s, j) { txt(insp, T0[0], 186 + 19 * j, s, { "font-size": 13.5, "class": j ? "t-m" : "" }); });
      drawPlane(B.svg("g", {}, insp), [330, 22, 740, 236], planeData(tx, blk));
      if (detail) {
        detail.textContent = "Block (" + sel[0] + ", " + sel[1] + "): " + lines.join("; ") + ". Endpoint codes " +
          blk.e.map(function (e) { return "(" + e.join(", ") + ")"; }).join(" ") + ".";
      }
    }
    function summary() {
      var tot = 0, count = {};
      blocks.forEach(function (b) { tot += b.err; count[b.mode] = (count[b.mode] || 0) + 1; });
      var keys = Object.keys(count).sort(function (a, b) { return count[b] - count[a]; });
      if (readout) {
        readout.innerHTML = "2,048 blocks, RMS logarithmic error over the image <b>" + Math.sqrt(tot / (2048 * 16)).toFixed(4) +
          "</b> stops. Modes chosen: " + keys.map(function (m) { return "<b>" + m + "</b> × " + count[m]; }).join(", ") + ".";
      }
    }
    var pending = 0;
    function repaint(all) {
      if (pending) return;
      pending = requestAnimationFrame(function () {
        pending = 0;
        if (all) { encodeAll(); maps(); summary(); }
        paint(src, imgs[1]);
        paint(dec, imgs[0]);
        inspect();
      });
    }
    function pick(canvas, e) {
      var r = canvas.getBoundingClientRect();
      var bx = Math.floor((e.clientX - r.left) / r.width * 64), by = Math.floor((e.clientY - r.top) / r.height * 32);
      if (bx < 0 || bx > 63 || by < 0 || by > 31) return;
      sel = [bx, by];
      maps();
      inspect();
    }
    [errC, modeC].forEach(function (c) { c.addEventListener("click", function (e) { pick(c, e); }); });
    var ex = root.querySelector("input.ev"), exo = root.querySelector("output.ev");
    B.range(ex, exo, function (v) { return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1) + " EV"; },
      function (v) { ev = v; repaint(false); });
    pressGroup(root, "data-preset", function (p) { opt.quality = p === "quality"; repaint(true); });
    var fine = root.querySelector("input.fine");
    if (fine) fine.addEventListener("change", function () { opt.fine = fine.checked; repaint(true); });
    encodeAll(); maps(); summary();
  })();

  // ==== figure 15.6: the spread of the sky's blocks under the modes' staircase =======================================
  (function () {
    var root = document.getElementById("fig-15-6");
    if (!root) return;
    var g = root.querySelector("g.hist");
    if (!g) return;
    var x0 = +g.getAttribute("data-x0"), x1 = +g.getAttribute("data-x1"), lmin = +g.getAttribute("data-lmin");
    var lmax = +g.getAttribute("data-lmax"), xany = +g.getAttribute("data-any"), y0 = +g.getAttribute("data-y0"), H = +g.getAttribute("data-h");
    var img = sky(), NB = 26, bins = new Array(NB + 1).fill(0);
    for (var by = 0; by < 32; by++) {
      for (var bx = 0; bx < 64; bx++) {
        var tx = blockTexels(img, bx, by), spread = 0;
        for (var c = 0; c < 3; c++) {
          var a = Infinity, b = -Infinity;
          for (var k = 0; k < 16; k++) { var h = halfBits(tx[k][c]); a = Math.min(a, h); b = Math.max(b, h); }
          spread = Math.max(spread, (b - a) / 1024);
        }
        var l = Math.log10(Math.max(spread, Math.pow(10, lmin)));
        bins[l > lmax ? NB : Math.min(NB - 1, Math.floor((l - lmin) / (lmax - lmin) * NB))]++;
      }
    }
    var top = Math.max.apply(null, bins), bw = (x1 - x0) / NB;
    bins.forEach(function (n, i) {
      if (!n) return;
      var hgt = Math.max(1.5, Math.sqrt(n / top) * H), x = i < NB ? x0 + i * bw : xany - bw / 2;
      B.svg("rect", { x: (x + 0.6).toFixed(1), y: (y0 - hgt).toFixed(1), width: (bw - 1.2).toFixed(1), height: hgt.toFixed(1), "class": "f-m", "fill-opacity": 0.55 }, g);
    });
  })();
})();
