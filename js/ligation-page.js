import { ligationReaction, ligationMix5uL, LIGATION_MIX_TOTAL_UL } from "./calc.js";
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
const mixOutput = $("#mix-output");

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

function mixDisplayLabel(mix, ins) {
  if (mix.inserts.length === 1) {
    if (!ins.label || /^Insert\s+\d+$/i.test(ins.label)) return "Insert";
  }
  return ins.label;
}

function volumeCell(valueUl, missingText) {
  if (valueUl != null) return `${formatNum(valueUl)} µL`;
  return `<span class="missing">${escapeHtml(missingText)}</span>`;
}

function renderMix(reaction) {
  const mix = ligationMix5uL({
    vectorUl: reaction.vectorUl,
    inserts: reaction.inserts.map((ins) => ({
      label: ins.label,
      volumeUl: ins.volumeUl,
    })),
  });

  const insertRows = mix.inserts
    .map((ins) => {
      const name = mixDisplayLabel(mix, ins);
      const missing = `No volume: enter a stock concentration for ${name}.`;
      return `<tr>
        <td>${escapeHtml(name)}</td>
        <td>${ins.volumeUl != null ? `${formatNum(ins.volumeUl)} µL` : `<span class="missing">${escapeHtml(missing)}</span>`}</td>
      </tr>`;
    })
    .join("");

  const waterCell =
    mix.waterUl != null
      ? `<span class="${mix.waterOverflow ? "overflow" : ""}">${formatNum(mix.waterUl)} µL</span>`
      : `<span class="missing">Cannot calculate water until every DNA volume is known.</span>`;

  const totalCell = mix.complete
    ? `${formatNum(mix.totalUl)} µL`
    : `<span class="missing">Total is 5 µL once all DNA volumes are known.</span>`;

  let notes = "";
  if (mix.missingVector) {
    notes += `<p class="warn">Vector volume is not listed because a stock concentration was not entered. That volume is not invented.</p>`;
  }
  for (const name of mix.missingInserts) {
    const shown = mix.inserts.length === 1 && /^Insert\s+\d+$/i.test(name) ? "Insert" : name;
    notes += `<p class="warn">${escapeHtml(shown)} volume is not listed because a stock concentration was not entered. That volume is not invented.</p>`;
  }
  if (mix.waterOverflow) {
    notes += `<p class="warn">Water is ${formatNum(mix.waterUl)} µL: DNA (${formatNum(mix.totalDnaUl)} µL) plus 0.75 µL of buffer and ligase exceeds 5 µL. That overflow is reported as a negative remainder. DNA, buffer, and ligase volumes are not rescaled.</p>`;
  }

  const dnaConc =
    reaction.totalDnaNg != null
      ? reaction.totalDnaNg / LIGATION_MIX_TOTAL_UL
      : null;
  if (dnaConc != null) {
    const inRange = dnaConc >= 1 && dnaConc <= 10;
    notes += `<p>Total DNA (vector + inserts) in this 5 µL mix: <strong>${formatNum(dnaConc)} ng/µL</strong>. NEB’s stated guidance for efficient ligation is 1–10 ng/µL combined${inRange ? " — this value is inside that window." : " — this value is outside that window."} That is a comparison only.</p>`;
  }

  const work = [];
  work.push("5 µL mix: V_water = 5 − V_vector − Σ V_insert − 0.5 − 0.25 = 4.25 − V_DNA");
  work.push("10X T4 ligase buffer = 0.5 µL (fixed). 0.5 / 5 = 0.1, so the final buffer concentration is 1X.");
  work.push("T4 ligase = 0.25 µL (fixed).");
  if (mix.vectorUl != null) {
    work.push(`vector = ${formatNum(mix.vectorUl)} µL`);
  } else {
    work.push("vector volume is missing (no stock concentration).");
  }
  for (const ins of mix.inserts) {
    const name = mixDisplayLabel(mix, ins);
    if (ins.volumeUl != null) work.push(`${name} = ${formatNum(ins.volumeUl)} µL`);
    else work.push(`${name} volume is missing (no stock concentration).`);
  }
  if (mix.complete) {
    const insertSum = mix.inserts.map((ins) => formatNum(ins.volumeUl)).join(" + ");
    work.push(
      `V_DNA = ${formatNum(mix.vectorUl)} + ${insertSum} = ${formatNum(mix.totalDnaUl)} µL`
    );
    work.push(
      `V_water = 4.25 − ${formatNum(mix.totalDnaUl)} = ${formatNum(mix.waterUl)} µL`
    );
    work.push(
      `total = ${formatNum(mix.vectorUl)} + ${insertSum} + 0.5 + 0.25 + ${formatNum(mix.waterUl)} = ${formatNum(mix.sumUl)} µL`
    );
  }

  setHTML(
    mixOutput,
    `<table class="mix-table">
      <thead><tr><th>Component</th><th>Volume</th></tr></thead>
      <tbody>
        <tr>
          <td>Vector</td>
          <td>${volumeCell(mix.vectorUl, "No volume: enter a vector stock concentration.")}</td>
        </tr>
        ${insertRows}
        <tr><td>10X T4 ligase buffer</td><td>0.5 µL</td></tr>
        <tr><td>T4 ligase</td><td>0.25 µL</td></tr>
        <tr><td>Water</td><td>${waterCell}</td></tr>
      </tbody>
      <tfoot>
        <tr><td>Total</td><td>${totalCell}</td></tr>
      </tfoot>
    </table>
    ${notes}
    <h3>Substitution</h3>
    ${workLines(work)}`
  );
}

function render() {
  for (const card of insertCards()) syncRatioEnabled(card);

  const vectorBp = lengthToBp(
    parseNumber($("#vector-length").value),
    $("#vector-length-unit").value
  );
  const vectorNg = vectorMassNg();
  const vConc = parseNumber($("#vector-conc").value);
  const rawInserts = insertCards().map((card, i) => readInsert(card, i));

  try {
    if (vectorBp == null || vectorNg == null || rawInserts.some((ins) => ins.incomplete)) {
      show(results, false);
      show(errorBox, false);
      setHTML(
        mixOutput,
        `<p class="hint">The 5 µL table is filled once vector and insert lengths, masses, and ratios are entered. 10X T4 ligase buffer is 0.5 µL and T4 ligase is 0.25 µL in every case.</p>`
      );
      return;
    }
    if (
      [vectorBp, vectorNg, vConc].some((v) => Number.isNaN(v)) ||
      rawInserts.some((ins) => ins.invalid)
    ) {
      throw new Error("All entered values must be finite numbers.");
    }

    const reaction = ligationReaction({
      vectorNg,
      vectorBp,
      vectorConcNgPerUl: vConc,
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
      <h3>Substitution</h3>
      ${workLines(lines)}`
    );
    renderMix(reaction);
    show(errorBox, false);
    show(results, true);
  } catch (err) {
    setHTML(errorBox, err.message);
    show(errorBox, true);
    show(results, false);
    setHTML(mixOutput, "");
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
