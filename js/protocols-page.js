import {
  postedProtocolValidation,
  buildPostedProtocol,
  postedProtocolPlainText,
  postedProtocolJSON,
  parsePostedProtocolList,
  removePostedProtocol,
  POSTED_PROTOCOLS_STORAGE_KEY,
  protocolArticleId,
  protocolNavItems,
} from "./calc.js";
import { $, $all, setHTML, show, escapeHtml } from "./ui.js";

const form = $("#form");
const materialsEl = $("#materials");
const stepsEl = $("#steps");
const materialTemplate = $("#material-template");
const stepTemplate = $("#step-template");
const addMaterialBtn = $("#add-material");
const addStepBtn = $("#add-step");
const postBtn = $("#post-protocol");
const postStatus = $("#post-status");
const protocolListEl = $("#protocol-list");
const postedListEl = $("#posted-protocol-list");
const protocolsEmptyEl = $("#protocols-empty");
const protocolNavEmpty = $("#protocol-nav-empty");
const protocolNavList = $("#protocol-nav-list");

let postedProtocols = loadPostedProtocols();

function loadPostedProtocols() {
  try {
    const raw = window.localStorage ? localStorage.getItem(POSTED_PROTOCOLS_STORAGE_KEY) : null;
    return parsePostedProtocolList(raw);
  } catch {
    return [];
  }
}

function savePostedProtocols(list) {
  postedProtocols = list;
  try {
    if (window.localStorage) {
      localStorage.setItem(POSTED_PROTOCOLS_STORAGE_KEY, JSON.stringify(list));
    }
    return true;
  } catch {
    return false;
  }
}

function materialRows() {
  return $all("[data-material]", materialsEl);
}

function stepRows() {
  return $all("[data-step]", stepsEl);
}

function fieldValue(row, field) {
  const el = row.querySelector(`[data-field="${field}"]`);
  return el ? el.value : "";
}

function addMaterial() {
  const node = materialTemplate.content.firstElementChild.cloneNode(true);
  materialsEl.appendChild(node);
}

function addStep() {
  const node = stepTemplate.content.firstElementChild.cloneNode(true);
  stepsEl.appendChild(node);
  syncStepControls();
}

function syncStepControls() {
  const rows = stepRows();
  rows.forEach((row, i) => {
    const indexEl = row.querySelector(".step-index");
    if (indexEl) indexEl.textContent = String(i + 1);
    const up = row.querySelector(".move-step-up");
    const down = row.querySelector(".move-step-down");
    if (up) up.disabled = i === 0;
    if (down) down.disabled = i === rows.length - 1;
  });
}

function readDraft() {
  return {
    title: $("#protocol-title").value,
    source: $("#protocol-source").value,
    notes: $("#protocol-notes").value,
    materials: materialRows().map((row) => ({
      name: fieldValue(row, "name"),
      amount: fieldValue(row, "amount"),
      note: fieldValue(row, "note"),
    })),
    steps: stepRows().map((row) => fieldValue(row, "text")),
  };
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

function filenameFor(protocol) {
  const slug = String(protocol.title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `${slug || "protocol"}.json`;
}

function collectVisibleProtocols() {
  return [...document.querySelectorAll("#protocols article.protocol")].map((el) => ({
    id: el.id || el.dataset.protocolId || "",
    title: (el.querySelector("h3")?.textContent || "").trim(),
  }));
}

function markCurrentProtocolNav() {
  const hash = location.hash || "";
  for (const link of $all("a[href^='#']", protocolNavList)) {
    if (link.getAttribute("href") === hash) {
      link.setAttribute("aria-current", "location");
    } else {
      link.removeAttribute("aria-current");
    }
  }
}

function renderProtocolNav() {
  const items = protocolNavItems(collectVisibleProtocols());
  if (!items.length) {
    show(protocolNavEmpty, true);
    protocolNavList.hidden = true;
    setHTML(protocolNavList, "");
    return;
  }
  show(protocolNavEmpty, false);
  protocolNavList.hidden = false;
  setHTML(
    protocolNavList,
    items
      .map(
        (item) =>
          `<li><a href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a></li>`
      )
      .join("")
  );
  markCurrentProtocolNav();
}

function syncProtocolHash() {
  if (location.hash) {
    const id = decodeURIComponent(location.hash.slice(1));
    if (!document.getElementById(id)) {
      history.replaceState(null, "", `${location.pathname}${location.search}`);
    }
  }
  markCurrentProtocolNav();
}

function materialsTable(protocol) {
  if (!protocol.materials || !protocol.materials.length) {
    return `<p class="protocol-materials-empty">No materials listed.</p>`;
  }
  const rows = protocol.materials
    .map(
      (row) => `<tr>
        <td>${escapeHtml(row.name)}</td>
        <td>${escapeHtml(row.amount)}</td>
        <td>${escapeHtml(row.note)}</td>
      </tr>`
    )
    .join("");
  return `<table class="protocol-materials">
    <thead>
      <tr>
        <th>Material</th>
        <th>Amount</th>
        <th>Note</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>`;
}

function stepsList(protocol) {
  const items = (protocol.steps || [])
    .map((step) => `<li>${escapeHtml(step)}</li>`)
    .join("");
  return `<ol class="protocol-steps">${items}</ol>`;
}

function renderProtocolList() {
  const publicCount = protocolListEl.querySelectorAll(
    "article.protocol:not([data-protocol-posted='true'])"
  ).length;
  if (!postedProtocols.length) {
    setHTML(postedListEl, "");
  } else {
    const articles = postedProtocols
      .map((protocol) => {
        const sourceBlock = protocol.source
          ? `<p class="protocol-source">Source (user-entered): ${escapeHtml(protocol.source)}</p>`
          : "";
        const notesBlock = protocol.notes
          ? `<p class="protocol-notes">${escapeHtml(protocol.notes)}</p>`
          : "";
        return `<article class="protocol" id="${escapeHtml(protocolArticleId(protocol))}" data-protocol-id="${escapeHtml(protocol.id)}" data-protocol-posted="true" tabindex="-1">
        <h3>${escapeHtml(protocol.title)}</h3>
        <p class="protocol-origin">${escapeHtml(protocol.originLabel)}</p>
        ${sourceBlock}
        <h4>Materials</h4>
        ${materialsTable(protocol)}
        <h4>Steps</h4>
        ${stepsList(protocol)}
        ${notesBlock}
        <div class="protocol-actions">
          <button type="button" class="secondary copy-protocol">Copy text</button>
          <button type="button" class="secondary download-protocol">Download JSON</button>
          <button type="button" class="secondary remove-protocol">Remove</button>
        </div>
      </article>`;
      })
      .join("");
    setHTML(postedListEl, articles);
  }
  const hasAny = publicCount + postedProtocols.length > 0;
  protocolListEl.dataset.protocols = hasAny ? (postedProtocols.length ? "posted" : "present") : "empty";
  if (protocolsEmptyEl) show(protocolsEmptyEl, !hasAny);
  renderProtocolNav();
  syncProtocolHash();
}

function protocolById(id) {
  return postedProtocols.find((p) => p.id === id);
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

function newProtocolId() {
  const rand = Math.random().toString(36).slice(2, 8);
  return `p-${Date.now().toString(36)}-${rand}`;
}

function postCurrentProtocol() {
  const draft = readDraft();
  const check = postedProtocolValidation(draft);
  if (!check.ok) {
    setPostStatus(`Cannot post protocol: ${check.missing.join("; ")}. Nothing was invented.`, {
      warn: true,
    });
    return;
  }
  const protocol = buildPostedProtocol(draft, {
    id: newProtocolId(),
    postedAt: new Date().toISOString(),
  });
  const persisted = savePostedProtocols([...postedProtocols, protocol]);
  renderProtocolList();
  const confirm = persisted
    ? `Posted “${protocol.title}” to Protocols on this browser.`
    : `Posted “${protocol.title}” to Protocols for this session, but this browser blocked localStorage, so it may not remain after a reload.`;
  setPostStatus(confirm, { ok: true });
  const el = document.getElementById(protocolArticleId(protocol));
  if (el) {
    const hash = `#${protocolArticleId(protocol)}`;
    if (location.hash !== hash) {
      history.replaceState(null, "", `${location.pathname}${location.search}${hash}`);
    }
    markCurrentProtocolNav();
    el.scrollIntoView({ block: "nearest" });
  }
}

addMaterialBtn.addEventListener("click", () => {
  addMaterial();
});

addStepBtn.addEventListener("click", () => {
  addStep();
});

postBtn.addEventListener("click", postCurrentProtocol);

materialsEl.addEventListener("click", (ev) => {
  const btn = ev.target.closest(".remove-material");
  if (!btn) return;
  const row = btn.closest("[data-material]");
  if (row) row.remove();
});

stepsEl.addEventListener("click", (ev) => {
  const row = ev.target.closest("[data-step]");
  if (!row) return;
  if (ev.target.closest(".remove-step")) {
    row.remove();
    syncStepControls();
    return;
  }
  if (ev.target.closest(".move-step-up")) {
    const prev = row.previousElementSibling;
    if (prev) stepsEl.insertBefore(row, prev);
    syncStepControls();
    return;
  }
  if (ev.target.closest(".move-step-down")) {
    const next = row.nextElementSibling;
    if (next) stepsEl.insertBefore(next, row);
    syncStepControls();
  }
});

postedListEl.addEventListener("click", async (ev) => {
  const article = ev.target.closest("[data-protocol-id]");
  if (!article) return;
  const protocol = protocolById(article.dataset.protocolId);
  if (!protocol) return;
  if (ev.target.closest(".copy-protocol")) {
    try {
      await copyText(postedProtocolPlainText(protocol));
      setPostStatus(`Copied “${protocol.title}” as plain text.`, { ok: true });
    } catch {
      setPostStatus("Could not copy to the clipboard.", { warn: true });
    }
    return;
  }
  if (ev.target.closest(".download-protocol")) {
    downloadText(filenameFor(protocol), postedProtocolJSON(protocol), "application/json");
    setPostStatus(`Downloaded “${protocol.title}” as JSON.`, { ok: true });
    return;
  }
  if (ev.target.closest(".remove-protocol")) {
    savePostedProtocols(removePostedProtocol(postedProtocols, protocol.id));
    renderProtocolList();
    setPostStatus(`Removed “${protocol.title}” from the list on this browser.`, { ok: true });
  }
});

window.addEventListener("hashchange", markCurrentProtocolNav);

protocolNavList.addEventListener("click", (ev) => {
  const link = ev.target.closest("a[href^='#']");
  if (!link) return;
  const id = decodeURIComponent((link.getAttribute("href") || "").slice(1));
  const el = document.getElementById(id);
  if (el) {
    queueMicrotask(() => {
      markCurrentProtocolNav();
      if (typeof el.focus === "function") el.focus({ preventScroll: true });
    });
  }
});

form.addEventListener("input", () => {
  if (postStatus.classList.contains("warn")) setPostStatus("");
});

addMaterial();
addStep();
syncStepControls();
renderProtocolList();
if (location.hash) {
  const el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (el) el.scrollIntoView({ block: "start" });
}
