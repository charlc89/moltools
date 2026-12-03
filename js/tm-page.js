import { tmWallace, tmSantaLucia1998, R_CAL, normalizeSequence } from "./calc.js";
import { $, parseNumber, formatNum, workLines, onInputs, setHTML, show, escapeHtml } from "./ui.js";

const form = $("#form");
const results = $("#results");
const errorBox = $("#error");

const CT_TO_M = { nM: 1e-9, uM: 1e-6, mM: 1e-3 };
const NA_TO_M = { mM: 1e-3, M: 1 };

function render() {
  const raw = $("#seq").value;
  const empty = normalizeSequence(raw).length === 0;
  if (empty) {
    show(results, false);
    show(errorBox, false);
    return;
  }

  try {
    const ctVal = parseNumber($("#ct").value);
    const naVal = parseNumber($("#na").value);
    if (ctVal == null || naVal == null || Number.isNaN(ctVal) || Number.isNaN(naVal)) {
      throw new Error("Enter finite, positive values for Ct and [Na+]. They are used only by the SantaLucia method.");
    }
    const ctMolPerL = ctVal * CT_TO_M[$("#ct-unit").value];
    const sodiumMolPerL = naVal * NA_TO_M[$("#na-unit").value];

    const w = tmWallace(raw);
    const sl = tmSantaLucia1998(raw, { ctMolPerL, sodiumMolPerL });

    const wallaceWarn =
      w.length > 14
        ? `<p class="warn">This sequence is ${w.length} nt. The 2+4 rule is a short-oligo approximation, typically quoted for about 14 nt or shorter. The number below is still 2(A+T)+4(G+C), not a salt-adjusted or nearest-neighbour Tm.</p>`
        : `<p class="hint">Length ${w.length} nt, within the range where this rule is commonly applied (about ≤14 nt).</p>`;

    const wallaceWork = workLines([
      `sequence = ${w.sequence}  (${w.length} nt)`,
      `A=${w.counts.A}, C=${w.counts.C}, G=${w.counts.G}, T=${w.counts.T}`,
      `A+T = ${w.at},  G+C = ${w.gc}`,
      `Tm = 2(${w.at}) + 4(${w.gc}) = ${w.tmC} °C`,
    ]);

    const stackRows = sl.stacks
      .map((s, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(s.dinuc)}</td><td>${formatNum(s.h, { sig: 3, maxFrac: 1 })}</td><td>${formatNum(s.s, { sig: 3, maxFrac: 1 })}</td></tr>`)
      .join("");

    const slWork = workLines([
      `sequence = ${sl.sequence}  (${sl.length} nt)`,
      `self-complementary: ${sl.selfComplementary ? "yes (x = 1, ΔS_sym = −1.4)" : "no (x = 4)"}`,
      `ΔH° = Σ stacks + init 5′ (${sl.sequence[0]} → ${sl.init5.h} kcal·mol⁻¹) + init 3′ (${sl.sequence[sl.length - 1]} → ${sl.init3.h} kcal·mol⁻¹)`,
      `    = ${formatNum(sl.dH_kcal, { sig: 5, maxFrac: 4 })} kcal·mol⁻¹`,
      `ΔS°(1 M) = ${formatNum(sl.dS_1M, { sig: 5, maxFrac: 4 })} cal·K⁻¹·mol⁻¹`,
      `N = ${sl.nStacks},  [Na+] = ${formatNum(sl.sodiumMolPerL)} mol·L⁻¹`,
      `ΔS°([Na+]) = ΔS°(1 M) + 0.368 × ${sl.nStacks} × ln(${formatNum(sl.sodiumMolPerL)})`,
      `           = ${formatNum(sl.dS_1M, { sig: 5 })} + ${formatNum(sl.saltCorr, { sig: 4 })}`,
      `           = ${formatNum(sl.dS_salt, { sig: 5, maxFrac: 4 })} cal·K⁻¹·mol⁻¹`,
      `Ct = ${formatNum(sl.ctMolPerL, { sig: 4, expBelow: 1e-6 })} mol·L⁻¹,  x = ${sl.x},  ln(Ct/x) = ${formatNum(sl.lnTerm, { sig: 5 })}`,
      `Tm = ΔH° / (ΔS° + R ln(Ct/x)) − 273.15`,
      `   = (${formatNum(sl.dH_kcal, { sig: 5 })} × 1000) / (${formatNum(sl.dS_salt, { sig: 5 })} + ${R_CAL} × ${formatNum(sl.lnTerm, { sig: 5 })}) − 273.15`,
      `   = ${formatNum(sl.tmC, { sig: 5, maxFrac: 3 })} °C`,
    ]);

    const slWarn =
      sl.tmC < 0
        ? `<p class="warn">The calculated Tm is below 0 °C under these salt and concentration conditions. That can happen for very short oligos; treat it as the formal result of the equation, not a usable annealing temperature.</p>`
        : "";

    setHTML(
      results,
      `<div class="results method">
        <h2>Wallace 2+4</h2>
        <p class="hint">Thein &amp; Wallace 1986. No salt or concentration term.</p>
        ${wallaceWarn}
        <p class="answer">${formatNum(w.tmC, { sig: 4, maxFrac: 2 })} <span class="unit">°C</span></p>
        <h3>Substitution</h3>
        ${wallaceWork}
      </div>
      <div class="results method">
        <h2>SantaLucia 1998 nearest-neighbour</h2>
        <p class="hint">Unified NN parameters, 1 M NaCl, with the Eq. 8 monovalent salt correction. Magnesium is not included.</p>
        ${slWarn}
        <p class="answer">${formatNum(sl.tmC, { sig: 4, maxFrac: 2 })} <span class="unit">°C</span></p>
        <dl class="kv">
          <dt>ΔH°</dt><dd>${formatNum(sl.dH_kcal, { sig: 5, maxFrac: 3 })} kcal/mol</dd>
          <dt>ΔS° (1 M NaCl)</dt><dd>${formatNum(sl.dS_1M, { sig: 5, maxFrac: 3 })} cal·K⁻¹·mol⁻¹</dd>
          <dt>ΔS° ([Na+])</dt><dd>${formatNum(sl.dS_salt, { sig: 5, maxFrac: 3 })} cal·K⁻¹·mol⁻¹</dd>
          <dt>Self-complementary</dt><dd>${sl.selfComplementary ? "yes" : "no"} (x = ${sl.x})</dd>
          <dt>Ct used</dt><dd>${formatNum(sl.ctMolPerL, { sig: 4, expBelow: 1e-6 })} mol/L</dd>
          <dt>[Na+] used</dt><dd>${formatNum(sl.sodiumMolPerL)} mol/L</dd>
        </dl>
        <h3>Nearest-neighbour stacks</h3>
        <table class="stacks">
          <thead><tr><th>#</th><th>5′→3′ dinuc</th><th>ΔH° (kcal/mol)</th><th>ΔS° (cal/K·mol)</th></tr></thead>
          <tbody>${stackRows}</tbody>
        </table>
        <h3>Substitution</h3>
        ${slWork}
      </div>`
    );
    show(errorBox, false);
    show(results, true);
  } catch (err) {
    setHTML(errorBox, err.message);
    show(errorBox, true);
    show(results, false);
  }
}

onInputs(form, render);
render();
