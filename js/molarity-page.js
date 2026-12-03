import { molaritySolve, convertFromBase, MASS_TO_G, VOLUME_TO_L, CONC_TO_MOL_PER_L, MW_TO_G_PER_MOL } from "./calc.js";
import {
  $,
  parseNumber,
  formatNum,
  formatMassG,
  formatMoles,
  formatVolumeL,
  formatConcM,
  workLines,
  onInputs,
  setHTML,
  show,
} from "./ui.js";

const form = $("#form");
const results = $("#results");
const errorBox = $("#error");

const unitLabel = {
  g: "g",
  mg: "mg",
  ug: "µg",
  ng: "ng",
  pg: "pg",
  "g/mol": "g/mol",
  Da: "Da",
  kDa: "kDa",
  L: "L",
  mL: "mL",
  uL: "µL",
  nL: "nL",
  M: "M",
  mM: "mM",
  uM: "µM",
  nM: "nM",
  pM: "pM",
};

function field(valueId, unitId) {
  const value = parseNumber($(valueId).value);
  const unit = $(unitId).value;
  if (value == null) return null;
  return { value, unit };
}

function render() {
  const mass = field("#mass", "#mass-unit");
  const mw = field("#mw", "#mw-unit");
  const volume = field("#volume", "#volume-unit");
  const molarity = field("#molarity", "#molarity-unit");

  const provided = [mass, mw, volume, molarity].filter((x) => x != null);
  try {
    if (provided.some((x) => Number.isNaN(x.value))) {
      throw new Error("Entered values must be finite numbers.");
    }
    if (provided.length !== 3) {
      show(results, false);
      show(errorBox, provided.length === 4);
      if (provided.length === 4) {
        setHTML(errorBox, "Leave exactly one of the four quantities blank so there is a value to solve for.");
      } else if (provided.length < 3) {
        show(errorBox, false);
      }
      return;
    }

    const r = molaritySolve({ mass, mw, volume, molarity });
    const massUnit = $("#mass-unit").value;
    const mwUnit = $("#mw-unit").value;
    const volUnit = $("#volume-unit").value;
    const cUnit = $("#molarity-unit").value;

    const massOut = convertFromBase(r.massG, massUnit, MASS_TO_G);
    const mwOut = convertFromBase(r.mwGPerMol, mwUnit, MW_TO_G_PER_MOL);
    const volOut = convertFromBase(r.volumeL, volUnit, VOLUME_TO_L);
    const cOut = convertFromBase(r.molarityMolPerL, cUnit, CONC_TO_MOL_PER_L);

    const solvedLabel = {
      mass: `Mass = ${formatNum(massOut)} ${unitLabel[massUnit]}`,
      mw: `MW = ${formatNum(mwOut)} ${unitLabel[mwUnit]}`,
      volume: `Volume = ${formatNum(volOut)} ${unitLabel[volUnit]}`,
      molarity: `Molarity = ${formatNum(cOut)} ${unitLabel[cUnit]}`,
    }[r.solved];

    const lines = [
      `n = mass / MW = ${formatMassG(r.massG)} / ${formatNum(r.mwGPerMol)} g·mol⁻¹ = ${formatMoles(r.moles)}`,
      `c = n / V = ${formatMoles(r.moles)} / ${formatVolumeL(r.volumeL)} = ${formatConcM(r.molarityMolPerL)}`,
      `m = c × V × MW = ${formatConcM(r.molarityMolPerL)} × ${formatVolumeL(r.volumeL)} × ${formatNum(r.mwGPerMol)} g·mol⁻¹ = ${formatMassG(r.massG)}`,
      ``,
      `Solved for ${r.solved}: ${solvedLabel}`,
    ];

    setHTML(
      results,
      `<h2>Result</h2>
      <p class="answer">${solvedLabel}</p>
      <dl class="kv">
        <dt>Mass</dt><dd>${formatNum(massOut)} ${unitLabel[massUnit]} (${formatMassG(r.massG)})</dd>
        <dt>MW</dt><dd>${formatNum(mwOut)} ${unitLabel[mwUnit]} (${formatNum(r.mwGPerMol)} g/mol)</dd>
        <dt>Volume</dt><dd>${formatNum(volOut)} ${unitLabel[volUnit]} (${formatVolumeL(r.volumeL)})</dd>
        <dt>Molarity</dt><dd>${formatNum(cOut)} ${unitLabel[cUnit]} (${formatConcM(r.molarityMolPerL)})</dd>
        <dt>Amount</dt><dd>${formatMoles(r.moles)}</dd>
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
