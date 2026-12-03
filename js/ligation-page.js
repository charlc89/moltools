import { ligationInsertMass, volumeUlFromMassNg, dsdnaMassToMoles } from "./calc.js";
import {
  $,
  $all,
  parseNumber,
  formatNum,
  formatMoles,
  workLines,
  onInputs,
  setHTML,
  show,
} from "./ui.js";

const form = $("#form");
const results = $("#results");
const errorBox = $("#error");

function lengthBp(id, unitId) {
  const n = parseNumber($(id).value);
  const unit = $(unitId).value;
  if (n == null || !Number.isFinite(n)) return n;
  return unit === "kb" ? n * 1000 : n;
}

function vectorMassNg() {
  const n = parseNumber($("#vector-mass").value);
  if (n == null || !Number.isFinite(n)) return n;
  return $("#vector-mass-unit").value === "ug" ? n * 1000 : n;
}

function currentRatio() {
  const mode = form.querySelector('input[name="ratio-mode"]:checked').value;
  if (mode === "custom") return parseNumber($("#ratio-custom").value);
  return Number(mode);
}

function syncRatioEnabled() {
  const custom = form.querySelector('input[name="ratio-mode"]:checked').value === "custom";
  $("#ratio-custom").disabled = !custom;
}

function render() {
  syncRatioEnabled();
  const vectorBp = lengthBp("#vector-length", "#vector-length-unit");
  const insertBp = lengthBp("#insert-length", "#insert-length-unit");
  const vectorNg = vectorMassNg();
  const ratio = currentRatio();
  const vConc = parseNumber($("#vector-conc").value);
  const iConc = parseNumber($("#insert-conc").value);
  const rxnVol = parseNumber($("#rxn-vol").value);

  try {
    if ([vectorBp, insertBp, vectorNg, ratio].some((v) => v == null)) {
      show(results, false);
      show(errorBox, false);
      return;
    }
    if ([vectorBp, insertBp, vectorNg, ratio].some((v) => Number.isNaN(v))) {
      throw new Error("All required inputs must be finite numbers.");
    }

    const lig = ligationInsertMass({ vectorNg, vectorBp, insertBp, ratio });
    const vectorMoles = dsdnaMassToMoles(vectorNg * 1e-9, vectorBp).moles;

    let vectorUl = null;
    let insertUl = null;
    if (vConc != null) {
      if (!Number.isFinite(vConc) || vConc <= 0) throw new Error("Vector concentration must be greater than zero.");
      vectorUl = volumeUlFromMassNg(vectorNg, vConc);
    }
    if (iConc != null) {
      if (!Number.isFinite(iConc) || iConc <= 0) throw new Error("Insert concentration must be greater than zero.");
      insertUl = volumeUlFromMassNg(lig.insertNg, iConc);
    }

    const lines = [
      `insert mass = ${formatNum(vectorNg)} ng × (${formatNum(insertBp)} bp / ${formatNum(vectorBp)} bp) × ${formatNum(ratio)}`,
      `            = ${formatNum(lig.insertNg)} ng`,
      ``,
      `vector moles = ${formatNum(vectorNg)}×10⁻⁹ g / (${formatNum(vectorBp)} × 650 g·mol⁻¹)`,
      `             = ${formatMoles(vectorMoles)}  (${formatNum(vectorMoles * 1e15)} fmol)`,
      `insert moles = ${formatNum(lig.insertNg)}×10⁻⁹ g / (${formatNum(insertBp)} × 650 g·mol⁻¹)`,
      `             = ${formatMoles(lig.insertMoles)}  (${formatNum(lig.insertMoles * 1e15)} fmol)`,
      `molar ratio  = ${formatNum(lig.insertMoles * 1e15)} / ${formatNum(vectorMoles * 1e15)} = ${formatNum(lig.actualRatio)} : 1`,
    ];
    if (vectorUl != null) {
      lines.push(``, `vector volume = ${formatNum(vectorNg)} ng / ${formatNum(vConc)} ng·µL⁻¹ = ${formatNum(vectorUl)} µL`);
    }
    if (insertUl != null) {
      lines.push(`insert volume = ${formatNum(lig.insertNg)} ng / ${formatNum(iConc)} ng·µL⁻¹ = ${formatNum(insertUl)} µL`);
    }

    let concNote = "";
    if (rxnVol != null) {
      if (!Number.isFinite(rxnVol) || rxnVol <= 0) throw new Error("Reaction volume must be greater than zero.");
      const totalNg = vectorNg + lig.insertNg;
      const ngPerUl = totalNg / rxnVol;
      lines.push(
        ``,
        `total DNA concentration in ${formatNum(rxnVol)} µL = (${formatNum(vectorNg)} + ${formatNum(lig.insertNg)}) ng / ${formatNum(rxnVol)} µL`,
        `                      = ${formatNum(ngPerUl)} ng/µL`
      );
      const inRange = ngPerUl >= 1 && ngPerUl <= 10;
      concNote = `<p>Total DNA (vector + insert) in the volume you entered: <strong>${formatNum(ngPerUl)} ng/µL</strong>. NEB’s stated guidance for efficient ligation is 1–10 ng/µL combined${inRange ? " — this value is inside that window." : " — this value is outside that window."} That is a comparison only; this page does not prescribe a reaction setup.</p>`;
    }

    const volRows =
      vectorUl != null || insertUl != null
        ? `${vectorUl != null ? `<dt>Vector volume</dt><dd>${formatNum(vectorUl)} µL</dd>` : ""}
           ${insertUl != null ? `<dt>Insert volume</dt><dd>${formatNum(insertUl)} µL</dd>` : ""}
           ${
             vectorUl != null && insertUl != null
               ? `<dt>DNA volume (sum)</dt><dd>${formatNum(vectorUl + insertUl)} µL</dd>`
               : ""
           }`
        : "";

    setHTML(
      results,
      `<h2>Result</h2>
      <p class="answer">${formatNum(lig.insertNg)} <span class="unit">ng insert</span></p>
      <dl class="kv">
        <dt>Insert mass</dt><dd>${formatNum(lig.insertNg)} ng</dd>
        <dt>Vector amount</dt><dd>${formatMoles(vectorMoles)} (${formatNum(vectorMoles * 1e15)} fmol)</dd>
        <dt>Insert amount</dt><dd>${formatMoles(lig.insertMoles)} (${formatNum(lig.insertMoles * 1e15)} fmol)</dd>
        <dt>Molar ratio</dt><dd>${formatNum(lig.actualRatio)} : 1 insert:vector</dd>
        ${volRows}
      </dl>
      ${concNote}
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
syncRatioEnabled();
render();
