import {
  ngsMix,
  NGS_MIX_FRAGMENT_BP,
  NGS_MIX_G_PER_MOL_PER_BP,
  NGS_MIX_WATER_TARGET_UL,
} from "./calc.js";
import {
  $,
  $all,
  parseNumber,
  formatNum,
  setHTML,
  show,
  workLines,
  onInputs,
  escapeHtml,
} from "./ui.js";

const form = $("#form");
const listEl = $("#samples");
const template = $("#sample-template");
const addBtn = $("#add-sample");
const results = $("#results");
const errorBox = $("#error");

let nextId = 1;

function cards() {
  return $all("[data-sample]", listEl);
}

function syncRemoveButtons() {
  const onlyOne = cards().length <= 1;
  for (const card of cards()) {
    const btn = card.querySelector(".remove-sample");
    btn.disabled = onlyOne;
    btn.title = onlyOne ? "At least one sample is required" : "Remove this sample";
  }
}

function addSample(preset = {}) {
  const id = nextId++;
  const node = template.content.firstElementChild.cloneNode(true);
  node.dataset.sampleId = String(id);
  const labelInput = node.querySelector('[data-field="label"]');
  labelInput.value = preset.label ?? `Sample ${id}`;
  node.querySelector(".insert-legend").textContent = labelInput.value.trim() || `Sample ${id}`;
  if (preset.qubit != null) node.querySelector('[data-field="qubit"]').value = preset.qubit;
  if (preset.reads != null) node.querySelector('[data-field="reads"]').value = preset.reads;
  listEl.appendChild(node);
  syncRemoveButtons();
  return node;
}

function readSamples() {
  return cards().map((card, i) => {
    const labelRaw = card.querySelector('[data-field="label"]').value;
    const label = (labelRaw && labelRaw.trim()) || `Sample ${i + 1}`;
    card.querySelector(".insert-legend").textContent = label;
    const qubit = parseNumber(card.querySelector('[data-field="qubit"]').value);
    const reads = parseNumber(card.querySelector('[data-field="reads"]').value);
    const invalid = (qubit != null && Number.isNaN(qubit)) || (reads != null && Number.isNaN(reads));
    return { label, qubitNgPerUl: qubit, readsDesiredM: reads, invalid };
  });
}

function render() {
  const samples = readSamples();
  const volDesiredUl = parseNumber($("#vol-desired").value);
  const concDesiredNm = parseNumber($("#conc-desired").value);
  const waterTargetUl = parseNumber($("#water-target").value);

  if (samples.some((s) => s.invalid) || Number.isNaN(volDesiredUl) || Number.isNaN(concDesiredNm) || Number.isNaN(waterTargetUl)) {
    setHTML(errorBox, "All entered values must be finite numbers.");
    show(errorBox, true);
    show(results, false);
    return;
  }

  try {
    const mix = ngsMix({
      volDesiredUl,
      concDesiredNm,
      waterTargetUl,
      samples,
    });

    const work = [
      `Constants written in the workbook formulas: fragment length = ${NGS_MIX_FRAGMENT_BP} bp, 660 g·mol⁻¹·bp⁻¹`,
      `B_i = (J_i × 1 000 000) / (${NGS_MIX_FRAGMENT_BP} × ${NGS_MIX_G_PER_MOL_PER_BP})`,
    ];
    if (mix.volDesiredUl != null) work.push(`Vol desired G3 = ${formatNum(mix.volDesiredUl)} µL`);
    if (mix.concDesiredNm != null) work.push(`Conc. desired H3 = ${formatNum(mix.concDesiredNm)} nM`);
    if (mix.totalReadsM != null) work.push(`Total reads F31 = ${formatNum(mix.totalReadsM)} M`);

    const bodyRows = mix.samples
      .map((row) => {
        let concCell = "—";
        let volCell = "—";
        let moleCell = "—";
        if (row.concNm != null) {
          concCell = formatNum(row.concNm);
          work.push(
            ``,
            `${row.label}: B = (${formatNum(row.qubitNgPerUl)} ng/µL × 1 000 000) / (${NGS_MIX_FRAGMENT_BP} × ${NGS_MIX_G_PER_MOL_PER_BP})`,
            `  = ${formatNum(row.concNm)} nM`
          );
        } else if (row.missing.length) {
          concCell = `<span class="missing">Not calculated: ${escapeHtml(row.missing.filter((m) => m.includes("Qubit")).join(", ") || row.missing.join(", "))} missing</span>`;
        }
        if (row.error) {
          volCell = `<span class="missing">${escapeHtml(row.error)}</span>`;
          work.push(``, `${row.label}: ${row.error}`);
        } else if (row.volUl != null) {
          volCell = formatNum(row.volUl);
          moleCell = formatNum(row.mole);
          work.push(
            `  C = ${formatNum(mix.concDesiredNm)} nM × ${formatNum(mix.volDesiredUl)} µL × ${formatNum(row.readsDesiredM)} M / ${formatNum(mix.totalReadsM)} M / ${formatNum(row.concNm)} nM`,
            `    = ${formatNum(row.volUl)} µL`,
            `  D = ${formatNum(row.concNm)} nM × ${formatNum(row.volUl)} µL = ${formatNum(row.mole)} nM·µL`
          );
        } else if (row.missing.length) {
          volCell = `<span class="missing">Not calculated: ${escapeHtml(row.missing.join(", "))} missing</span>`;
          work.push(``, `${row.label}: volume not calculated — ${row.missing.join(", ")} missing.`);
        }
        return `<tr>
          <td>${escapeHtml(row.label)}</td>
          <td>${row.qubitNgPerUl != null ? formatNum(row.qubitNgPerUl) : "—"}</td>
          <td>${row.readsDesiredM != null ? formatNum(row.readsDesiredM) : "—"}</td>
          <td>${concCell}</td>
          <td>${volCell}</td>
          <td>${moleCell}</td>
        </tr>`;
      })
      .join("");

    let totalVolCell = "—";
    let totalReadsCell = mix.totalReadsM != null ? formatNum(mix.totalReadsM) : "—";
    let totalMoleCell = mix.totalMole != null ? formatNum(mix.totalMole) : "—";
    if (mix.totalVolUl != null) {
      totalVolCell = formatNum(mix.totalVolUl);
      work.push(``, `C31 = Σ C = ${formatNum(mix.totalVolUl)} µL`, `F31 = Σ F = ${formatNum(mix.totalReadsM)} M`);
    } else {
      work.push(``, "C31 is not calculated until every sample volume is known. That total is not invented.");
    }

    let poolNotes = "";
    if (mix.poolConcNm != null) {
      work.push(
        `H32 = (Σ D) / C31 = ${formatNum(mix.totalMole)} / ${formatNum(mix.totalVolUl)} = ${formatNum(mix.poolConcNm)} nM`,
        `J32 = ${formatNum(mix.poolConcNm)} × (${NGS_MIX_FRAGMENT_BP} × ${NGS_MIX_G_PER_MOL_PER_BP}) / 1 000 000 = ${formatNum(mix.poolConcNgPerUl)} ng/µL`
      );
    }

    let waterRows = "";
    if (mix.waterTargetUl != null && mix.totalVolUl != null) {
      const waterClass = mix.waterOverflow ? "overflow" : "";
      waterRows = `<tr>
        <td>+H2O</td>
        <td></td>
        <td></td>
        <td></td>
        <td><span class="${waterClass}">${formatNum(mix.waterUl)}</span></td>
        <td></td>
      </tr>`;
      work.push(
        ``,
        `C33 = ${formatNum(mix.waterTargetUl)} − ${formatNum(mix.totalVolUl)} = ${formatNum(mix.waterUl)} µL`,
        `The workbook writes 20 in Mixing (All)!C33; the target used here is ${formatNum(mix.waterTargetUl)} µL.`
      );
      if (mix.waterOverflow) {
        poolNotes += `<p class="warn">Water is ${formatNum(mix.waterUl)} µL: the pooled volume exceeds the water-adjustment target. That overflow is reported as a negative remainder. Sample volumes were not rescaled.</p>`;
      }
      if (mix.dilutedConcNm != null) {
        work.push(
          `H33 = H32 × C31 / (C31 + C33) = ${formatNum(mix.poolConcNm)} × ${formatNum(mix.totalVolUl)} / (${formatNum(mix.totalVolUl)} + ${formatNum(mix.waterUl)}) = ${formatNum(mix.dilutedConcNm)} nM`,
          `J33 = ${formatNum(mix.dilutedConcNm)} × (${NGS_MIX_FRAGMENT_BP} × ${NGS_MIX_G_PER_MOL_PER_BP}) / 1 000 000 = ${formatNum(mix.dilutedConcNgPerUl)} ng/µL`
        );
      }
    } else if (mix.waterTargetUl != null && mix.totalVolUl == null) {
      work.push(``, "The +H2O row is not calculated until every sample volume is known.");
    }

    let answer = "Enter Qubit concentrations and, for volumes, Vol desired, Conc. desired, and reads.";
    if (mix.poolConcNm != null) {
      answer = `Pool: ${formatNum(mix.totalVolUl)} µL at ${formatNum(mix.poolConcNm)} nM (${formatNum(mix.poolConcNgPerUl)} ng/µL)`;
      if (mix.dilutedConcNm != null) {
        answer += `. Diluted (target ${formatNum(mix.waterTargetUl)} µL): ${formatNum(mix.dilutedConcNm)} nM (${formatNum(mix.dilutedConcNgPerUl)} ng/µL)`;
      }
    } else if (mix.samples.some((s) => s.concNm != null)) {
      answer = "Concentrations from Qubit are shown. Volumes require Vol desired, Conc. desired, and reads for every sample.";
    }

    const poolLine =
      mix.poolConcNm != null
        ? `<p>Pool concentration H32 = <strong>${formatNum(mix.poolConcNm)}</strong> nM, J32 = <strong>${formatNum(mix.poolConcNgPerUl)}</strong> ng/µL.</p>`
        : "";
    const dilutedLine =
      mix.dilutedConcNm != null
        ? `<p>Diluted H33 = <strong>${formatNum(mix.dilutedConcNm)}</strong> nM, J33 = <strong>${formatNum(mix.dilutedConcNgPerUl)}</strong> ng/µL (water-adjustment target ${formatNum(mix.waterTargetUl)} µL${mix.waterTargetUl === NGS_MIX_WATER_TARGET_UL ? ", the constant in Mixing (All)!C33" : ""}).</p>`
        : "";

    setHTML(
      results,
      `<h2>Result</h2>
      <p class="answer">${escapeHtml(answer)}</p>
      <table class="mix-table">
        <thead>
          <tr>
            <th>Sample</th>
            <th>Qubit (ng/µL)</th>
            <th>Reads (M)</th>
            <th>Conc. (nM)</th>
            <th>Vol. (µL)</th>
            <th>mole (nM·µL)</th>
          </tr>
        </thead>
        <tbody>
          ${bodyRows}
          ${waterRows}
        </tbody>
        <tfoot>
          <tr>
            <td>Total</td>
            <td></td>
            <td>${totalReadsCell}</td>
            <td></td>
            <td>${totalVolCell}</td>
            <td>${totalMoleCell}</td>
          </tr>
        </tfoot>
      </table>
      ${poolLine}
      ${dilutedLine}
      ${poolNotes}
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
  addSample();
  render();
});

listEl.addEventListener("click", (ev) => {
  const btn = ev.target.closest(".remove-sample");
  if (!btn || btn.disabled) return;
  const card = btn.closest("[data-sample]");
  if (card && cards().length > 1) {
    card.remove();
    syncRemoveButtons();
    render();
  }
});

onInputs(form, render);

addSample({ label: "Sample 1" });
render();
