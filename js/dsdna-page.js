import {
  DSDNA_G_PER_MOL_PER_BP,
  AVOGADRO,
  dsdnaMassToMoles,
  dsdnaMolesToMass,
  linearDsdnaEndMolarity,
  MASS_TO_G,
} from "./calc.js";
import {
  $,
  parseNumber,
  formatNum,
  formatMassG,
  formatMoles,
  formatConcM,
  workLines,
  onInputs,
  setHTML,
  show,
} from "./ui.js";

const form = $("#form");
const results = $("#results");
const errorBox = $("#error");
const massLabel = $("#mass-label");
const molesLabel = $("#moles-label");

const MOLE_TO_MOL = { mol: 1, nmol: 1e-9, pmol: 1e-12, fmol: 1e-15, amol: 1e-18 };
const CONC_TO_GL = { ng_ul: 1, ug_ml: 1, ug_ul: 1000 }; // all → g/L (ng/µL = µg/mL = g/L)

function render() {
  const mode = form.querySelector('input[name="mode"]:checked').value;
  const massMode = mode === "mass-to-moles";
  massLabel.hidden = !massMode;
  molesLabel.hidden = massMode;

  try {
    let length = parseNumber($("#length").value);
    if (length == null) {
      show(results, false);
      show(errorBox, false);
      return;
    }
    if (!Number.isFinite(length)) throw new Error("Length must be a finite number.");
    if ($("#length-unit").value === "kb") length = length * 1000;

    let massG;
    let moles;
    let lines;

    if (massMode) {
      const massVal = parseNumber($("#mass").value);
      if (massVal == null) {
        show(results, false);
        show(errorBox, false);
        return;
      }
      if (!Number.isFinite(massVal)) throw new Error("Mass must be a finite number.");
      const massUnit = $("#mass-unit").value;
      massG = massVal * MASS_TO_G[massUnit];
      const r = dsdnaMassToMoles(massG, length);
      moles = r.moles;
      lines = [
        `MW = ${formatNum(length)} bp × ${DSDNA_G_PER_MOL_PER_BP} g·mol⁻¹·bp⁻¹ = ${formatNum(r.mwGPerMol)} g·mol⁻¹`,
        `moles = ${formatMassG(massG)} / ${formatNum(r.mwGPerMol)} g·mol⁻¹ = ${formatMoles(moles)}`,
        `      = ${formatNum(moles * 1e12)} pmol = ${formatNum(moles * 1e15)} fmol`,
        `molecules = ${formatMoles(moles)} × ${AVOGADRO.toExponential(8)} mol⁻¹`,
        `          = ${formatNum(moles * AVOGADRO, { sig: 4, expAbove: 1e6, expBelow: 1e-3 })}`,
      ];
    } else {
      const molesVal = parseNumber($("#moles").value);
      if (molesVal == null) {
        show(results, false);
        show(errorBox, false);
        return;
      }
      if (!Number.isFinite(molesVal)) throw new Error("Amount must be a finite number.");
      moles = molesVal * MOLE_TO_MOL[$("#moles-unit").value];
      const r = dsdnaMolesToMass(moles, length);
      massG = r.massG;
      lines = [
        `MW = ${formatNum(length)} bp × ${DSDNA_G_PER_MOL_PER_BP} g·mol⁻¹·bp⁻¹ = ${formatNum(r.mwGPerMol)} g·mol⁻¹`,
        `mass = ${formatMoles(moles)} × ${formatNum(r.mwGPerMol)} g·mol⁻¹ = ${formatMassG(massG)}`,
        `molecules = ${formatMoles(moles)} × ${AVOGADRO.toExponential(8)} mol⁻¹`,
        `          = ${formatNum(moles * AVOGADRO, { sig: 4, expAbove: 1e6, expBelow: 1e-3 })}`,
      ];
    }

    const mw = length * DSDNA_G_PER_MOL_PER_BP;
    const ends = 2 * moles;
    lines.push(`moles of ends (linear) = 2 × ${formatMoles(moles)} = ${formatMoles(ends)}`);

    let concBlock = "";
    const concVal = parseNumber($("#conc").value);
    if (concVal != null) {
      if (!Number.isFinite(concVal) || concVal < 0) throw new Error("Concentration must be a non-negative finite number.");
      const gL = concVal * CONC_TO_GL[$("#conc-unit").value];
      const e = linearDsdnaEndMolarity(gL, length);
      lines.push(
        ``,
        `molarity of molecules = (${formatNum(gL)} g·L⁻¹) / ${formatNum(mw)} g·mol⁻¹ = ${formatConcM(e.molarityMolecules)}`,
        `molarity of ends (linear) = 2 × ${formatConcM(e.molarityMolecules)} = ${formatConcM(e.molarityEnds)}`
      );
      concBlock = `<dt>Molarity of molecules</dt><dd>${formatConcM(e.molarityMolecules)}</dd>
        <dt>Molarity of ends (linear)</dt><dd>${formatConcM(e.molarityEnds)}</dd>`;
    }

    const headline = massMode
      ? `${formatMoles(moles)} <span class="unit">(${formatNum(moles * 1e12)} pmol)</span>`
      : `${formatMassG(massG)}`;

    setHTML(
      results,
      `<h2>Result</h2>
      <p class="answer">${headline}</p>
      <dl class="kv">
        <dt>Length</dt><dd>${formatNum(length)} bp</dd>
        <dt>MW (650 rule)</dt><dd>${formatNum(mw)} g/mol</dd>
        <dt>Mass</dt><dd>${formatMassG(massG)}</dd>
        <dt>Moles</dt><dd>${formatMoles(moles)} (${formatNum(moles * 1e12)} pmol; ${formatNum(moles * 1e15)} fmol)</dd>
        <dt>Molecules</dt><dd>${formatNum(moles * AVOGADRO, { sig: 4, expAbove: 1e6, expBelow: 1e-3 })}</dd>
        <dt>Moles of ends (linear)</dt><dd>${formatMoles(ends)}</dd>
        ${concBlock}
      </dl>
      <h3>Substitution</h3>
      ${workLines(lines)}`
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
