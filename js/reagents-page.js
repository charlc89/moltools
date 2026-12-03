import {
  reagentPreparation,
  convertFromBase,
  VOLUME_TO_L,
  postedRecipeValidation,
  buildPostedRecipe,
  postedRecipePlainText,
  postedRecipeJSON,
  parsePostedRecipeList,
  removePostedRecipe,
  POSTED_RECIPES_STORAGE_KEY,
  recipeArticleId,
  recipeNavItems,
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
const postBtn = $("#post-recipe");
const postStatus = $("#post-status");
const recipeListEl = $("#recipe-list");
const postedListEl = $("#posted-recipe-list");
const recipesEmptyEl = $("#recipes-empty");
const recipeNavEmpty = $("#recipe-nav-empty");
const recipeNavList = $("#recipe-nav-list");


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
let lastPrep = null;
let lastName = "";
let postedRecipes = loadPostedRecipes();

function loadPostedRecipes() {
  try {
    const raw = window.localStorage ? localStorage.getItem(POSTED_RECIPES_STORAGE_KEY) : null;
    return parsePostedRecipeList(raw);
  } catch {
    return [];
  }
}

function savePostedRecipes(list) {
  postedRecipes = list;
  try {
    if (window.localStorage) {
      localStorage.setItem(POSTED_RECIPES_STORAGE_KEY, JSON.stringify(list));
    }
    return true;
  } catch {
    return false;
  }
}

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

function setPostStatus(message, { ok = false, warn = false } = {}) {
  if (!message) {
    show(postStatus, false);
    postStatus.textContent = "";
    postStatus.classList.remove("ok", "warn");
    return;
  }
  postStatus.textContent = message;
  postStatus.classList.toggle("ok", ok);
  postStatus.classList.toggle("warn", warn);
  show(postStatus, true);
}

function currentPreparation() {
  const name = $("#prep-name").value;
  const volVal = parseNumber($("#final-volume").value);
  const volUnit = $("#final-volume-unit").value;
  const raw = cards().map((card, i) => readComponent(card, i));
  if (volVal == null || raw.length < 1 || Number.isNaN(volVal) || raw.some((c) => c.invalid)) {
    return { name, prep: null, error: raw.some((c) => c.invalid) || Number.isNaN(volVal) ? "All entered values must be finite numbers." : null };
  }
  const prep = reagentPreparation({
    name,
    finalVolume: { value: volVal, unit: volUnit },
    components: raw,
  });
  return { name, prep };
}

function filenameFor(recipe) {
  const slug = String(recipe.name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `${slug || "recipe"}.json`;
}

function articleId(recipe) {
  return recipeArticleId(recipe);
}

function componentAmountText(row, volUnit) {
  if (row.mode === "solid") return formatMassG(row.massG);
  const vOut = convertFromBase(row.volumeL, volUnit, VOLUME_TO_L);
  return `${formatNum(vOut)} ${uLabel(volUnit)}`;
}

function componentInputsText(row) {
  if (row.mode === "solid") {
    const parts = [];
    if (row.finalConc) parts.push(`c = ${formatNum(row.finalConc.value)} ${uLabel(row.finalConc.unit)}`);
    if (row.mw) parts.push(`MW = ${formatNum(row.mw.value)} ${uLabel(row.mw.unit)}`);
    return parts.join("; ");
  }
  const parts = [];
  if (row.stockConc) parts.push(`C1 = ${formatNum(row.stockConc.value)} ${uLabel(row.stockConc.unit)}`);
  if (row.finalConc) parts.push(`C2 = ${formatNum(row.finalConc.value)} ${uLabel(row.finalConc.unit)}`);
  return parts.join("; ");
}

function collectVisibleRecipes() {
  return [...document.querySelectorAll("#recipes article.recipe")].map((el) => ({
    id: el.id || el.dataset.recipeId || "",
    name: (el.querySelector("h3")?.textContent || "").trim(),
  }));
}

function markCurrentRecipeNav() {
  const hash = location.hash || "";
  for (const link of $all("a[href^='#']", recipeNavList)) {
    if (link.getAttribute("href") === hash) {
      link.setAttribute("aria-current", "location");
    } else {
      link.removeAttribute("aria-current");
    }
  }
}

function renderRecipeNav() {
  const items = recipeNavItems(collectVisibleRecipes());
  if (!items.length) {
    show(recipeNavEmpty, true);
    recipeNavList.hidden = true;
    setHTML(recipeNavList, "");
    return;
  }
  show(recipeNavEmpty, false);
  recipeNavList.hidden = false;
  setHTML(
    recipeNavList,
    items
      .map(
        (item) =>
          `<li><a href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a></li>`
      )
      .join("")
  );
  markCurrentRecipeNav();
}

function syncRecipeHash() {
  if (location.hash) {
    const id = decodeURIComponent(location.hash.slice(1));
    if (!document.getElementById(id)) {
      history.replaceState(null, "", `${location.pathname}${location.search}`);
    }
  }
  markCurrentRecipeNav();
}

function renderRecipeList() {
  const publicCount = recipeListEl.querySelectorAll("article.recipe:not([data-recipe-posted='true'])").length;
  if (!postedRecipes.length) {
    setHTML(postedListEl, "");
  } else {
  const articles = postedRecipes
    .map((recipe) => {
      const volUnit = recipe.finalVolume.unit;
      const rows = recipe.components
        .map((row) => {
          const modeLabel = row.mode === "solid" ? "Solid / from formula weight" : "From a stock solution";
          return `<tr>
            <td>${escapeHtml(row.label)}</td>
            <td>${escapeHtml(modeLabel)}</td>
            <td>${escapeHtml(componentInputsText(row))}</td>
            <td>${escapeHtml(componentAmountText(row, volUnit))}</td>
          </tr>`;
        })
        .join("");
      const waterOut = convertFromBase(recipe.waterL, volUnit, VOLUME_TO_L);
      const waterCell = `<span class="${recipe.waterOverflow ? "overflow" : ""}">${formatNum(waterOut)} ${uLabel(volUnit)}</span>`;
      const overflowNote = recipe.waterOverflow
        ? `<p class="recipe-notes warn">Water is ${formatNum(waterOut)} ${uLabel(volUnit)}: the stock volumes exceed the final volume. That overflow is reported as a negative remainder. Component amounts were not rescaled.</p>`
        : "";
      return `<article class="recipe" id="${escapeHtml(articleId(recipe))}" data-recipe-id="${escapeHtml(recipe.id)}" data-recipe-posted="true" tabindex="-1">
        <h3>${escapeHtml(recipe.name)}</h3>
        <p class="recipe-source">${escapeHtml(recipe.originLabel)}</p>
        <p>Final volume: <strong>${formatNum(recipe.finalVolume.value)} ${uLabel(volUnit)}</strong></p>
        <table class="recipe-components">
          <thead>
            <tr>
              <th>Component</th>
              <th>Mode</th>
              <th>Inputs</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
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
              <td>${formatNum(recipe.finalVolume.value)} ${uLabel(volUnit)}</td>
            </tr>
          </tfoot>
        </table>
        ${overflowNote}
        <div class="recipe-actions">
          <button type="button" class="secondary copy-recipe">Copy text</button>
          <button type="button" class="secondary download-recipe">Download JSON</button>
          <button type="button" class="secondary remove-recipe">Remove</button>
        </div>
      </article>`;
    })
    .join("");
  setHTML(postedListEl, articles);
  }
  const hasAny = publicCount + postedRecipes.length > 0;
  recipeListEl.dataset.recipes = hasAny ? (postedRecipes.length ? "posted" : "present") : "empty";
  if (recipesEmptyEl) show(recipesEmptyEl, !hasAny);
  renderRecipeNav();
  syncRecipeHash();
}

function recipeById(id) {
  return postedRecipes.find((r) => r.id === id);
}

async function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.left = "-9999px";
  document.body.appendChild(area);
  area.select();
  document.execCommand("copy");
  area.remove();
}

function downloadText(filename, text, type = "application/json") {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function newRecipeId() {
  const rand = Math.random().toString(36).slice(2, 8);
  return `r-${Date.now().toString(36)}-${rand}`;
}

function postCurrentRecipe() {
  let name;
  let prep;
  try {
    for (const card of cards()) syncModeFields(card);
    const current = currentPreparation();
    name = current.name;
    prep = current.prep;
    if (current.error) throw new Error(current.error);
  } catch (err) {
    setPostStatus(err.message, { warn: true });
    return;
  }
  const check = postedRecipeValidation(prep, { name });
  if (!check.ok) {
    setPostStatus(`Cannot post recipe: ${check.missing.join("; ")}. Nothing was invented.`, { warn: true });
    return;
  }
  const recipe = buildPostedRecipe(prep, {
    name,
    id: newRecipeId(),
    postedAt: new Date().toISOString(),
  });
  const persisted = savePostedRecipes([...postedRecipes, recipe]);
  renderRecipeList();
  const confirm = persisted
    ? `Posted “${recipe.name}” to Recipes on this browser.`
    : `Posted “${recipe.name}” to Recipes for this session, but this browser blocked localStorage, so it may not remain after a reload.`;
  setPostStatus(confirm, { ok: true });
  const el = document.getElementById(articleId(recipe));
  if (el) {
    const hash = `#${articleId(recipe)}`;
    if (location.hash !== hash) {
      history.replaceState(null, "", `${location.pathname}${location.search}${hash}`);
    }
    markCurrentRecipeNav();
    el.scrollIntoView({ block: "nearest" });
  }
}

function render() {
  for (const card of cards()) syncModeFields(card);

  lastPrep = null;
  lastName = $("#prep-name").value;

  try {
    const current = currentPreparation();
    lastName = current.name;
    if (!current.prep) {
      show(results, false);
      if (current.error) {
        setHTML(errorBox, current.error);
        show(errorBox, true);
      } else {
        show(errorBox, false);
      }
      return;
    }
    const prep = current.prep;
    lastPrep = prep;
    const volVal = prep.finalVolume.value;
    const volUnit = prep.finalVolume.unit;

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
      <div class="btn-row">
        <button type="button" class="post-recipe-again">Post recipe</button>
      </div>
      <h3>Substitution</h3>
      ${workLines(work)}`
    );
    show(errorBox, false);
    show(results, true);
  } catch (err) {
    lastPrep = null;
    setHTML(errorBox, err.message);
    show(errorBox, true);
    show(results, false);
  }
}

addBtn.addEventListener("click", () => {
  addComponent();
  render();
});

postBtn.addEventListener("click", postCurrentRecipe);

results.addEventListener("click", (ev) => {
  if (ev.target.closest(".post-recipe-again")) postCurrentRecipe();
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

recipeListEl.addEventListener("click", async (ev) => {
  const article = ev.target.closest("[data-recipe-id]");
  if (!article) return;
  const recipe = recipeById(article.dataset.recipeId);
  if (!recipe) return;
  if (ev.target.closest(".copy-recipe")) {
    try {
      await copyText(postedRecipePlainText(recipe));
      setPostStatus(`Copied “${recipe.name}” as plain text.`, { ok: true });
    } catch {
      setPostStatus("Could not copy to the clipboard.", { warn: true });
    }
    return;
  }
  if (ev.target.closest(".download-recipe")) {
    downloadText(filenameFor(recipe), postedRecipeJSON(recipe), "application/json");
    setPostStatus(`Downloaded “${recipe.name}” as JSON.`, { ok: true });
    return;
  }
  if (ev.target.closest(".remove-recipe")) {
    savePostedRecipes(removePostedRecipe(postedRecipes, recipe.id));
    renderRecipeList();
    setPostStatus(`Removed “${recipe.name}” from the list on this browser.`, { ok: true });
  }
});

onInputs(form, () => {
  setPostStatus("");
  render();
});

window.addEventListener("hashchange", markCurrentRecipeNav);

recipeNavList.addEventListener("click", (ev) => {
  const link = ev.target.closest("a[href^='#']");
  if (!link) return;
  const id = decodeURIComponent((link.getAttribute("href") || "").slice(1));
  const el = document.getElementById(id);
  if (el) {
    // Let the hash update, then keep the article reachable for keyboard users.
    queueMicrotask(() => {
      markCurrentRecipeNav();
      if (typeof el.focus === "function") el.focus({ preventScroll: true });
    });
  }
});

addComponent({ label: "Component 1", mode: "solid" });
renderRecipeList();
render();
if (location.hash) {
  const el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (el) el.scrollIntoView({ block: "start" });
}
