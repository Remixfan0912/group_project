import { DEMOS } from "./demos.js";
import { renderSequenceDiagram } from "./renderer.js";

const demoSelect = document.getElementById("demo-select");
const demoDesc = document.getElementById("demo-desc");
const titleInput = document.getElementById("title-input");
const exprInput = document.getElementById("expr-input");
const gitInput = document.getElementById("git-input");
const layoutInput = document.getElementById("layout-input");
const frameCheckbox = document.getElementById("frame-checkbox");
const renderBtn = document.getElementById("render-btn");
const swapOrderBtn = document.getElementById("swap-order-btn");
const downloadBtn = document.getElementById("download-svg-btn");
const zoomInBtn = document.getElementById("zoom-in-btn");
const zoomOutBtn = document.getElementById("zoom-out-btn");
const zoomResetBtn = document.getElementById("zoom-reset-btn");
const zoomReadout = document.getElementById("zoom-readout");
const statusBar = document.getElementById("status-bar");
const errorBox = document.getElementById("error-box");
const diagramStage = document.getElementById("diagram-stage");

let currentZoom = 1.0;
let lastResult = null;

function setZoom(scale) {
  currentZoom = Math.max(0.4, Math.min(2.5, Math.round(scale * 100) / 100));
  zoomReadout.textContent = `${Math.round(currentZoom * 100)}%`;
  const svg = diagramStage.querySelector("svg");
  if (svg && lastResult) {
    svg.style.width = `${Math.round(lastResult.scene.width * currentZoom)}px`;
    svg.style.height = "auto";
  }
}

function loadDemo(demoId) {
  const demo = DEMOS.find((d) => d.id === demoId) || DEMOS[0];
  demoSelect.value = demo.id;
  demoDesc.textContent = demo.description;
  titleInput.value = demo.spec.title || "";
  exprInput.value = demo.spec.expression || "";
  gitInput.value = JSON.stringify(
    {
      lifeline_roles: demo.spec.lifeline_roles || {},
      git: demo.spec.git || {}
    },
    null,
    2
  );
  layoutInput.value = JSON.stringify(demo.spec.external_layout || {}, null, 2);
  frameCheckbox.checked = demo.spec.external_layout?.show_diagram_frame ?? true;
  renderCurrent();
}

function renderCurrent() {
  errorBox.hidden = true;
  errorBox.textContent = "";
  try {
    const rawGitObj = gitInput.value.trim() ? JSON.parse(gitInput.value) : {};
    const gitTable = rawGitObj.git !== undefined ? rawGitObj.git : rawGitObj;
    const lifelineRoles = rawGitObj.lifeline_roles || {};
    const externalLayout = layoutInput.value.trim() ? JSON.parse(layoutInput.value) : {};
    externalLayout.show_diagram_frame = frameCheckbox.checked;

    lastResult = renderSequenceDiagram(diagramStage, {
      title: titleInput.value.trim() || "SequenceDiagram",
      expression: exprInput.value.trim(),
      git: gitTable,
      lifeline_roles: lifelineRoles,
      external_layout: externalLayout
    });

    setZoom(currentZoom);
    const { scene, document: doc } = lastResult;
    const warnCount = doc.metadata.warnings.length;
    statusBar.textContent =
      `Rendered ${scene.lifelines.length} lifelines, ${scene.messages.length} messages, ` +
      `${scene.fragments.length} fragments, ${scene.activations.length} explicit activations` +
      (warnCount ? ` (${warnCount} warning${warnCount > 1 ? "s" : ""})` : "");
  } catch (err) {
    errorBox.hidden = false;
    errorBox.textContent = err.message || String(err);
    statusBar.textContent = "Render failed — check input syntax or JSON.";
  }
}

function rotateExternalOrder() {
  try {
    const externalLayout = layoutInput.value.trim() ? JSON.parse(layoutInput.value) : {};
    const currentOrder = externalLayout.lifeline_order?.length
      ? [...externalLayout.lifeline_order]
      : (lastResult?.scene.lifelines.map((l) => l.id) || []);
    if (currentOrder.length < 2) return;
    // Rotate last two lifelines to demonstrate external layout override
    const last = currentOrder.pop();
    currentOrder.splice(Math.max(0, currentOrder.length - 1), 0, last);
    externalLayout.lifeline_order = currentOrder;
    delete externalLayout.lifeline_x;
    layoutInput.value = JSON.stringify(externalLayout, null, 2);
    renderCurrent();
  } catch (err) {
    errorBox.hidden = false;
    errorBox.textContent = `Could not rotate external order: ${err.message}`;
  }
}

function downloadSvg() {
  const svg = diagramStage.querySelector("svg");
  if (!svg) return;
  const serializer = new XMLSerializer();
  const source = serializer.serializeToString(svg);
  const blob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(titleInput.value.trim() || "sequence-diagram").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.svg`;
  a.click();
  URL.revokeObjectURL(url);
}

for (const demo of DEMOS) {
  const opt = document.createElement("option");
  opt.value = demo.id;
  opt.textContent = demo.name;
  demoSelect.appendChild(opt);
}

demoSelect.addEventListener("change", () => loadDemo(demoSelect.value));
renderBtn.addEventListener("click", renderCurrent);
frameCheckbox.addEventListener("change", renderCurrent);
swapOrderBtn.addEventListener("click", rotateExternalOrder);
downloadBtn.addEventListener("click", downloadSvg);
zoomInBtn.addEventListener("click", () => setZoom(currentZoom + 0.15));
zoomOutBtn.addEventListener("click", () => setZoom(currentZoom - 0.15));
zoomResetBtn.addEventListener("click", () => setZoom(1.0));

loadDemo(DEMOS[0].id);
