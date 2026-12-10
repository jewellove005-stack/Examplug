/* ==========================================
   EXAMPLUG — CBT CALCULATOR
   JAMB            -> basic calculator
   WAEC/NECO/other -> scientific calculator
   No eval(): expressions go through a small
   parser. Works with cbt.js unchanged; it
   watches the exam screen and reads the
   selected exam type by itself.
========================================== */

(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);

  /* ---------- MATH ENGINE ---------- */

  const FUNCS = ["asin", "acos", "atan", "sin", "cos", "tan", "log", "ln", "sqrt", "cbrt"];
  const CONSTS = ["pi", "ans", "e"];
  const NAMES = [...FUNCS, ...CONSTS].sort((a, b) => b.length - a.length);

  const fail = (type) => { throw new Error(type); };

  function tokenize(src) {
    const s = src.replace(/\s+/g, "");
    const out = [];
    let i = 0;

    while (i < s.length) {
      const ch = s[i];

      if (/[0-9.]/.test(ch)) {
        let j = i;
        while (j < s.length && /[0-9.]/.test(s[j])) j++;
        const text = s.slice(i, j);
        if ((text.match(/\./g) || []).length > 1 || text === ".") fail("syntax");
        out.push({ t: "num", v: parseFloat(text) });
        i = j;
        continue;
      }

      if (/[a-z]/i.test(ch)) {
        const rest = s.slice(i).toLowerCase();
        const name = NAMES.find((n) => rest.startsWith(n));
        if (!name) fail("syntax");
        out.push({ t: "id", v: name });
        i += name.length;
        continue;
      }

      const map = { "×": "*", "÷": "/", "−": "-", "π": "pi", "√": "sqrt", "∛": "cbrt" };
      if (map[ch]) {
        const m = map[ch];
        out.push(/[a-z]/.test(m) ? { t: "id", v: m } : { t: "op", v: m });
        i++;
        continue;
      }

      if ("+-*/^!%()".includes(ch)) {
        out.push({ t: "op", v: ch });
        i++;
        continue;
      }

      fail("syntax");
    }
    return out;
  }

  function factorial(n) {
    if (!Number.isInteger(n) || n < 0 || n > 170) fail("math");
    let r = 1;
    for (let k = 2; k <= n; k++) r *= k;
    return r;
  }

  function evaluate(src, angle, ansValue) {
    const tk = tokenize(src);
    if (tk.length === 0) return null;

    let p = 0;
    const deg = angle === "DEG";
    const toRad = (x) => (deg ? (x * Math.PI) / 180 : x);
    const fromRad = (x) => (deg ? (x * 180) / Math.PI : x);
    const clean = (v) => (Math.abs(v) < 1e-12 ? 0 : v);
    const isOp = (v) => tk[p] && tk[p].t === "op" && tk[p].v === v;

    const fn = {
      sin: (x) => clean(Math.sin(toRad(x))),
      cos: (x) => clean(Math.cos(toRad(x))),
      tan: (x) => {
        const turns = deg ? (x - 90) / 180 : (x - Math.PI / 2) / Math.PI;
        if (Math.abs(turns - Math.round(turns)) < 1e-12) fail("math");
        return clean(Math.tan(toRad(x)));
      },
      asin: (x) => (Math.abs(x) > 1 ? fail("math") : fromRad(Math.asin(x))),
      acos: (x) => (Math.abs(x) > 1 ? fail("math") : fromRad(Math.acos(x))),
      atan: (x) => fromRad(Math.atan(x)),
      log: (x) => (x <= 0 ? fail("math") : Math.log10(x)),
      ln: (x) => (x <= 0 ? fail("math") : Math.log(x)),
      sqrt: (x) => (x < 0 ? fail("math") : Math.sqrt(x)),
      cbrt: (x) => Math.cbrt(x)
    };

    function expr() {
      let left = term().v;
      while (tk[p] && tk[p].t === "op" && (tk[p].v === "+" || tk[p].v === "-")) {
        const op = tk[p++].v;
        const r = term();
        // "200 + 10%" means 200 + 10% of 200, like a handheld calculator
        const rv = r.pct ? left * r.v : r.v;
        left = op === "+" ? left + rv : left - rv;
      }
      return left;
    }

    function startsOperand(t) {
      return t && (t.t === "num" || t.t === "id" || (t.t === "op" && t.v === "("));
    }

    function term() {
      let acc = unary();
      for (;;) {
        const t = tk[p];
        if (t && t.t === "op" && (t.v === "*" || t.v === "/")) {
          p++;
          const r = unary();
          acc = { v: t.v === "*" ? acc.v * r.v : acc.v / r.v, pct: false };
        } else if (startsOperand(t)) {
          const r = unary(); // implicit multiplication: 2π, 3(4+1), 2sin(30)
          acc = { v: acc.v * r.v, pct: false };
        } else break;
      }
      return acc;
    }

    function unary() {
      if (isOp("-")) { p++; return { v: -unary().v, pct: false }; }
      if (isOp("+")) { p++; return unary(); }
      return power();
    }

    function power() {
      const base = postfix();
      if (isOp("^")) {
        p++;
        return { v: Math.pow(base.v, unary().v), pct: false };
      }
      return base;
    }

    function postfix() {
      let v = primary();
      let pct = false;
      while (tk[p] && tk[p].t === "op" && (tk[p].v === "!" || tk[p].v === "%")) {
        if (tk[p++].v === "!") { v = factorial(v); pct = false; }
        else { v = v / 100; pct = true; }
      }
      return { v, pct };
    }

    function primary() {
      const t = tk[p++];
      if (!t) fail("syntax");
      if (t.t === "num") return t.v;

      if (t.t === "op" && t.v === "(") {
        const v = expr();
        if (isOp(")")) p++; // a missing closing bracket is allowed
        return v;
      }

      if (t.t === "id") {
        if (t.v === "pi") return Math.PI;
        if (t.v === "e") return Math.E;
        if (t.v === "ans") return ansValue || 0;

        let arg;
        if (isOp("(")) {
          p++;
          arg = expr();
          if (isOp(")")) p++;
        } else {
          arg = unary().v;
        }
        return fn[t.v](arg);
      }
      return fail("syntax");
    }

    const result = expr();
    if (p < tk.length) fail("syntax");
    if (!Number.isFinite(result)) fail("math");
    return result;
  }

  function format(v) {
    if (!Number.isFinite(v)) fail("math");
    let n = Number(v.toPrecision(12));
    if (Object.is(n, -0)) n = 0;
    return String(n).replace(/e\+?(-?\d+)/, "×10^$1").replace(/-/g, "−");
  }

  /* ---------- KEY LAYOUTS ---------- */

  const K = (l, a, v, o = {}) => ({ l, a, v, ...o });
  const digit = (n) => K(String(n), "digit", String(n));
  const op = (l, c = "op") => K(l, "op", l, { c });

  const LAYOUTS = {
    jamb: {
      cols: 4,
      scientific: false,
      title: "JAMB Calculator",
      label: "JAMB",
      keys: [
        K("MC", "mem", "mc", { c: "fn" }), K("MR", "mem", "mr", { c: "fn" }),
        K("M+", "mem", "m+", { c: "fn" }), K("M−", "mem", "m-", { c: "fn" }),

        K("√", "sqrt", "√", { c: "fn", aria: "Square root" }),
        K("x²", "post", "^2", { c: "fn", aria: "Square" }),
        K("1/x", "post", "^(−1)", { c: "fn", aria: "Reciprocal" }),
        K("±", "sign", null, { c: "fn", aria: "Change sign" }),

        K("C", "clear", null, { c: "danger", aria: "Clear all" }),
        K("⌫", "back", null, { c: "fn", aria: "Delete last" }),
        K("%", "post", "%", { c: "fn", aria: "Percent" }),
        op("÷"),

        digit(7), digit(8), digit(9), op("×"),
        digit(4), digit(5), digit(6), op("−"),
        digit(1), digit(2), digit(3), op("+"),
        K("0", "digit", "0", { span: 2 }), K(".", "digit", "."), K("=", "equals", null, { c: "eq" })
      ]
    },

    sci: {
      cols: 5,
      scientific: true,
      title: "Scientific Calculator",
      label: "Scientific",
      keys: [
        K("INV", "inv", null, { c: "fn", aria: "Inverse functions" }),
        K("DEG", "angle", null, { c: "fn", aria: "Switch between degrees and radians" }),
        K("π", "fn", "π", { c: "fn" }), K("e", "fn", "e", { c: "fn" }),
        K("AC", "clear", null, { c: "danger", aria: "Clear all" }),

        K("sin", "fn", "sin(", { c: "fn", inv: { l: "sin⁻¹", v: "asin(" } }),
        K("cos", "fn", "cos(", { c: "fn", inv: { l: "cos⁻¹", v: "acos(" } }),
        K("tan", "fn", "tan(", { c: "fn", inv: { l: "tan⁻¹", v: "atan(" } }),
        K("(", "fn", "(", { c: "fn" }), K(")", "fn", ")", { c: "fn" }),

        K("log", "fn", "log(", { c: "fn", inv: { l: "10ˣ", v: "10^(" } }),
        K("ln", "fn", "ln(", { c: "fn", inv: { l: "eˣ", v: "e^(" } }),
        K("√", "fn", "√(", { c: "fn", inv: { l: "∛", v: "∛(" }, aria: "Root" }),
        K("x²", "post", "^2", { c: "fn", inv: { l: "x³", v: "^3" }, aria: "Power" }),
        K("xʸ", "op", "^", { c: "fn", aria: "x to the power y" }),

        digit(7), digit(8), digit(9), op("÷"), K("n!", "post", "!", { c: "fn", aria: "Factorial" }),
        digit(4), digit(5), digit(6), op("×"), K("EXP", "exp", "×10^", { c: "fn", aria: "Times ten to the power" }),
        digit(1), digit(2), digit(3), op("−"), K("Ans", "fn", "Ans", { c: "fn", aria: "Previous answer" }),
        K("0", "digit", "0"), K(".", "digit", "."), K("±", "sign", null, { c: "fn", aria: "Change sign" }),
        op("+"), K("⌫", "back", null, { c: "fn", aria: "Delete last" }),

        K("=", "equals", null, { c: "eq", span: 5 })
      ]
    }
  };

  /* WAEC and NECO each get their own calculator. They start from the
     scientific keypad; change the keys or title of either one here
     without touching the other. */
  LAYOUTS.waec = { ...LAYOUTS.sci, title: "WAEC Scientific Calculator", label: "WAEC" };
  LAYOUTS.neco = { ...LAYOUTS.sci, title: "NECO Scientific Calculator", label: "NECO" };

  /* Which calculator goes with which exam (anything else gets "sci") */
  const KIND_BY_EXAM = { JAMB: "jamb", WAEC: "waec", NECO: "neco" };

  /* Calculator opens by itself when the exam starts.
     On phones it is a large bottom sheet, so it starts closed there. */
  const OPEN_ON_MOBILE = false;

  /* ---------- CALCULATOR STATE ---------- */

  let kind = "sci";
  let expr = "";
  let resultText = "";
  let justEvaluated = false;
  let error = false;
  let ans = 0;
  let memory = 0;
  let angle = "DEG";
  let inv = false;

  const OPEN_RE = /\(/g;
  const CLOSE_RE = /\)/g;

  function currentValue() {
    if (justEvaluated) return ans;
    try { return evaluate(expr, angle, ans); } catch { return null; }
  }

  /* Prepare the expression before typing something new */
  function begin(mode) {
    if (error) { clearAll(); return; }
    if (justEvaluated) {
      if (mode === "cont") {
        const s = format(ans);
        expr = /^−|×/.test(s) ? "(" + s + ")" : s;
      } else {
        expr = "";
      }
      justEvaluated = false;
      resultText = "";
    }
  }

  function clearAll() {
    expr = "";
    resultText = "";
    justEvaluated = false;
    error = false;
  }

  function typeDigit(d) {
    begin("new");
    const run = (expr.match(/[0-9.]*$/) || [""])[0];
    if (d === ".") {
      if (run.includes(".")) return;
      if (run === "") d = "0.";
    } else if (run === "0") {
      expr = expr.slice(0, -1);
    }
    if (expr.length < 120) expr += d;
  }

  function typeOp(o) {
    begin("cont");
    if (expr === "") {
      if (o !== "−") expr = "0";
    }
    if (/\($/.test(expr) && o !== "−") return;

    if (/[+−×÷^]$/.test(expr)) {
      if (o === "−" && /[×÷^]$/.test(expr)) expr += o;
      else expr = expr.replace(/[+−×÷^]+$/, "") + o;
    } else if (expr.length < 120) {
      expr += o;
    }
  }

  function typeFn(text) {
    begin("new");
    if (text === ")") {
      const opens = (expr.match(OPEN_RE) || []).length;
      const closes = (expr.match(CLOSE_RE) || []).length;
      if (opens <= closes) return;
    }
    if (expr.length < 120) expr += text;
  }

  function typePost(s) {
    begin("cont");
    if (expr === "" || !/[0-9)πe!%s]$/.test(expr)) return;
    expr += s;
  }

  function typeExp(text) {
    begin("cont");
    if (expr === "" || !/[0-9)πe]$/.test(expr)) return;
    expr += text;
  }

  /* Basic calculators apply √ to the number already on screen */
  function sqrtWrap() {
    if (error) clearAll();
    if (justEvaluated) {
      expr = "√(" + format(ans) + ")";
      justEvaluated = false;
      resultText = "";
      return;
    }
    const m = expr.match(/[0-9.]+$/);
    if (m) expr = expr.slice(0, -m[0].length) + "√(" + m[0] + ")";
    else expr += "√(";
  }

  function toggleSign() {
    if (error) return;
    if (justEvaluated) {
      expr = format(-ans);
      justEvaluated = false;
      resultText = "";
      if (/^−/.test(expr)) expr = "(" + expr + ")";
      return;
    }
    const wrapped = expr.match(/\(−([0-9.]+)\)$/);
    if (wrapped) { expr = expr.slice(0, -wrapped[0].length) + wrapped[1]; return; }
    const m = expr.match(/[0-9.]+$/);
    if (m) expr = expr.slice(0, -m[0].length) + "(−" + m[0] + ")";
    else if (expr === "") expr = "(−";
  }

  function backspace() {
    if (error) { clearAll(); return; }
    justEvaluated = false;
    resultText = "";
    const tokens = /(asin\(|acos\(|atan\(|sin\(|cos\(|tan\(|log\(|ln\(|√\(|∛\(|Ans|×10\^)$/;
    expr = tokens.test(expr) ? expr.replace(tokens, "") : expr.slice(0, -1);
  }

  function equals() {
    if (error || justEvaluated || !expr) return;
    try {
      const v = evaluate(expr, angle, ans);
      if (v === null) return;
      ans = v;
      resultText = format(v);
      justEvaluated = true;
    } catch (e) {
      resultText = e.message === "math" ? "Math error" : "Syntax error";
      error = true;
      justEvaluated = false;
    }
  }

  function memoryAction(v) {
    if (v === "mc") { memory = 0; return; }
    if (v === "mr") {
      begin("new");
      const s = format(memory);
      expr += /^−/.test(s) ? "(" + s + ")" : s;
      return;
    }
    const cur = currentValue();
    if (cur === null) return;
    memory = Number((memory + (v === "m+" ? cur : -cur)).toPrecision(12));
  }

  /* ---------- BUTTON HANDLING ---------- */

  function press(btn) {
    const a = btn.dataset.a;
    const useInv = inv && btn.dataset.lInv;
    const v = useInv ? btn.dataset.vInv : btn.dataset.v;

    switch (a) {
      case "digit": typeDigit(v); break;
      case "op": typeOp(v); break;
      case "fn": typeFn(v); break;
      case "post": typePost(v); break;
      case "exp": typeExp(v); break;
      case "sqrt": sqrtWrap(); break;
      case "sign": toggleSign(); break;
      case "back": backspace(); break;
      case "clear": clearAll(); break;
      case "equals": equals(); break;
      case "mem": memoryAction(v); break;
      case "inv": inv = !inv; updateLabels(); break;
      case "angle": angle = angle === "DEG" ? "RAD" : "DEG"; updateLabels(); break;
    }

    if (useInv) { inv = false; updateLabels(); }
    render();
  }

  function updateLabels() {
    $("calcKeys").querySelectorAll(".calc-key").forEach((b) => {
      if (b.dataset.lInv) b.textContent = inv ? b.dataset.lInv : b.dataset.lMain;
      if (b.dataset.a === "angle") b.textContent = angle;
      if (b.dataset.a === "inv") b.setAttribute("aria-pressed", String(inv));
    });
  }

  function render() {
    const exprEl = $("calcExpr");
    const outEl = $("calcOut");

    exprEl.textContent = expr;
    exprEl.scrollLeft = exprEl.scrollWidth;

    let text = "";
    let preview = false;

    if (error || justEvaluated) {
      text = resultText;
    } else if (expr) {
      try {
        const v = evaluate(expr, angle, ans);
        if (v !== null) { text = format(v); preview = true; }
      } catch { /* incomplete expression: show nothing */ }
    } else {
      text = "0";
    }

    outEl.textContent = text || "\u00A0";
    outEl.classList.toggle("is-preview", preview);
    outEl.classList.toggle("is-error", error);

    $("calcAngle").hidden = !LAYOUTS[kind].scientific;
    $("calcAngle").textContent = angle;
    $("calcMem").hidden = memory === 0;
  }

  /* ---------- BUILD KEYPAD ---------- */

  function buildKeys() {
    const layout = LAYOUTS[kind];
    const host = $("calcKeys");

    host.replaceChildren();
    host.className = `calc-keys calc-keys--${layout.cols}`;

    layout.keys.forEach((def) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "calc-key" + (def.c ? ` calc-key--${def.c}` : "") + (def.span ? ` span-${def.span}` : "");
      b.textContent = def.l;
      b.dataset.a = def.a;
      if (def.v != null) b.dataset.v = def.v;
      if (def.aria) b.setAttribute("aria-label", def.aria);
      if (def.inv) {
        b.dataset.lMain = def.l;
        b.dataset.lInv = def.inv.l;
        b.dataset.vInv = def.inv.v;
      }
      if (def.a === "inv") b.setAttribute("aria-pressed", "false");
      host.appendChild(b);
    });
  }

  function setKind(next) {
    kind = LAYOUTS[next] ? next : "sci";
    clearAll();
    memory = 0;
    ans = 0;
    inv = false;
    angle = "DEG";

    const layout = LAYOUTS[kind];
    const panel = $("calcPanel");

    Object.keys(LAYOUTS).forEach((k) => panel.classList.remove(`calc-panel--${k}`));
    panel.classList.add(`calc-panel--${kind}`);
    panel.setAttribute("aria-label", layout.title);

    $("calcTitle").textContent = layout.title;
    $("calcTypeLabel").textContent = layout.label;

    buildKeys();
    updateLabels();
    render();
  }

  /* ---------- OPEN / CLOSE / DRAG ---------- */

  const isMobile = () => window.matchMedia("(max-width: 680px)").matches;

  /* On phones the calculator is a bottom sheet: add matching space at the
     bottom of the page so it never hides the last answer options. */
  function updateSheetSpace() {
    const panel = $("calcPanel");
    const on = !panel.hidden && isMobile();
    document.body.classList.toggle("calc-sheet-open", on);
    document.documentElement.style.setProperty("--calc-sheet-h", on ? `${panel.offsetHeight}px` : "0px");
  }

  function openPanel() {
    $("calcPanel").hidden = false;
    $("calcToggle").checked = true;
    clampPanel();
  }

  function closePanel() {
    $("calcPanel").hidden = true;
    $("calcToggle").checked = false;
    updateSheetSpace();
  }

  function clampPanel() {
    const panel = $("calcPanel");
    updateSheetSpace();
    if (panel.hidden) return;

    if (isMobile()) {
      ["left", "top", "right", "bottom"].forEach((s) => (panel.style[s] = ""));
      return;
    }
    if (!panel.style.left) return;

    const r = panel.getBoundingClientRect();
    const left = Math.min(Math.max(0, r.left), Math.max(0, window.innerWidth - r.width));
    const top = Math.min(Math.max(0, r.top), Math.max(0, window.innerHeight - 56));
    panel.style.left = left + "px";
    panel.style.top = top + "px";
  }

  function setupDrag() {
    const panel = $("calcPanel");
    const bar = $("calcBar");
    let dragging = false;
    let offX = 0;
    let offY = 0;

    bar.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button") || isMobile()) return;

      const r = panel.getBoundingClientRect();
      offX = e.clientX - r.left;
      offY = e.clientY - r.top;

      panel.style.left = r.left + "px";
      panel.style.top = r.top + "px";
      panel.style.right = "auto";
      panel.style.bottom = "auto";

      dragging = true;
      bar.setPointerCapture(e.pointerId);
      panel.classList.add("is-dragging");
    });

    bar.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const w = panel.offsetWidth;
      panel.style.left = Math.min(Math.max(0, e.clientX - offX), Math.max(0, window.innerWidth - w)) + "px";
      panel.style.top = Math.min(Math.max(0, e.clientY - offY), Math.max(0, window.innerHeight - 56)) + "px";
    });

    const stop = () => { dragging = false; panel.classList.remove("is-dragging"); };
    bar.addEventListener("pointerup", stop);
    bar.addEventListener("pointercancel", stop);

    window.addEventListener("resize", clampPanel);
  }

  /* ---------- INIT ---------- */

  function init() {
    const panel = $("calcPanel");
    const toggle = $("calcToggle");
    const iface = $("examInterface");
    const resultOverlay = $("resultOverlay");

    if (!panel || !toggle) return;

    setKind("sci");
    setupDrag();

    toggle.addEventListener("change", () => (toggle.checked ? openPanel() : closePanel()));

    $("calcClose").addEventListener("click", () => {
      closePanel();
      toggle.focus();
    });

    $("calcKeys").addEventListener("click", (e) => {
      const btn = e.target.closest(".calc-key");
      if (btn) press(btn);
    });

    panel.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { closePanel(); toggle.focus(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target.closest("button") && (e.key === "Enter" || e.key === " ")) return;

      const k = e.key;
      let handled = true;

      if (/^[0-9.]$/.test(k)) typeDigit(k);
      else if (k === "+") typeOp("+");
      else if (k === "-") typeOp("−");
      else if (k === "*") typeOp("×");
      else if (k === "/") typeOp("÷");
      else if (k === "^" && LAYOUTS[kind].scientific) typeOp("^");
      else if (k === "%" || (k === "!" && LAYOUTS[kind].scientific)) typePost(k);
      else if ((k === "(" || k === ")") && LAYOUTS[kind].scientific) typeFn(k);
      else if (k === "Enter" || k === "=") equals();
      else if (k === "Backspace") backspace();
      else if (k === "Delete") clearAll();
      else handled = false;

      if (handled) { e.preventDefault(); render(); }
    });

    /* Follow the exam screen: pick the calculator when the exam starts,
       shut it down when the result appears. */
    if (iface) {
      const syncStart = () => {
        if (iface.hidden) return;
        const type = ($("examTypeSelect") || {}).value;
        setKind(KIND_BY_EXAM[type] || "sci");
        toggle.disabled = false;

        if (isMobile() && !OPEN_ON_MOBILE) closePanel();
        else openPanel();
      };
      new MutationObserver(syncStart).observe(iface, { attributes: true, attributeFilter: ["hidden"] });
    }

    if (resultOverlay) {
      new MutationObserver(() => {
        if (!resultOverlay.hidden) {
          closePanel();
          toggle.disabled = true;
        }
      }).observe(resultOverlay, { attributes: true, attributeFilter: ["hidden"] });
    }

    window.ExamCalculator = { setKind, open: openPanel, close: closePanel };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();