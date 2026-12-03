/**
 * Shared formatting and DOM helpers for moltools pages.
 * Calculation lives in calc.js; do not put formula logic here.
 */

export function $(selector, root = document) {
  return root.querySelector(selector);
}

export function $all(selector, root = document) {
  return [...root.querySelectorAll(selector)];
}

export function parseNumber(raw) {
  if (raw == null) return null;
  const s = String(raw).trim().replace(/,/g, "");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

export function formatNum(value, { sig = 4, maxFrac = 6, expBelow = 1e-4, expAbove = 1e6 } = {}) {
  if (value == null || !Number.isFinite(value)) return "—";
  if (value === 0) return "0";
  const abs = Math.abs(value);
  if (abs < expBelow || abs >= expAbove) {
    return value.toExponential(Math.max(sig - 1, 0));
  }
  const digits = Math.max(0, sig - Math.floor(Math.log10(abs)) - 1);
  const frac = Math.min(maxFrac, digits);
  let s = value.toFixed(frac);
  if (s.includes(".")) s = s.replace(/\.?0+$/, "");
  return s;
}

export function formatMoles(mol) {
  if (mol == null || !Number.isFinite(mol)) return "—";
  const abs = Math.abs(mol);
  const rows = [
    [1, "mol"],
    [1e-3, "mmol"],
    [1e-6, "µmol"],
    [1e-9, "nmol"],
    [1e-12, "pmol"],
    [1e-15, "fmol"],
    [1e-18, "amol"],
  ];
  for (const [thresh, unit] of rows) {
    if (abs >= thresh) return `${formatNum(mol / thresh)} ${unit}`;
  }
  return `${formatNum(mol)} mol`;
}

export function formatMassG(g) {
  if (g == null || !Number.isFinite(g)) return "—";
  const abs = Math.abs(g);
  if (abs >= 1) return `${formatNum(g)} g`;
  if (abs >= 1e-3) return `${formatNum(g * 1e3)} mg`;
  if (abs >= 1e-6) return `${formatNum(g * 1e6)} µg`;
  if (abs >= 1e-9) return `${formatNum(g * 1e9)} ng`;
  if (abs >= 1e-12) return `${formatNum(g * 1e12)} pg`;
  return `${formatNum(g)} g`;
}

export function formatVolumeL(L) {
  if (L == null || !Number.isFinite(L)) return "—";
  const abs = Math.abs(L);
  if (abs >= 1) return `${formatNum(L)} L`;
  if (abs >= 1e-3) return `${formatNum(L * 1e3)} mL`;
  if (abs >= 1e-6) return `${formatNum(L * 1e6)} µL`;
  if (abs >= 1e-9) return `${formatNum(L * 1e9)} nL`;
  return `${formatNum(L)} L`;
}

export function formatConcM(M) {
  if (M == null || !Number.isFinite(M)) return "—";
  const abs = Math.abs(M);
  if (abs >= 1) return `${formatNum(M)} M`;
  if (abs >= 1e-3) return `${formatNum(M * 1e3)} mM`;
  if (abs >= 1e-6) return `${formatNum(M * 1e6)} µM`;
  if (abs >= 1e-9) return `${formatNum(M * 1e9)} nM`;
  if (abs >= 1e-12) return `${formatNum(M * 1e12)} pM`;
  return `${formatNum(M)} M`;
}

export function setHTML(el, html) {
  if (!el) return;
  el.innerHTML = html;
}

export function show(el, on) {
  if (!el) return;
  el.hidden = !on;
}

export function workLines(lines) {
  return `<pre class="work">${lines
    .map((ln) => escapeHtml(ln))
    .join("\n")}</pre>`;
}

export function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function onInputs(root, handler) {
  const events = ["input", "change"];
  for (const ev of events) {
    root.addEventListener(ev, handler);
  }
}
