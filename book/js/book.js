/* Drawing Light: the book's shared script. It typesets the mathematics, lists a chapter's sections in the margin,
   and gives the interactive figures a few small helpers (window.Book). Loaded with defer, after KaTeX. */
(function () {
  "use strict";

  // One colour per quantity: \qb{L} sets L in the radiance colour, and so on (book.css, .qb to .qt).
  var macros = {
    "\\qb": "\\htmlClass{qb}{#1}",
    "\\qy": "\\htmlClass{qy}{#1}",
    "\\qg": "\\htmlClass{qg}{#1}",
    "\\qp": "\\htmlClass{qp}{#1}",
    "\\qo": "\\htmlClass{qo}{#1}",
    "\\qv": "\\htmlClass{qv}{#1}",
    "\\qr": "\\htmlClass{qr}{#1}",
    "\\qt": "\\htmlClass{qt}{#1}",
    "\\dd": "\\mathrm{d}",
    "\\wi": "\\qy{\\omega_i}",
    "\\wo": "\\qg{\\omega_o}",
    "\\n": "\\mathbf{n}",
    "\\x": "\\mathbf{x}"
  };

  function typeset() {
    if (typeof window.renderMathInElement !== "function") return;
    window.renderMathInElement(document.body, {
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "\\[", right: "\\]", display: true },
        { left: "\\(", right: "\\)", display: false }
      ],
      macros: macros,
      trust: function (context) { return context.command === "\\htmlClass"; },
      strict: "ignore",
      throwOnError: false,
      ignoredClasses: ["no-math"]
    });
    keepPunctuation();
  }

  // Inline maths is a run of inline blocks, so a line may break between a formula and the comma or full stop after
  // it. Each inline formula is bound to the punctuation that follows it, in a span that does not break.
  function keepPunctuation() {
    var lead = /^[.,;:!?)\]’”]+/;
    Array.prototype.forEach.call(document.querySelectorAll(".katex"), function (k) {
      var p = k.parentNode;
      if (!p || (p.classList && p.classList.contains("katex-display"))) return;
      // auto-render puts each formula in a span of its own; that span is the unit to keep together
      var unit = (p.nodeName === "SPAN" && !p.className && p.childNodes.length === 1) ? p : k;
      var next = unit.nextSibling;
      if (!next || next.nodeType !== 3) return;
      var m = lead.exec(next.nodeValue);
      if (!m) return;
      next.splitText(m[0].length);
      var wrap = document.createElement("span");
      wrap.className = "nobr";
      unit.parentNode.insertBefore(wrap, unit);
      wrap.appendChild(unit);
      wrap.appendChild(next);
    });
  }

  // The chapter's sections, listed in the left margin on wide screens, the one being read marked.
  function sectionList() {
    var page = document.querySelector("main.page");
    if (!page || !page.classList.contains("chapter")) return;
    var heads = Array.prototype.slice.call(page.querySelectorAll("h2[id]"));
    if (heads.length < 2) return;
    var nav = document.createElement("nav");
    nav.className = "onpage";
    nav.setAttribute("aria-label", "Sections of this chapter");
    var list = document.createElement("ol");
    var links = heads.map(function (h) {
      var li = document.createElement("li");
      var a = document.createElement("a");
      a.href = "#" + h.id;
      var sn = h.querySelector(".sn");
      var title = h.textContent;
      if (sn) {
        var num = document.createElement("span");
        num.className = "onpage-n";
        num.textContent = sn.textContent;
        a.appendChild(num);
        title = title.slice(sn.textContent.length);
      }
      a.appendChild(document.createTextNode(title.replace(/\s+/g, " ").trim()));
      li.appendChild(a);
      list.appendChild(li);
      return a;
    });
    nav.appendChild(list);
    document.body.appendChild(nav);
    if (!("IntersectionObserver" in window)) return;
    var current = null;
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) current = e.target;
      });
      links.forEach(function (a, i) {
        a.setAttribute("aria-current", heads[i] === current ? "true" : "false");
      });
    }, { rootMargin: "0px 0px -70% 0px" });
    heads.forEach(function (h) { observer.observe(h); });
  }

  var SVG = "http://www.w3.org/2000/svg";

  window.Book = {
    // An SVG element with attributes, appended to parent when one is given.
    svg: function (tag, attrs, parent) {
      var el = document.createElementNS(SVG, tag);
      if (attrs) Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); });
      if (parent) parent.appendChild(el);
      return el;
    },
    // A polyline's path data from [[x, y], ...].
    path: function (pts) {
      return pts.map(function (p, i) {
        return (i ? "L" : "M") + p[0].toFixed(2) + " " + p[1].toFixed(2);
      }).join("");
    },
    // A small seeded generator (mulberry32), so a figure draws the same picture on every visit.
    rng: function (seed) {
      var a = seed >>> 0;
      return function () {
        a = (a + 0x6d2b79f5) >>> 0;
        var t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
    // Binds a range input to a draw function and an output element showing its value.
    range: function (input, output, format, draw) {
      function update() {
        var v = parseFloat(input.value);
        if (output) output.textContent = format(v);
        draw(v);
      }
      input.addEventListener("input", update);
      update();
    },
    // Empties an SVG group.
    clear: function (g) {
      while (g.firstChild) g.removeChild(g.firstChild);
    }
  };

  // Split views: two renders of one scene, the reader drags the divider (a range input laid over the image, so the
  // keyboard's arrow keys move it too).
  function splits() {
    Array.prototype.forEach.call(document.querySelectorAll(".split"), function (s) {
      var input = s.querySelector("input[type=range]");
      if (!input) return;
      var set = function () { s.style.setProperty("--pos", input.value + "%"); };
      input.addEventListener("input", set);
      set();
    });
  }

  typeset();
  sectionList();
  splits();
})();
