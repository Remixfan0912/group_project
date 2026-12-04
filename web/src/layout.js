/**
 * Geometry / scene layout adapter connecting schema.json v1.0 documents
 * to the pure coordinate-driven SVG primitives in svgPrimitives.js.
 *
 * Design principles:
 * - Strictly honors externally supplied lifeline order, X coordinates,
 *   diagram frame toggle, explicit activation bars, and notes.
 * - Never invents arbitrary activation bars when none are supplied.
 * - Computes clean, non-overlapping default coordinates only for values
 *   not supplied externally.
 */

import { estimateTextWidth, wrapTextLines } from "./svgPrimitives.js";

const DEFAULT_HEADER_HEIGHT = 42;
const DEFAULT_HEADER_MIN_WIDTH = 110;
const DEFAULT_LIFELINE_GAP = 200;
const BASE_STEP_Y = 50;
const SELF_STEP_Y = 66;
const COMBINED_RETURN_DELTA_Y = 34;

function computeMaxDepth(node, depth = 0) {
  if (!node) return depth;
  if (node.type === "combined_fragment") {
    return Math.max(depth + 1, ...node.operands.map((op) => computeMaxDepth(op.body, depth + 1)));
  }
  if (node.type === "sequence") {
    const framed = Boolean(node.explicit_frame || node.mode === "weak");
    const next = framed ? depth + 1 : depth;
    return Math.max(next, ...node.children.map((c) => computeMaxDepth(c, next)));
  }
  if (node.type === "annotated") return computeMaxDepth(node.body, depth);
  return depth;
}

function collectFlags(ast, interactions) {
  let hasFound = false;
  let hasLost = false;
  let hasSelfRight = false;
  let hasSelfLeft = false;

  function walk(node) {
    if (!node) return;
    if (node.type === "interaction" && node.resolved && interactions[node.id]) {
      const e = interactions[node.id];
      if (e.message_type === "found") hasFound = true;
      if (e.message_type === "lost") hasLost = true;
      if (e.message_type === "self") {
        if (e.self_side === "left") hasSelfLeft = true;
        else hasSelfRight = true;
      }
    } else if (node.type === "sequence") {
      node.children.forEach(walk);
    } else if (node.type === "combined_fragment") {
      node.operands.forEach((op) => walk(op.body));
    } else if (node.type === "annotated") {
      walk(node.body);
    }
  }
  walk(ast);
  return { hasFound, hasLost, hasSelfRight, hasSelfLeft };
}

function formatFragmentTabLabel(node) {
  if (node.type === "sequence") {
    return node.mode === "weak" ? "seq" : "strict";
  }
  const kind = node.kind;
  if (kind === "loop") {
    const hasMin = node.min !== undefined && node.min !== null;
    const hasMax = node.max !== undefined && node.max !== null;
    if (hasMin && hasMax) return `loop(${node.min}, ${node.max})`;
    if (hasMax) return `loop(${node.max})`;
    if (hasMin) return `loop(${node.min}, *)`;
    return "loop";
  }
  return kind;
}

/**
 * Resolve a schema.json v1.0 document + optional externalLayout into a
 * complete coordinate scene ready for svgPrimitives.js.
 */
export function computeDiagramScene(document, externalLayoutOverride = null) {
  if (!document || document.schema_version !== "1.0") {
    throw new Error("Expected a schema_version '1.0' document");
  }

  const interactions = document.interactions || {};
  const ext = {
    ...(document.external_layout || {}),
    ...(externalLayoutOverride || {})
  };
  const showDiagramFrame = ext.show_diagram_frame ?? ext.showDiagramFrame ?? Boolean(document.metadata?.title);
  const title = document.metadata?.title || "SequenceDiagram";
  const maxDepth = computeMaxDepth(document.ast, 0);
  const flags = collectFlags(document.ast, interactions);

  // 1. Resolve lifelines in exact order (honoring external_layout.lifeline_order if supplied)
  const rawLifelines = [...(document.lifelines || [])].sort((a, b) => a.order - b.order);
  const extOrder = ext.lifeline_order || ext.lifelineOrder || [];
  let orderedLifelines = rawLifelines;
  if (extOrder.length > 0) {
    const byId = new Map(rawLifelines.map((ll) => [ll.id, ll]));
    const picked = [];
    const used = new Set();
    for (const id of extOrder) {
      if (byId.has(id)) {
        picked.push(byId.get(id));
        used.add(id);
      } else {
        picked.push({ id, name: id, order: picked.length, role: "participant" });
        used.add(id);
      }
    }
    for (const ll of rawLifelines) {
      if (!used.has(ll.id)) picked.push(ll);
    }
    orderedLifelines = picked;
  }
  if (orderedLifelines.length === 0) {
    orderedLifelines = [{ id: "Process", name: "Process", order: 0, role: "participant" }];
  }

  // 2. Resolve X coordinates (honoring external lifeline_x / lifeline.x verbatim)
  const extX = ext.lifeline_x || ext.lifelineX || {};
  const framePadX = 24 + maxDepth * 16;
  const leftMargin = (showDiagramFrame ? 36 : 20) + framePadX + (flags.hasFound || flags.hasSelfLeft ? 78 : 0);
  const rightMargin = (showDiagramFrame ? 36 : 20) + framePadX + (flags.hasLost || flags.hasSelfRight ? 96 : 24);

  const headerWidths = new Map();
  for (const ll of orderedLifelines) {
    const explicitW = ll.header_width ?? ll.headerWidth;
    const textW = estimateTextWidth(ll.name, 13, true) + 34;
    headerWidths.set(ll.id, explicitW ?? Math.max(DEFAULT_HEADER_MIN_WIDTH, textW));
  }

  // Compute recommended minimum gap between adjacent lifelines from labels
  const indexOf = new Map(orderedLifelines.map((ll, i) => [ll.id, i]));
  const adjGap = new Array(Math.max(0, orderedLifelines.length - 1)).fill(DEFAULT_LIFELINE_GAP);
  for (const entry of Object.values(interactions)) {
    const i1 = indexOf.get(entry.caller);
    const i2 = indexOf.get(entry.callee);
    if (i1 !== undefined && i2 !== undefined && i1 !== i2) {
      const lo = Math.min(i1, i2);
      const hi = Math.max(i1, i2);
      const spanCols = hi - lo;
      const needed = Math.min(300, Math.max(170, Math.ceil((entry.label.length * 6.8 + 44) / spanCols)));
      for (let c = lo; c < hi; c++) {
        adjGap[c] = Math.max(adjGap[c], needed);
      }
    }
  }

  const lifelineX = new Map();
  let curX = leftMargin + headerWidths.get(orderedLifelines[0].id) / 2;
  orderedLifelines.forEach((ll, i) => {
    const externalCoord = typeof extX[ll.id] === "number"
      ? extX[ll.id]
      : typeof ll.x === "number"
        ? ll.x
        : null;
    if (externalCoord !== null && Number.isFinite(externalCoord)) {
      lifelineX.set(ll.id, externalCoord);
      curX = externalCoord;
    } else {
      if (i > 0) {
        const minW = (headerWidths.get(orderedLifelines[i - 1].id) + headerWidths.get(ll.id)) / 2 + 40;
        curX += Math.max(adjGap[i - 1], minW);
      }
      lifelineX.set(ll.id, curX);
    }
  });

  const minLifelineX = Math.min(...lifelineX.values());
  const maxLifelineX = Math.max(...lifelineX.values());
  const firstHalfW = headerWidths.get(orderedLifelines[0].id) / 2;
  const lastHalfW = headerWidths.get(orderedLifelines[orderedLifelines.length - 1].id) / 2;

  const contentLeftX = Math.max(16, minLifelineX - firstHalfW - framePadX + 16);
  const contentRightX = maxLifelineX + lastHalfW + framePadX - 16;

  // 3. Walk AST vertically to place messages, fragments, references, notes, and lifecycle events
  const outerFrameX = 16;
  const outerFrameY = 16;
  const topHeaderY = showDiagramFrame ? outerFrameY + 46 : 24;
  let y = topHeaderY + DEFAULT_HEADER_HEIGHT + 44;

  const messages = [];
  const fragments = [];
  const references = [];
  const notes = [];
  const interactionY = new Map(); // interaction id -> { startY, endY }
  const createdAtY = new Map();   // lifeline id -> y of creation message
  const destroyedAtY = new Map(); // lifeline id -> y of destruction message

  const extNotes = ext.notes || [];
  const notesAfterMap = new Map();
  for (const n of extNotes) {
    if (n.after) {
      if (!notesAfterMap.has(n.after)) notesAfterMap.set(n.after, []);
      notesAfterMap.get(n.after).push(n);
    }
  }

  function addNoteRow(text, targetLifelineId = null) {
    const lines = wrapTextLines(text, 44);
    const width = Math.min(
      Math.max(140, Math.max(...lines.map((l) => estimateTextWidth(l, 12))) + 28),
      Math.max(220, contentRightX - contentLeftX - 24)
    );
    const height = 14 + lines.length * 16 + 8;
    const centerX = targetLifelineId && lifelineX.has(targetLifelineId)
      ? lifelineX.get(targetLifelineId)
      : (minLifelineX + maxLifelineX) / 2;
    const x = Math.max(contentLeftX + 10, Math.min(contentRightX - width - 10, centerX - width / 2));
    notes.push({ text, x, y, width, height });
    y += height + 18;
  }

  function walkAst(node, depth) {
    if (!node) return;

    if (node.type === "interaction") {
      if (!node.resolved || !interactions[node.id]) {
        addNoteRow(`Unresolved interaction: ${node.id}`);
        return;
      }
      const entry = interactions[node.id];
      const msgType = entry.message_type || (
        entry.caller === entry.callee ? "self" : entry.nature === "return" ? "reply" : "synchronous"
      );

      let fromX;
      let toX;
      if (msgType === "found") {
        toX = lifelineX.get(entry.callee);
        fromX = toX - 88;
      } else if (msgType === "lost") {
        fromX = lifelineX.get(entry.caller);
        toX = fromX + 88;
      } else {
        fromX = lifelineX.get(entry.caller);
        toX = lifelineX.get(entry.callee);
      }

      // Add extra headroom for multi-line wrapped labels
      const labelLines = wrapTextLines(entry.label, 38);
      if (labelLines.length > 1) {
        y += (labelLines.length - 1) * 15;
      }

      if (msgType === "create" && entry.callee) {
        // Give extra vertical space so the dynamically created header box fits cleanly
        y += 12;
        createdAtY.set(entry.callee, y);
      }

      const startY = y;
      let displayLabel = entry.label;
      const outputsStr = (entry.outputs || []).join(", ");
      if (entry.nature === "combined" && outputsStr) {
        if (displayLabel.endsWith(`: ${outputsStr}`)) {
          displayLabel = displayLabel.slice(0, -(`: ${outputsStr}`).length);
        } else if (!entry.operation) {
          displayLabel = entry.guard ? `[${entry.guard}]` : "call";
        }
      }

      messages.push({
        id: entry.id,
        type: msgType,
        fromX,
        toX,
        y,
        label: displayLabel,
        side: entry.self_side || "right",
        targetHeaderWidth: headerWidths.get(entry.callee) || DEFAULT_HEADER_MIN_WIDTH
      });

      let endY = y;
      if (msgType === "destroy" && entry.callee) {
        destroyedAtY.set(entry.callee, y);
      }

      if (msgType === "self") {
        endY = y + 30;
        y += SELF_STEP_Y;
      } else if (entry.nature === "combined" && msgType !== "create" && msgType !== "destroy") {
        const retY = y + COMBINED_RETURN_DELTA_Y;
        messages.push({
          id: `${entry.id}__return`,
          type: "reply",
          fromX: toX,
          toX: fromX,
          y: retY,
          label: outputsStr || "return"
        });
        endY = retY;
        y = retY + BASE_STEP_Y;
      } else {
        y += msgType === "create" ? BASE_STEP_Y + 14 : BASE_STEP_Y;
      }

      interactionY.set(entry.id, { startY, endY });

      if (entry.actions) {
        addNoteRow(`Action: ${entry.actions}`, entry.nature === "return" ? entry.caller : entry.callee);
      }
      if (notesAfterMap.has(entry.id)) {
        for (const n of notesAfterMap.get(entry.id)) {
          addNoteRow(n.text, n.target || null);
        }
      }
      return;
    }

    if (node.type === "sequence") {
      const framed = Boolean(node.explicit_frame || node.mode === "weak");
      if (!framed) {
        node.children.forEach((child) => walkAst(child, depth));
        return;
      }
      const x = contentLeftX + depth * 14;
      const width = Math.max(180, (contentRightX - contentLeftX) - depth * 28);
      const topY = y - 14;
      const dividers = [];
      y += 28;
      node.children.forEach((child, idx) => {
        if (idx > 0) {
          dividers.push(y - 16);
          y += 14;
        }
        walkAst(child, depth + 1);
      });
      const bottomY = y - 8;
      fragments.push({
        operator: node.mode === "weak" ? "seq" : "strict",
        operatorLabel: formatFragmentTabLabel(node),
        x,
        y: topY,
        width,
        height: Math.max(52, bottomY - topY),
        dividers,
        guards: []
      });
      y = Math.max(y, topY + 52) + 22;
      return;
    }

    if (node.type === "combined_fragment") {
      const x = contentLeftX + depth * 14;
      const width = Math.max(180, (contentRightX - contentLeftX) - depth * 28);
      const topY = y - 14;
      const dividers = [];
      const guards = [];

      let headerNote = null;
      if ((node.kind === "ignore" || node.kind === "consider") && node.items?.length) {
        headerNote = `{${node.items.join(", ")}}`;
      }

      y += 26;
      node.operands.forEach((operand, idx) => {
        if (idx > 0) {
          dividers.push(y - 16);
          y += 12;
        }
        const guardText = idx === 0
          ? [node.guard, operand.guard].filter(Boolean).join(" && ")
          : operand.guard || operand.label || "";
        if (guardText) {
          guards.push({ text: guardText, x: x + 12, y: y + 10 });
          y += 24;
        } else {
          y += 8;
        }
        walkAst(operand.body, depth + 1);
      });

      const bottomY = y - 8;
      fragments.push({
        operator: node.kind,
        operatorLabel: formatFragmentTabLabel(node),
        headerNote,
        x,
        y: topY,
        width,
        height: Math.max(56, bottomY - topY),
        dividers,
        guards
      });
      y = Math.max(y, topY + 56) + 22;
      return;
    }

    if (node.type === "ref") {
      const x = contentLeftX + depth * 14 + 10;
      const width = Math.max(160, (contentRightX - contentLeftX) - depth * 28 - 20);
      const height = 56;
      references.push({ target: node.target, x, y: y - 10, width, height });
      y += height + 24;
      return;
    }

    if (node.type === "raise") {
      addNoteRow(`raise[${node.event}]`);
      return;
    }

    if (node.type === "terminal") {
      addNoteRow(`${node.kind} ${node.symbol}`);
      return;
    }

    if (node.type === "annotated") {
      const attrText = (node.attributes || []).map((a) => a.raw || a.name).join(", ");
      if (attrText) addNoteRow(`[${attrText}]`);
      walkAst(node.body, depth);
      return;
    }

    if (node.type === "pseudo") {
      addNoteRow(node.raw || `pseudo(${node.kind})`);
    }
  }

  walkAst(document.ast, 0);

  // Any standalone notes without `after`
  for (const n of extNotes) {
    if (!n.after) addNoteRow(n.text, n.target || null);
  }

  const lifelineBottomY = y + 10;
  const lifelines = orderedLifelines.map((ll) => {
    const x = lifelineX.get(ll.id);
    const headerWidth = headerWidths.get(ll.id);
    const createdY = createdAtY.get(ll.id);
    const headerY = createdY !== undefined ? createdY - DEFAULT_HEADER_HEIGHT / 2 : topHeaderY;
    const endY = destroyedAtY.get(ll.id) ?? lifelineBottomY;
    return {
      ...ll,
      x,
      headerY,
      headerWidth,
      headerHeight: DEFAULT_HEADER_HEIGHT,
      endY
    };
  });

  // 4. Resolve EXPLICIT activations ONLY (never fabricate arbitrary activations!)
  const activations = [];
  for (const act of ext.activations || []) {
    const lx = lifelineX.get(act.lifeline);
    const s = interactionY.get(act.start);
    const e = interactionY.get(act.end);
    if (lx !== undefined && s && e) {
      activations.push({
        lifeline: act.lifeline,
        x: lx,
        startY: s.startY,
        endY: Math.max(e.endY, s.startY + 18),
        level: Number.isInteger(act.level) ? act.level : 0
      });
    }
  }

  const totalWidth = Math.ceil(
    Math.max(
      contentRightX + rightMargin,
      maxLifelineX + lastHalfW + rightMargin,
      showDiagramFrame ? 460 : 380
    )
  );
  const totalHeight = Math.ceil(lifelineBottomY + (showDiagramFrame ? 44 : 28));

  const diagramFrame = showDiagramFrame
    ? {
        title,
        x: outerFrameX,
        y: outerFrameY,
        width: totalWidth - outerFrameX * 2,
        height: totalHeight - outerFrameY * 2
      }
    : null;

  return {
    width: totalWidth,
    height: totalHeight,
    title,
    diagramFrame,
    lifelines,
    activations,
    messages,
    fragments,
    references,
    notes
  };
}
