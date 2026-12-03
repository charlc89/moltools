import { ligationReaction } from "./calc.js";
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
  escapeHtml,
} from "./ui.js";

const form = $("#form");
const results = $("#results");
const errorBox = $("#error");
const insertsEl = $("#inserts");
const template = $("#insert-template");
const addBtn = $("#add-insert");

let nextInsertId = 1;

function lengthToBp(value, unit) {
  if (value == null || !Number.isFinite(value)) return value;
  return unit === "kb" ? value * 1000 : value;
}

function vectorMassNg() {
  const n = parseNumber($("#vector-mass").value);
  if (n == null || !Number.isFinite(n)) return n;
  return $("#vector-mass-unit").value === "ug" ? n * 1000 : n;
}

function insertCards() {
  return $all("[data-insert]", insertsEl);
}

function syncRatioEnabled(card) {
  const checked = card.querySelector('[data-ratio-group] input[type="radio"]:checked');
  const custom = card.querySelector('[data-field="ratio-custom"]');
  const isCustom = checked && checked.value === "custom";
  custom.disabled = !isCustom;
}

function syncRemoveButtons() {
  const cards = insertCards();
  const onlyOne = cards.length <= 1;
  for (const card of cards) {
    const btn = card.querySelector(".remove-insert");
    btn.disabled = onlyOne;
    btn.title = onlyOne ? "At least one insert is required" : "Remove this insert";
  }
}

function addInsert(preset = {}) {
  const id = nextInsertId++;
  const node = template.content.firstElementChild.cloneNode(true);
  node.dataset.insertId = String(id);
  const name = `ratio-${id}`;
  const radios = node.querySelectorAll('[data-ratio-group] input[type="radio"]');
  for (const radio of radios) {
    radio.name = name;
    radio.id = `${name}-${radio.value}`;
    radio.parentElement.setAttribute("for", radio.id);
  }
  const labelInput = node.querySelector('[data-field="label"]');
  labelInput.value = preset.label ?? `Insert ${id}`;
  const legend = node.querySelector(".insert-legend");
  legend.textContent = labelInput.value.trim() || `Insert ${id}`;
  if (preset.length != null) node.querySelector('[data-field="length"]').value = preset.length;
  if (preset.unit) node.querySelector('[data-field="length-unit"]').value = preset.unit;
  if (preset.conc != null) node.querySelector('[data-field="conc"]').value = preset.conc;
  if (preset.ratio != null) {
    const want = String(preset.ratio);
    const match = [...radios].find((r) => r.value === want);
    if (match) {
      match.checked = true;
    } else {
      node.querySelector('input[value="custom"]').checked = true;
      node.querySelector('[data-field="ratio-custom"]').value = want;
    }
  }
  syncRatioEnabled(node);
  insertsEl.appendChild(node);
  syncRemoveButtons();
  return node;
}

function readInsert(card, index) {
  const label = card.querySelector('[data-field="label"]').value;
  const lengthVal = parseNumber(card.querySelector('[data-field="length"]').value);
  const unit = card.querySelector('[data-field="length-unit"]').value;
  const insertBp = lengthToBp(lengthVal, unit);
  const checked = card.querySelector('[data-ratio-group] input[type="radio"]:checked');
  let ratio = null;
  if (checked) {
    ratio = checked.value === "custom"
      ? parseNumber(card.querySelector('[data-field="ratio-custom"]').value)
      : Number(checked.value);
  }
  const concRaw = parseNumber(card.querySelector('[data-field="conc"]').value);
  const displayLabel = (label && label.trim()) || `Insert ${index + 1}`;
  card.querySelector(".insert-legend").textContent = displayLabel;
  return {
    label: displayLabel,
    insertBp,
    ratio,
    concNgPerUl: concRaw,
    incomplete: insertBp == null || ratio == null,
    invalid: [insertBp, ratio, concRaw].some((v) => v != null && Number.isNaN(v)),
  };
}

function render() {
  for (const card of insertCards()) syncRatioEnabled(card);

  const vectorBp = lengthToBp(
    parseNumber($("#vector-length").value),
    $("#vector-length-unit").value
  );
  const vectorNg = vectorMassNg();
  const vConc = parseNumber($("#vector-conc").value);
  const rxnVol = parseNumber($("#rxn-vol").value);
  const rawInserts = insertCards().map((card, i) => readInsert(card, i));

  try {
    if (vectorBp == null || vectorNg == null || rawInserts.some((ins) => ins.incomplete)) {
      show(results, false);
      show(errorBox, false);
      return;
    }
    if (
      [vectorBp, vectorNg, vConc, rxnVol].some((v) => Number.isNaN(v)) ||
      rawInserts.some((ins) => ins.invalid)
    ) {
      throw new Error("All entered values must be finite numbers.");
    }

    const reaction = ligationReaction({
      vectorNg,
      vectorBp,
      vectorConcNgPerUl: vConc,
      reactionUl: rxnVol,
      inserts: rawInserts.map((ins) => ({
        label: ins.label,
        insertBp: ins.insertBp,
        ratio: ins.ratio,
        concNgPerUl: ins.concNgPerUl,
      })),
    });

    const vectorMoles = reaction.vectorMoles;
    const lines = [
      `vector moles = ${formatNum(vectorNg)}×10⁻⁹ g / (${formatNum(vectorBp)} × 650 g·mol⁻¹)`,
      `             = ${formatMoles(vectorMoles)}  (${formatNum(vectorMoles * 1e15)} fmol)`,
    ];
    if (reaction.vectorUl != null) {
      lines.push(
        `vector volume = ${formatNum(vectorNg)} ng / ${formatNum(vConc)} ng·µL⁻¹ = ${formatNum(reaction.vectorUl)} µL`
      );
    }

    for (const ins of reaction.inserts) {
      lines.push(
        ``,
        `${ins.label}:`,
        `  mass = ${formatNum(vectorNg)} ng × (${formatNum(ins.insertBp)} bp / ${formatNum(vectorBp)} bp) × ${formatNum(ins.ratio)}`,
        `       = ${formatNum(ins.insertNg)} ng`,
        `  moles = ${formatNum(ins.insertNg)}×10⁻⁹ g / (${formatNum(ins.insertBp)} × 650 g·mol⁻¹)`,
        `        = ${formatMoles(ins.insertMoles)}  (${formatNum(ins.insertMoles * 1e15)} fmol)`,
        `  molar ratio = ${formatNum(ins.actualRatio)} : 1 insert:vector`
      );
      if (ins.volumeUl != null) {
        lines.push(
          `  volume = ${formatNum(ins.insertNg)} ng / ${formatNum(ins.concNgPerUl)} ng·µL⁻¹ = ${formatNum(ins.volumeUl)} µL`
        );
      }
    }

    lines.push(
      ``,
      `total insert mass = ${reaction.inserts.map((ins) => formatNum(ins.insertNg)).join(" + ")} = ${formatNum(reaction.totalInsertNg)} ng`
    );
    if (reaction.totalDnaUl != null) {
      const volParts = [
        `vector ${formatNum(reaction.vectorUl)}`,
        ...reaction.inserts.map((ins) => `${ins.label} ${formatNum(ins.volumeUl)}`),
      ];
      lines.push(
        `total DNA volume = ${volParts.join(" + ")} = ${formatNum(reaction.totalDnaUl)} µL`
      );
    }

    let leftoverNote = "";
    if (rxnVol != null) {
      lines.push(
        ``,
        `total DNA concentration in ${formatNum(rxnVol)} µL = (${formatNum(vectorNg)} + ${formatNum(reaction.totalInsertNg)}) ng / ${formatNum(rxnVol)} µL`,
        `                      = ${formatNum(reaction.dnaNgPerUl)} ng/µL`
      );
      if (reaction.leftoverUl != null) {
        lines.push(
          `leftover volume = ${formatNum(rxnVol)} − ${formatNum(reaction.totalDnaUl)} = ${formatNum(reaction.leftoverUl)} µL`
        );
        if (reaction.leftoverUl < 0) {
          leftoverNote = `<p class="warn">DNA volumes (${formatNum(reaction.totalDnaUl)} µL) exceed the ligation volume you entered (${formatNum(rxnVol)} µL). The leftover is negative; this page does not prescribe how to adjust that.</p>`;
        } else {
          leftoverNote = `<p>Leftover volume after vector and insert DNA: <strong>${formatNum(reaction.leftoverUl)} µL</strong>. That remainder is for whatever else you add (buffer, enzyme, water). This page does not prescribe those amounts.</p>`;
        }
      } else {
        leftoverNote = `<p class="hint">Leftover volume is reported when a ligation volume and all DNA stock concentrations are entered.</p>`;
      }
      const inRange = reaction.dnaNgPerUl >= 1 && reaction.dnaNgPerUl <= 10;
      leftoverNote += `<p>Total DNA (vector + inserts) in the volume you entered: <strong>${formatNum(reaction.dnaNgPerUl)} ng/µL</strong>. NEB’s stated guidance for efficient ligation is 1–10 ng/µL combined${inRange ? " — this value is inside that window." : " — this value is outside that window."} That is a comparison only; this page does not prescribe a reaction setup.</p>`;
    }

    const insertRows = reaction.inserts
      .map(
        (ins) => `<div class="insert-result">
        <h3>${escapeHtml(ins.label)}</h3>
        <dl class="kv">
          <dt>Length</dt><dd>${formatNum(ins.insertBp)} bp</dd>
          <dt>Mass</dt><dd>${formatNum(ins.insertNg)} ng</dd>
          <dt>Amount</dt><dd>${formatMoles(ins.insertMoles)} (${formatNum(ins.insertMoles * 1e15)} fmol)</dd>
          <dt>Molar ratio</dt><dd>${formatNum(ins.actualRatio)} : 1 insert:vector</dd>
          ${ins.volumeUl != null ? `<dt>Volume</dt><dd>${formatNum(ins.volumeUl)} µL</dd>` : ""}
        </dl>
      </div>`
      )
      .join("");

    const volRows = [
      reaction.vectorUl != null
        ? `<dt>Vector volume</dt><dd>${formatNum(reaction.vectorUl)} µL</dd>`
        : "",
      reaction.totalInsertUl != null
        ? `<dt>Total insert volume</dt><dd>${formatNum(reaction.totalInsertUl)} µL</dd>`
        : "",
      reaction.totalDnaUl != null
        ? `<dt>Total DNA volume</dt><dd>${formatNum(reaction.totalDnaUl)} µL</dd>`
        : "",
      reaction.leftoverUl != null
        ? `<dt>Leftover volume</dt><dd>${formatNum(reaction.leftoverUl)} µL</dd>`
        : "",
    ].join("");

    const headline =
      reaction.inserts.length === 1
        ? `${formatNum(reaction.totalInsertNg)} <span class="unit">ng insert</span>`
        : `${formatNum(reaction.totalInsertNg)} <span class="unit">ng total insert</span>`;

    setHTML(
      results,
      `<h2>Result</h2>
      <p class="answer">${headline}</p>
      <dl class="kv">
        <dt>Vector amount</dt><dd>${formatMoles(vectorMoles)} (${formatNum(vectorMoles * 1e15)} fmol)</dd>
        <dt>Total insert mass</dt><dd>${formatNum(reaction.totalInsertNg)} ng</dd>
        <dt>Total insert amount</dt><dd>${formatMoles(reaction.totalInsertMoles)} (${formatNum(reaction.totalInsertMoles * 1e15)} fmol)</dd>
        ${volRows}
      </dl>
      ${insertRows}
      ${leftoverNote}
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

addBtn.addEventListener("click", () => {
  addInsert();
  render();
});

insertsEl.addEventListener("click", (ev) => {
  const btn = ev.target.closest(".remove-insert");
  if (!btn || btn.disabled) return;
  const card = btn.closest("[data-insert]");
  if (card && insertCards().length > 1) {
    card.remove();
    syncRemoveButtons();
    render();
  }
});

onInputs(form, render);

addInsert({ label: "Insert 1", length: 1000, unit: "bp", ratio: 3 });
render();
