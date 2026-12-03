import { dilution } from "./calc.js";
import { $, parseNumber, formatNum, workLines, onInputs, setHTML, show } from "./ui.js";

const form = $("#form");
const results = $("#results");
const errorBox = $("#error");
const cUnitEcho = $("#c-unit-echo");

function render() {
  const cUnit = ($("#c-unit").value || "").trim() || "conc. units";
  const vUnit = ($("#v-unit").value || "").trim() || "vol. units";
  cUnitEcho.textContent = cUnit;

  const c1 = parseNumber($("#c1").value);
  const c2 = parseNumber($("#c2").value);
  const v2 = parseNumber($("#v2").value);

  try {
    if ([c1, c2, v2].some((v) => v == null)) {
      show(results, false);
      show(errorBox, false);
      return;
    }
    if ([c1, c2, v2].some((v) => Number.isNaN(v))) {
      throw new Error("C1, C2, and V2 must be finite numbers.");
    }
    const r = dilution({ c1, c2, v2 });
    const lines = [
      `V1 = (C2 × V2) / C1`,
      `   = (${formatNum(c2)} ${cUnit} × ${formatNum(v2)} ${vUnit}) / ${formatNum(c1)} ${cUnit}`,
      `   = ${formatNum(r.v1)} ${vUnit}`,
      ``,
      `V_diluent = V2 − V1 = ${formatNum(v2)} − ${formatNum(r.v1)} = ${formatNum(r.diluent)} ${vUnit}`,
    ];
    setHTML(
      results,
      `<h2>Result</h2>
      <p class="answer">${formatNum(r.v1)} <span class="unit">${cUnit === "" ? "" : vUnit} stock</span></p>
      <dl class="kv">
        <dt>Stock volume V<sub>1</sub></dt><dd>${formatNum(r.v1)} ${vUnit}</dd>
        <dt>Diluent volume</dt><dd>${formatNum(r.diluent)} ${vUnit}</dd>
        <dt>Final volume V<sub>2</sub></dt><dd>${formatNum(r.v2)} ${vUnit}</dd>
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
