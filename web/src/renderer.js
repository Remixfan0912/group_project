/**
 * Public entry point for the Browser-Based UML/SysML Sequence Diagram Renderer.
 *
 * Accepts either:
 *   1) A pre-parsed schema.json v1.0 document (from parser.py or parseProcessAlgebra), or
 *   2) A raw specification object: { expression, git, title?, lifeline_roles?, external_layout? }
 *
 * Produces a publication-quality, pure black-and-white UML 2.5.1 SVG diagram.
 */

import { parseProcessAlgebra, normalizeGitTable, ParseError } from "./paParser.js";
import { computeDiagramScene } from "./layout.js";
import {
  SVG_NS,
  VirtualSvgNode,
  createSvgRoot,
  drawDiagramFrame,
  drawLifeline,
  drawActivation,
  drawMessage,
  drawSelfMessage,
  drawCombinedFragment,
  drawReference,
  drawNote,
  getGatePosition
} from "./svgPrimitives.js";

function resolveDocument(input, options = {}) {
  if (!input || typeof input !== "object") {
    throw new Error("Renderer input must be a schema v1.0 document or { expression, git } spec");
  }
  if (input.schema_version === "1.0" && input.ast) {
    return input;
  }
  if (typeof input.expression === "string") {
    return parseProcessAlgebra(input.expression, input.git || null, {
      title: input.title ?? options.title ?? null,
      lifelineRoles: input.lifeline_roles || input.lifelineRoles || options.lifelineRoles || {},
      externalLayout: options.externalLayout || input.external_layout || input.externalLayout || null,
      strictGit: Boolean(options.strictGit)
    });
  }
  throw new Error("Input must either have schema_version='1.0' with 'ast' or an 'expression' string");
}

function paintScene(svg, scene) {
  // 1. Outer `sd <title>` frame
  if (scene.diagramFrame) {
    drawDiagramFrame(svg, scene.diagramFrame.title, scene.diagramFrame);
  }

  // 2. Lifelines (behind activations, messages, references, and notes)
  for (const ll of scene.lifelines) {
    drawLifeline(svg, ll, ll);
  }

  // 3. Explicit Execution Specifications (activation bars), outer levels first
  const sortedActivations = [...scene.activations].sort((a, b) => a.level - b.level);
  for (const act of sortedActivations) {
    drawActivation(svg, act, act);
  }

  // 4. Combined fragment frames (outer to inner)
  for (const frag of [...scene.fragments].reverse()) {
    drawCombinedFragment(svg, frag, frag);
  }

  // 5. Interaction Use (`ref`) boxes (white-filled to cleanly mask lifelines behind)
  for (const ref of scene.references) {
    drawReference(svg, ref, ref);
  }

  // 6. UML 2.5.1 messages (all 8 arrow types)
  for (const msg of scene.messages) {
    drawMessage(svg, msg);
  }

  // 7. UML Notes & annotations on top
  for (const note of scene.notes) {
    drawNote(svg, note, note);
  }
}

/**
 * Render a UML Sequence Diagram into a browser container element (or return an SVG element).
 */
export function renderSequenceDiagram(container, input, options = {}) {
  const documentObj = resolveDocument(input, options);
  const scene = computeDiagramScene(documentObj, options.externalLayout || null);
  const doc = container?.ownerDocument || (typeof globalThis.document !== "undefined" ? globalThis.document : null);
  const svg = createSvgRoot(scene.width, scene.height, scene.title, doc);

  if (container && typeof container.replaceChildren === "function") {
    container.replaceChildren(svg);
  }
  // Paint after attaching to container so browser getBBox() measures real font metrics
  paintScene(svg, scene);

  return { svg, document: documentObj, scene };
}

/**
 * Headless / portable SVG string serialization (works in both Browser and Node.js).
 */
export function renderToSvgString(input, options = {}) {
  const documentObj = resolveDocument(input, options);
  const scene = computeDiagramScene(documentObj, options.externalLayout || null);
  const svg = createSvgRoot(scene.width, scene.height, scene.title, null);
  paintScene(svg, scene);
  return {
    svgString: svg.toSvgString(),
    document: documentObj,
    scene
  };
}

export {
  SVG_NS,
  VirtualSvgNode,
  ParseError,
  parseProcessAlgebra,
  normalizeGitTable,
  computeDiagramScene,
  drawDiagramFrame,
  drawLifeline,
  drawActivation,
  drawMessage,
  drawSelfMessage,
  drawCombinedFragment,
  drawReference,
  drawNote,
  getGatePosition
};
