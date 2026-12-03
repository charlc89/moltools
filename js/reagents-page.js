import {
  reagentPreparation,
  convertFromBase,
  VOLUME_TO_L,
} from "./calc.js";
import {
  $,
  $all,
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
  escapeHtml,
} from "./ui.js";

const form = $("#form");
const results = $("#results");
const errorBox = $("#error");
const listEl = $("#components");
const template = $("#component-template");
const addBtn = $("#add-component");

const UNIT_LABEL = {
  L: "L",
  mL: "mL",
  uL: "µL",
  nL: "nL",
  M: "M",
  mM: "mM",
  uM: "µM",
  nM: "nM",
  pM: "pM",
  X: "×",
  "g/mol": "g/mol",
  Da: "Da",
  kDa: "kDa",
};

let nextId = 1;

function cards() {
  return $all("[data-component]", listEl);
}

function syncModeFields(card) {
  const mode = card.querySelector('[data-mode-group] input[type="radio"]:checked')?.value || "solid";
  const solid = card.querySelector("[data-solid-fields]");
  const stock = card.querySelector("[data-stock-fields]");
  solid.hidden = mode !== "solid";
  stock.hidden = mode !== "stock";
}

function syncRemoveButtons() {
  const onlyOne = cards().length <= 1;
  for (const card of cards()) {
    const btn = card.querySelector(".remove-component");
    btn.disabled = onlyOne;
    btn.title = onlyOne ? "At least one component is required" : "Remove this component";
  }
}

function addComponent(preset = {}) {
  const id = nextId++;
  const node = template.content.firstElementChild.cloneNode(true);
  node.dataset.componentId = String(id);
  const name = `mode-${id}`;
  const radios = node.querySelectorAll('[data-mode-group] input[type="radio"]');
  for (const radio of radios) {
    radio.name = name;
    radio.id = `${name}-${radio.value}`;
  }
  const labelInput = node.querySelector('[data-field="label"]');
  labelInput.value = preset.label ?? `Component ${id}`;
  node.querySelector(".insert-legend").textContent = labelInput.value.trim() || `Component ${id}`;
  if (preset.mode) {
    const match = [...radios].find((r) => r.value === preset.mode);
    if (match) match.checked = true;
  }
  syncModeFields(node);
  listEl.appendChild(node);
  syncRemoveButtons();
  return node;
}

function qty(card, field) {
  return parseNumber(card.querySelector(`[data-field="${field}"]`).value);
}

function unit(card, field) {
  return card.querySelector(`[data-field="${field}"]`).value;
}

function readComponent(card, index) {
  const labelRaw = card.querySelector('[data-field="label"]').value;
  const label = (labelRaw && labelRaw.trim()) || `Component ${index + 1}`;
  card.querySelector(".insert-legend").textContent = label;
  const mode = card.querySelector('[data-mode-group] input[type="radio"]:checked')?.value || "solid";
  const invalid = [];
  const solidConc = qty(card, "solid-conc");
  const mw = qty(card, "mw");
  const stockConc = qty(card, "stock-conc");
  const finalConc = qty(card, "final-conc");
  for (const [n, v] of [
    ["solid-conc", solidConc],
    ["mw", mw],
    ["stock-conc", stockConc],
    ["final-conc", finalConc],
  ]) {
    if (v != null && Number.isNaN(v)) invalid.push(n);
  }
  return {
    label,
    mode,
    invalid: invalid.length > 0,
    finalConc:
      mode === "solid"
        ? solidConc == null
          ? null
          : { value: solidConc, unit: unit(card, "solid-conc-unit") }
        : finalConc == null
          ? null
          : { value: finalConc, unit: unit(card, "final-conc-unit") },
    mw: mw == null ? null : { value: mw, unit: unit(card, "mw-unit") },
    stockConc:
      stockConc == null ? null : { value: stockConc, unit: unit(card, "stock-conc-unit") },
  };
}

function uLabel(unit) {
  return UNIT_LABEL[unit] || unit;
}

function render() {
  for (const card of cards()) syncModeFields(card);

  const name = $("#prep-name").value;
  const volVal = parseNumber($("#final-volume").value);
  const volUnit = $("#final-volume-unit").value;
  const raw = cards().map((card, i) => readComponent(card, i));

  try {
    if (volVal == null || raw.length < 1) {
      show(results, false);
      show(errorBox, false);
      return;
    }
    if (Number.isNaN(volVal) || raw.some((c) => c.invalid)) {
      throw new Error("All entered values must be finite numbers.");
    }

    const prep = reagentPreparation({
      name,
      finalVolume: { value: volVal, unit: volUnit },
      components: raw,
    });

    const work = [
      `Final volume = ${formatNum(volVal)} ${uLabel(volUnit)} (${formatVolumeL(prep.finalVolumeL)})`,
    ];
    if (prep.name) work.push(`Preparation name: ${prep.name}`);

    const bodyRows = prep.components
      .map((row) => {
        const modeLabel = row.mode === "solid" ? "Solid / from formula weight" : "From a stock solution";
        let amount = "";
        let inputs = "";
        if (row.mode === "solid") {
          if (row.finalConc) {
            inputs += `c = ${formatNum(row.finalConc.value)} ${uLabel(row.finalConc.unit)}`;
          }
          if (row.mw) {
            inputs += `${inputs ? "; " : ""}MW = ${formatNum(row.mw.value)} ${uLabel(row.mw.unit)}`;
          }
          if (row.massG != null) {
            amount = formatMassG(row.massG);
            work.push(
              ``,
              `${row.label} (solid): mass = c × V × MW`,
              `  = ${formatConcM(row.molarityMolPerL)} × ${formatVolumeL(prep.finalVolumeL)} × ${formatNum(row.mwGPerMol)} g·mol⁻¹`,
              `  = ${formatMassG(row.massG)}  (${formatMoles(row.moles)})`
            );
          } else if (row.missing.length) {
            amount = `<span class="missing">Not calculated: ${escapeHtml(row.missing.join(", "))} missing</span>`;
            work.push(``, `${row.label} (solid): mass not calculated — ${row.missing.join(", ")} missing.`);
          } else if (row.error) {
            amount = `<span class="missing">${escapeHtml(row.error)}</span>`;
            work.push(``, `${row.label} (solid): ${row.error}`);
          }
        } else {
          if (row.stockConc) {
            inputs += `C1 = ${formatNum(row.stockConc.value)} ${uLabel(row.stockConc.unit)}`;
          }
          if (row.finalConc) {
            inputs += `${inputs ? "; " : ""}C2 = ${formatNum(row.finalConc.value)} ${uLabel(row.finalConc.unit)}`;
          }
          if (row.volumeL != null) {
            const vOut = convertFromBase(row.volumeL, volUnit, VOLUME_TO_L);
            amount = `${formatNum(vOut)} ${uLabel(volUnit)}`;
            work.push(
              ``,
              `${row.label} (stock): V_stock = (C2 × V_final) / C1`,
              `  = (${formatNum(row.finalConc.value)} ${uLabel(row.finalConc.unit)} × ${formatNum(volVal)} ${uLabel(volUnit)}) / ${formatNum(row.stockConc.value)} ${uLabel(row.stockConc.unit)}`,
              `  = ${formatVolumeL(row.volumeL)}  (${formatNum(vOut)} ${uLabel(volUnit)})`
            );
          } else if (row.missing.length) {
            amount = `<span class="missing">Not calculated: ${escapeHtml(row.missing.join(", "))} missing</span>`;
            work.push(``, `${row.label} (stock): volume not calculated — ${row.missing.join(", ")} missing.`);
          } else if (row.error) {
            amount = `<span class="missing">${escapeHtml(row.error)}</span>`;
            work.push(``, `${row.label} (stock): ${row.error}`);
          }
        }
        return `<tr>
          <td>${escapeHtml(row.label)}</td>
          <td>${escapeHtml(modeLabel)}</td>
          <td>${inputs ? escapeHtml(inputs) : "—"}</td>
          <td>${amount || "—"}</td>
        </tr>`;
      })
      .join("");

    let waterCell;
    if (prep.waterL != null) {
      const wOut = convertFromBase(prep.waterL, volUnit, VOLUME_TO_L);
      waterCell = `<span class="${prep.waterOverflow ? "overflow" : ""}">${formatNum(wOut)} ${uLabel(volUnit)}</span>`;
      const stockParts = prep.components
        .filter((row) => row.mode === "stock" && row.volumeL != null)
        .map((row) => formatNum(convertFromBase(row.volumeL, volUnit, VOLUME_TO_L)));
      const stockSum =
        stockParts.length > 0
          ? stockParts.join(" + ")
          : "0 (no stock components)";
      work.push(
        ``,
        `V_water = V_final − Σ V_stock`,
        `        = ${formatNum(volVal)} − (${stockSum})`,
        `        = ${formatNum(wOut)} ${uLabel(volUnit)}`
      );
    } else {
      waterCell = `<span class="missing">Cannot calculate water until every stock volume is known.</span>`;
      work.push(``, "V_water is not calculated because at least one stock volume is missing. That remainder is not invented.");
    }

    const totalCell = `${formatNum(volVal)} ${uLabel(volUnit)}`;
    let notes = "";
    if (prep.waterOverflow) {
      notes += `<p class="warn">Water is ${formatNum(convertFromBase(prep.waterL, volUnit, VOLUME_TO_L))} ${uLabel(volUnit)}: the stock volumes exceed the final volume. That overflow is reported as a negative remainder. Component amounts are not rescaled.</p>`;
    }
    const title = prep.name ? escapeHtml(prep.name) : "Preparation";

    setHTML(
      results,
      `<h2>Result</h2>
      <p class="answer">${title}: ${formatNum(volVal)} <span class="unit">${uLabel(volUnit)}</span></p>
      <table class="mix-table">
        <thead>
          <tr>
            <th>Component</th>
            <th>Mode</th>
            <th>Inputs</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          ${bodyRows}
          <tr>
            <td>Water / diluent</td>
            <td>Remainder</td>
            <td>V<sub>final</sub> − Σ V<sub>stock</sub></td>
            <td>${waterCell}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <td>Total volume</td>
            <td></td>
            <td></td>
            <td>${totalCell}</td>
          </tr>
        </tfoot>
      </table>
      ${notes}
      <h3>Substitution</h3>
      ${workLines(work)}`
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
  addComponent();
  render();
});

listEl.addEventListener("click", (ev) => {
  const btn = ev.target.closest(".remove-component");
  if (!btn || btn.disabled) return;
  const card = btn.closest("[data-component]");
  if (card && cards().length > 1) {
    card.remove();
    syncRemoveButtons();
    render();
  }
});

onInputs(form, render);
addComponent({ label: "Component 1", mode: "solid" });
render();
