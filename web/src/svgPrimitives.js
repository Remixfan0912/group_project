/**
 * Publication-quality, pure black-and-white UML 2.5.1 SVG drawing primitives.
 *
 * Strictly adheres to:
 * - Completely white background (#FFFFFF)
 * - Pure black lines, text, arrowheads, and frames (#000000)
 * - No colored decorations, gradients, or shadows
 * - Complete separation of layout coordinates from drawing primitives
 *
 * Works in both real browser SVG DOM and headless Node.js (via VirtualSvgNode).
 */

export const SVG_NS = "http://www.w3.org/2000/svg";
export const INK = "#000000";
export const PAPER = "#FFFFFF";
export const FONT_FAMILY = "Arial, Helvetica, sans-serif";

const SUPPORTED_MESSAGE_TYPES = new Set([
  "synchronous", "asynchronous", "reply", "self",
  "create", "destroy", "found", "lost"
]);

const SUPPORTED_FRAGMENT_OPERATORS = new Set([
  "alt", "par", "loop", "opt", "break", "critical",
  "neg", "assert", "ignore", "consider", "strict", "seq"
]);

/**
 * Lightweight virtual SVG DOM element for headless serialization & Node testing.
 */
export class VirtualSvgNode {
  constructor(tag) {
    this.localName = tag;
    this.namespaceURI = SVG_NS;
    this.attributes = new Map();
    this.children = [];
    this.textContent = "";
    this.parentNode = null;
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }

  getAttribute(name) {
    return this.attributes.get(name) ?? null;
  }

  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  insertBefore(newNode, refNode) {
    newNode.parentNode = this;
    const idx = this.children.indexOf(refNode);
    if (idx === -1) this.children.push(newNode);
    else this.children.splice(idx, 0, newNode);
    return newNode;
  }

  remove() {
    if (!this.parentNode) return;
    const idx = this.parentNode.children.indexOf(this);
    if (idx !== -1) this.parentNode.children.splice(idx, 1);
    this.parentNode = null;
  }

  toSvgString() {
    const attrs = [...this.attributes.entries()]
      .map(([k, v]) => ` ${k}="${escapeXml(v)}"`)
      .join("");
    if (this.children.length === 0 && !this.textContent) {
      return `<${this.localName}${attrs}/>`;
    }
    const inner = this.children.length > 0
      ? this.children.map((c) => c.toSvgString()).join("")
      : escapeXml(this.textContent);
    return `<${this.localName}${attrs}>${inner}</${this.localName}>`;
  }
}

function escapeXml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function createSvgRoot(width, height, title = "UML Sequence Diagram", doc = null) {
  const root = createSvgElement(doc, "svg", {
    xmlns: SVG_NS,
    viewBox: `0 0 ${width} ${height}`,
    width,
    height,
    role: "img",
    "aria-label": title
  });
  root.appendChild(createSvgElement(doc, "rect", {
    x: 0,
    y: 0,
    width,
    height,
    fill: PAPER,
    stroke: "none"
  }));
  return root;
}

export function createSvgElement(doc, tag, attributes = {}) {
  const el = doc && typeof doc.createElementNS === "function"
    ? doc.createElementNS(SVG_NS, tag)
    : new VirtualSvgNode(tag);
  for (const [k, v] of Object.entries(attributes)) {
    if (v !== undefined && v !== null) el.setAttribute(k, String(v));
  }
  return el;
}

function docOf(svg) {
  return svg && svg.ownerDocument ? svg.ownerDocument : null;
}

/**
 * Estimate or measure rendered text width in SVG pixels.
 */
export function estimateTextWidth(text, fontSize = 13, bold = false) {
  const s = String(text ?? "");
  let units = 0;
  for (const ch of s) {
    if (/[\u4e00-\u9fff\u3000-\u303f]/.test(ch)) units += 1.0;
    else if (/[MW@%#&]/.test(ch)) units += 0.85;
    else if (/[ilI1.,:;|!()\[\] ]/.test(ch)) units += 0.35;
    else units += 0.6;
  }
  return Math.ceil(units * fontSize * (bold ? 1.06 : 1.0));
}

function measureLabelWidth(textEl, text, fontSize, bold) {
  try {
    if (typeof textEl.getBBox === "function") {
      const w = textEl.getBBox().width;
      if (Number.isFinite(w) && w > 0) return w;
    }
  } catch {
    // Fallback when SVG is not attached to a visible layout tree
  }
  return estimateTextWidth(text, fontSize, bold);
}

export function wrapTextLines(text, maxChars = 48) {
  const rawLines = String(text ?? "").split(/\r?\n/);
  const out = [];
  for (const raw of rawLines) {
    if (raw.length <= maxChars) {
      out.push(raw);
      continue;
    }
    const words = raw.split(/\s+/);
    let current = "";
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= maxChars) {
        current += " " + word;
      } else {
        out.push(current);
        current = word;
      }
    }
    if (current) out.push(current);
  }
  return out.length ? out : [""];
}

function appendHaloText(parent, doc, lines, { x, y, fontSize = 13, anchor = "middle", bold = false, lineHeight = 16 }) {
  const startY = y - (lines.length - 1) * lineHeight;
  lines.forEach((line, i) => {
    const textEl = createSvgElement(doc, "text", {
      x,
      y: startY + i * lineHeight,
      "text-anchor": anchor,
      "font-family": FONT_FAMILY,
      "font-size": fontSize,
      ...(bold ? { "font-weight": "bold" } : {}),
      fill: INK,
      stroke: PAPER,
      "stroke-width": 4,
      "paint-order": "stroke",
      "stroke-linejoin": "round"
    });
    textEl.textContent = line;
    parent.appendChild(textEl);
  });
}

function drawPentagonTab(group, doc, { x, y, width, height = 24, notch = 10 }) {
  return createSvgElement(doc, "path", {
    d: `M ${x} ${y} H ${x + width} V ${y + height - notch} L ${x + width - notch} ${y + height} H ${x} Z`,
    fill: PAPER,
    stroke: INK,
    "stroke-width": 1.3
  });
}

function drawArrowhead(group, doc, tipX, y, direction, filled) {
  const backX = tipX - direction * 11;
  if (filled) {
    group.appendChild(createSvgElement(doc, "polygon", {
      points: `${tipX},${y} ${backX},${y - 5} ${backX},${y + 5}`,
      fill: INK,
      stroke: INK,
      "stroke-width": 1
    }));
  } else {
    group.appendChild(createSvgElement(doc, "polyline", {
      points: `${backX},${y - 5} ${tipX},${y} ${backX},${y + 5}`,
      fill: "none",
      stroke: INK,
      "stroke-width": 1.5,
      "stroke-linecap": "round",
      "stroke-linejoin": "round"
    }));
  }
}

/**
 * Draw the outer UML sequence diagram frame (`sd <title>`).
 */
export function drawDiagramFrame(svg, title, geometry) {
  const { x, y, width, height } = geometry;
  const doc = docOf(svg);
  const group = createSvgElement(doc, "g", { class: "sd-frame" });
  svg.appendChild(group);

  group.appendChild(createSvgElement(doc, "rect", {
    x, y, width, height,
    fill: PAPER,
    stroke: INK,
    "stroke-width": 1.4
  }));

  const labelText = `sd ${title}`;
  const label = createSvgElement(doc, "text", {
    x: x + 10,
    y: y + 17,
    "font-family": FONT_FAMILY,
    "font-size": 14,
    "font-weight": "bold",
    fill: INK
  });
  label.textContent = labelText;
  group.appendChild(label);

  const tabWidth = geometry.tabWidth ?? Math.min(width - 10, Math.max(72, measureLabelWidth(label, labelText, 14, true) + 28));
  const tab = drawPentagonTab(group, doc, { x, y, width: tabWidth, height: 25, notch: 10 });
  group.insertBefore(tab, label);
  return group;
}

/**
 * Draw a UML lifeline (header box or black-and-white actor stick figure + dashed vertical line).
 */
export function drawLifeline(svg, lifeline, geometry) {
  const { x, headerY, headerWidth, headerHeight = 40, endY } = geometry;
  const doc = docOf(svg);
  const group = createSvgElement(doc, "g", {
    class: "lifeline",
    "data-lifeline-id": lifeline.id
  });

  // Dashed lifeline stem first so header cleanly covers top
  const stemStartY = headerY + headerHeight;
  if (endY > stemStartY) {
    group.appendChild(createSvgElement(doc, "line", {
      x1: x,
      y1: stemStartY,
      x2: x,
      y2: endY,
      stroke: INK,
      "stroke-width": 1.2,
      "stroke-dasharray": "6 4"
    }));
  }

  if (lifeline.role === "actor") {
    // Crisp black-and-white UML Actor stick figure
    const headCy = headerY + 8;
    group.appendChild(createSvgElement(doc, "circle", {
      cx: x, cy: headCy, r: 6.5, fill: PAPER, stroke: INK, "stroke-width": 1.4
    }));
    group.appendChild(createSvgElement(doc, "path", {
      d: `M ${x} ${headCy + 6.5} V ${headerY + 25} M ${x - 10} ${headerY + 18} H ${x + 10} M ${x} ${headerY + 25} L ${x - 8} ${headerY + 34} M ${x} ${headerY + 25} L ${x + 8} ${headerY + 34}`,
      fill: "none", stroke: INK, "stroke-width": 1.4, "stroke-linecap": "round"
    }));
    const nameEl = createSvgElement(doc, "text", {
      x,
      y: headerY + headerHeight + 14,
      "text-anchor": "middle",
      "font-family": FONT_FAMILY,
      "font-size": 13,
      "font-weight": "bold",
      fill: INK,
      stroke: PAPER,
      "stroke-width": 4,
      "paint-order": "stroke"
    });
    nameEl.textContent = lifeline.name;
    group.appendChild(nameEl);
  } else {
    group.appendChild(createSvgElement(doc, "rect", {
      x: x - headerWidth / 2,
      y: headerY,
      width: headerWidth,
      height: headerHeight,
      fill: PAPER,
      stroke: INK,
      "stroke-width": 1.4
    }));

    const showStereo = lifeline.role && lifeline.role !== "participant";
    if (showStereo) {
      const stereo = createSvgElement(doc, "text", {
        x,
        y: headerY + 15,
        "text-anchor": "middle",
        "font-family": FONT_FAMILY,
        "font-size": 11,
        fill: INK
      });
      stereo.textContent = `«${lifeline.role}»`;
      group.appendChild(stereo);
    }

    const nameEl = createSvgElement(doc, "text", {
      x,
      y: showStereo ? headerY + 31 : headerY + headerHeight / 2 + 5,
      "text-anchor": "middle",
      "font-family": FONT_FAMILY,
      "font-size": 13,
      "font-weight": "bold",
      fill: INK
    });
    nameEl.textContent = lifeline.name;
    group.appendChild(nameEl);
  }

  svg.appendChild(group);
  return group;
}

/**
 * Draw an explicit execution specification (activation bar).
 * Supports nested activations via `level` (0 = base, 1+ = offset right).
 */
export function drawActivation(svg, activation, geometry) {
  const { x, startY, endY, width = 12, level = 0 } = geometry;
  const doc = docOf(svg);
  const offsetX = x - width / 2 + level * 6;
  const height = Math.max(16, endY - startY);
  const rect = createSvgElement(doc, "rect", {
    class: "activation-bar",
    "data-lifeline-id": activation.lifeline,
    "data-level": level,
    x: offsetX,
    y: startY,
    width,
    height,
    fill: PAPER,
    stroke: INK,
    "stroke-width": 1.3
  });
  svg.appendChild(rect);
  return rect;
}

/**
 * Draw a UML self-message bending out from and returning to the same lifeline.
 */
export function drawSelfMessage(svg, {
  x,
  y,
  label = "",
  side = "right",
  loopWidth = 48,
  loopHeight = 30,
  asynchronous = false
}) {
  const doc = docOf(svg);
  const sign = side === "left" ? -1 : 1;
  const bendX = x + sign * loopWidth;
  const returnY = y + loopHeight;

  const group = createSvgElement(doc, "g", {
    class: "uml-message",
    "data-message-type": "self"
  });

  group.appendChild(createSvgElement(doc, "path", {
    d: `M ${x} ${y} H ${bendX} V ${returnY} H ${x}`,
    fill: "none",
    stroke: INK,
    "stroke-width": 1.5
  }));

  drawArrowhead(group, doc, x, returnY, -sign, !asynchronous);

  if (label) {
    const lines = wrapTextLines(label, 34);
    appendHaloText(group, doc, lines, {
      x: side === "left" ? bendX - 6 : x + 8,
      y: y - 7,
      anchor: side === "left" ? "end" : "start",
      fontSize: 12.5
    });
  }

  svg.appendChild(group);
  return group;
}

/**
 * Draw any of the 8 UML 2.5.1 sequence diagram message types:
 * synchronous, asynchronous, reply, self, create, destroy, found, lost.
 */
export function drawMessage(svg, {
  type = "synchronous",
  fromX,
  toX,
  y,
  label = "",
  labelX,
  side = "right",
  targetHeaderWidth = 110
}) {
  if (!SUPPORTED_MESSAGE_TYPES.has(type)) {
    throw new Error(`Unsupported UML message type: ${type}`);
  }
  if (type === "self") {
    return drawSelfMessage(svg, { x: fromX, y, label, side });
  }

  const doc = docOf(svg);
  const group = createSvgElement(doc, "g", {
    class: "uml-message",
    "data-message-type": type
  });

  const direction = toX >= fromX ? 1 : -1;
  const endX = type === "create" ? toX - direction * (targetHeaderWidth / 2) : toX;
  const dashed = type === "reply" || type === "create";

  // Line segment (stop slightly before filled/open circle for found/lost)
  const lineStartX = type === "found" ? fromX + direction * 5 : fromX;
  const lineEndX = type === "lost" ? endX - direction * 5 : type === "destroy" ? endX - direction * 10 : endX;

  group.appendChild(createSvgElement(doc, "line", {
    x1: lineStartX,
    y1: y,
    x2: lineEndX,
    y2: y,
    stroke: INK,
    "stroke-width": 1.5,
    ...(dashed ? { "stroke-dasharray": "6 4" } : {})
  }));

  if (type === "found") {
    group.appendChild(createSvgElement(doc, "circle", {
      cx: fromX, cy: y, r: 5.5, fill: INK
    }));
    drawArrowhead(group, doc, endX, y, direction, true);
  } else if (type === "lost") {
    drawArrowhead(group, doc, endX - direction * 6, y, direction, true);
    group.appendChild(createSvgElement(doc, "circle", {
      cx: endX, cy: y, r: 5.5, fill: INK
    }));
  } else if (type === "destroy") {
    drawArrowhead(group, doc, endX - direction * 10, y, direction, true);
    group.appendChild(createSvgElement(doc, "path", {
      d: `M ${toX - 9} ${y - 9} L ${toX + 9} ${y + 9} M ${toX - 9} ${y + 9} L ${toX + 9} ${y - 9}`,
      fill: "none",
      stroke: INK,
      "stroke-width": 2.2,
      "stroke-linecap": "round"
    }));
  } else {
    drawArrowhead(group, doc, endX, y, direction, type === "synchronous");
  }

  if (label) {
    const spanWidth = Math.abs(endX - fromX);
    const maxChars = Math.max(20, Math.min(52, Math.floor(spanWidth / 6.5)));
    const lines = wrapTextLines(label, maxChars);
    appendHaloText(group, doc, lines, {
      x: labelX ?? (fromX + endX) / 2,
      y: y - 8,
      anchor: "middle",
      fontSize: 12.5
    });
  }

  svg.appendChild(group);
  return group;
}

/**
 * Draw a UML Combined Fragment (alt, par, loop, opt, break, critical,
 * neg, assert, ignore, consider, strict, seq) with pentagon tab, dashed
 * operand dividers, and bracketed guard labels.
 */
export function drawCombinedFragment(svg, fragment, geometry) {
  const operator = fragment.operator || fragment.kind;
  if (!SUPPORTED_FRAGMENT_OPERATORS.has(operator)) {
    throw new Error(`Unsupported combined fragment operator: ${operator}`);
  }
  const { x, y, width, height, dividers = [], guards = [] } = geometry;
  const doc = docOf(svg);
  const group = createSvgElement(doc, "g", {
    class: "combined-fragment",
    "data-operator": operator
  });
  svg.appendChild(group);

  group.appendChild(createSvgElement(doc, "rect", {
    x, y, width, height,
    fill: "none",
    stroke: INK,
    "stroke-width": 1.3
  }));

  const tabText = fragment.operatorLabel || operator;
  const label = createSvgElement(doc, "text", {
    x: x + 9,
    y: y + 16,
    "font-family": FONT_FAMILY,
    "font-size": 13,
    "font-weight": "bold",
    fill: INK
  });
  label.textContent = tabText;
  group.appendChild(label);

  const tabWidth = geometry.tabWidth ?? Math.min(width - 10, Math.max(46, measureLabelWidth(label, tabText, 13, true) + 24));
  const tab = drawPentagonTab(group, doc, { x, y, width: tabWidth, height: 23, notch: 9 });
  group.insertBefore(tab, label);

  // Header metadata beside the tab (e.g., ignore/consider {i1, i2})
  if (fragment.headerNote) {
    appendHaloText(group, doc, [fragment.headerNote], {
      x: x + tabWidth + 8,
      y: y + 16,
      anchor: "start",
      fontSize: 12
    });
  }

  for (const divY of dividers) {
    group.appendChild(createSvgElement(doc, "line", {
      x1: x,
      y1: divY,
      x2: x + width,
      y2: divY,
      stroke: INK,
      "stroke-width": 1.2,
      "stroke-dasharray": "6 4"
    }));
  }

  guards.forEach((g) => {
    if (!g || !g.text) return;
    appendHaloText(group, doc, [`[${g.text}]`], {
      x: g.x,
      y: g.y,
      anchor: "start",
      fontSize: 12
    });
  });

  return group;
}

/**
 * Draw a UML Interaction Use (`ref`) frame masking underlying lifelines.
 */
export function drawReference(svg, reference, geometry) {
  const { x, y, width, height = 56 } = geometry;
  const doc = docOf(svg);
  const group = createSvgElement(doc, "g", { class: "interaction-reference" });
  svg.appendChild(group);

  group.appendChild(createSvgElement(doc, "rect", {
    x, y, width, height,
    fill: PAPER,
    stroke: INK,
    "stroke-width": 1.3
  }));

  const tab = drawPentagonTab(group, doc, { x, y, width: 46, height: 22, notch: 9 });
  group.appendChild(tab);

  const kw = createSvgElement(doc, "text", {
    x: x + 9,
    y: y + 15,
    "font-family": FONT_FAMILY,
    "font-size": 13,
    "font-weight": "bold",
    fill: INK
  });
  kw.textContent = "ref";
  group.appendChild(kw);

  const label = createSvgElement(doc, "text", {
    x: x + width / 2,
    y: y + height / 2 + 6,
    "text-anchor": "middle",
    "font-family": FONT_FAMILY,
    "font-size": 13,
    "font-weight": "bold",
    fill: INK
  });
  label.textContent = reference.target || reference.label;
  group.appendChild(label);
  return group;
}

/**
 * Draw a folded-corner black-and-white UML Note box.
 */
export function drawNote(svg, note, geometry) {
  const { x, y, width, height } = geometry;
  const fold = 10;
  const doc = docOf(svg);
  const group = createSvgElement(doc, "g", { class: "uml-note" });
  svg.appendChild(group);

  group.appendChild(createSvgElement(doc, "path", {
    d: `M ${x} ${y} H ${x + width - fold} L ${x + width} ${y + fold} V ${y + height} H ${x} Z`,
    fill: PAPER,
    stroke: INK,
    "stroke-width": 1.2
  }));
  group.appendChild(createSvgElement(doc, "path", {
    d: `M ${x + width - fold} ${y} V ${y + fold} H ${x + width}`,
    fill: "none",
    stroke: INK,
    "stroke-width": 1.2
  }));

  const lines = wrapTextLines(note.text, Math.max(18, Math.floor((width - 20) / 7)));
  lines.forEach((line, i) => {
    const t = createSvgElement(doc, "text", {
      x: x + 10,
      y: y + 18 + i * 16,
      "font-family": FONT_FAMILY,
      "font-size": 12,
      fill: INK
    });
    t.textContent = line;
    group.appendChild(t);
  });

  return group;
}

/**
 * Calculate a boundary Gate coordinate on a diagram/fragment/reference frame.
 */
export function getGatePosition(geometry, gate) {
  const { x, y, width, height } = geometry;
  const offset = gate?.offset ?? 0.5;
  switch (gate?.side) {
    case "left": return { x, y: y + height * offset };
    case "right": return { x: x + width, y: y + height * offset };
    case "top": return { x: x + width * offset, y };
    case "bottom": return { x: x + width * offset, y: y + height };
    default: throw new Error(`Invalid gate side: ${gate?.side}`);
  }
}
