/**
 * Integrated A+B+C SVG Sequence Diagram Renderer (C-03 / C-04).
 *
 * - Consumes Group B's adapted render model (`render_model_version: "1.0"`,
 *   produced by `parser.py` + `integrated_adapter.py` — no second parse).
 * - Preserves Group A's primary visual style (`sd <title>` outer frame,
 *   crisp pentagon tabs, Arial/Helvetica 14px black-and-white UML aesthetic,
 *   white label halos over crossed lifelines, lifecycle create/delete,
 *   found/lost dots, self-calls, nested activations, dog-eared notes).
 * - Reuses Group C's `getGatePosition` (from `./src/frames.js`) and geometry
 *   validation (from `./src/validation.js`) for 4-side frame gate coordinates
 *   and strict input diagnostics without duplicate primitive drawing.
 *
 * Works in both Browser (ESM) and Node.js CLI:
 *   node integrated_renderer.mjs model.json -o diagram.svg
 */

import { getGatePosition } from "./src/frames.js";
import { validateGeometry } from "./src/validation.js";

const VALID_TYPES = new Set([
  "sync",
  "async",
  "signal",
  "reply",
  "create",
  "delete",
  "found",
  "lost",
]);

function escXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function estimateTextWidth(text, fontSize = 14) {
  const scale = fontSize / 14;
  let w = 0;
  for (const ch of String(text)) {
    const code = ch.codePointAt(0) || 0;
    if (code > 0x2e7f) {
      w += 14.0 * scale;
    } else if ("ilI1.,;:|!'` ".includes(ch)) {
      w += 5.0 * scale;
    } else if ("mwMW@#%&".includes(ch)) {
      w += 11.0 * scale;
    } else {
      w += 8.0 * scale;
    }
  }
  return w;
}

export function validateIntegratedModel(model) {
  if (!model || typeof model !== "object") {
    throw new Error("Render model must be an object");
  }
  if (model.render_model_version !== "1.0") {
    throw new Error(`Unsupported render_model_version: ${model.render_model_version}`);
  }
  if (!model.canvas || !Number.isFinite(model.canvas.width) || !Number.isFinite(model.canvas.height)) {
    throw new Error("Missing or non-finite canvas geometry");
  }
  validateGeometry({
    x: model.sd_frame?.x,
    y: model.sd_frame?.y,
    width: model.sd_frame?.width,
    height: model.sd_frame?.height,
  });

  const lifelineIds = new Set();
  for (const ll of model.lifelines || []) {
    if (!ll.id || lifelineIds.has(ll.id)) {
      throw new Error(`Invalid or duplicate lifeline ID: ${ll.id}`);
    }
    lifelineIds.add(ll.id);
    if (!Number.isFinite(ll.center_x) || !Number.isFinite(ll.box_width) || ll.box_width <= 0) {
      throw new Error(`Invalid geometry for lifeline: ${ll.id}`);
    }
  }

  const framesById = new Map([["sd", model.sd_frame]]);
  for (const frame of model.frames || []) {
    if (!frame.id || framesById.has(frame.id)) {
      throw new Error(`Invalid or duplicate frame ID: ${frame.id}`);
    }
    validateGeometry(frame);
    framesById.set(frame.id, frame);
  }

  // Acyclic parent check + strict parent-child containment in x and y
  for (const frame of model.frames || []) {
    const visited = new Set([frame.id]);
    let cur = frame.parent_id;
    while (cur != null) {
      if (visited.has(cur)) {
        throw new Error(`Cyclic frame parent reference at ${frame.id}`);
      }
      if (!framesById.has(cur)) {
        throw new Error(`Unknown parent frame ${cur} for ${frame.id}`);
      }
      visited.add(cur);
      cur = framesById.get(cur).parent_id;
    }
    if (frame.parent_id != null) {
      const parent = framesById.get(frame.parent_id);
      const contained =
        parent.x < frame.x &&
        frame.x + frame.width < parent.x + parent.width &&
        parent.y < frame.y &&
        frame.y + frame.height < parent.y + parent.height;
      if (!contained) {
        throw new Error(`Child frame ${frame.id} overflows parent ${frame.parent_id}`);
      }
    }
  }

  // Validate gates using Group C's getGatePosition helper
  const gateMap = new Map();
  for (const gate of model.gates || []) {
    if (!gate.id || gateMap.has(gate.id)) {
      throw new Error(`Invalid or duplicate gate ID: ${gate.id}`);
    }
    const targetFrame = framesById.get(gate.frame_id);
    if (!targetFrame) {
      throw new Error(`Gate ${gate.id} references unknown frame ${gate.frame_id}`);
    }
    const pos = getGatePosition(targetFrame, { side: gate.side, offset: gate.offset });
    gateMap.set(gate.id, { ...gate, ...pos });
  }

  const occIds = new Set();
  for (const msg of model.messages || []) {
    if (!msg.occurrence_id || occIds.has(msg.occurrence_id)) {
      throw new Error(`Invalid or duplicate occurrence_id: ${msg.occurrence_id}`);
    }
    occIds.add(msg.occurrence_id);
    if (!VALID_TYPES.has(msg.type)) {
      throw new Error(`Unsupported message type: ${msg.type}`);
    }
    if (!Number.isFinite(msg.y)) {
      throw new Error(`Non-finite y for message ${msg.occurrence_id}`);
    }
  }

  return { framesById, gateMap };
}

export function renderIntegratedSvg(model) {
  const { gateMap } = validateIntegratedModel(model);
  const { width, height, header_top_y, header_box_height, lifeline_start_y, lifeline_end_y } = model.canvas;
  const sd = model.sd_frame;
  const lifelines = model.lifelines || [];
  const byId = new Map(lifelines.map((ll) => [ll.id, ll]));

  // Detect created/deleted lifelines for Group A lifecycle rendering
  const createdAt = new Map();
  const deletedAt = new Map();
  for (const msg of model.messages || []) {
    if (msg.type === "create" && msg.to && !createdAt.has(msg.to)) {
      createdAt.set(msg.to, msg.y);
    }
    if (msg.type === "delete" && msg.to && !deletedAt.has(msg.to)) {
      deletedAt.set(msg.to, msg.y);
    }
  }

  const out = [];
  out.push('<?xml version="1.0" encoding="UTF-8"?>');
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" font-family="Arial, Helvetica, sans-serif">`
  );

  const rect = (x, y, w, h, fill = "white", extra = "") =>
    out.push(`  <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}" stroke="black" stroke-width="1.2"${extra}/>`);
  const path = (d, dashed = false, fill = "none", stroke = "black") =>
    out.push(`  <path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="1.2"${dashed ? ' stroke-dasharray="6 4"' : ""}/>`);
  const line = (x1, y1, x2, y2, dashed = false, stroke = "black") =>
    path(`M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`, dashed, "none", stroke);
  const text = (x, y, s, anchor = "middle", bold = false, size = 13.5, fill = "black") =>
    out.push(`  <text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" font-size="${size}" fill="${fill}"${bold ? ' font-weight="bold"' : ""}>${escXml(s)}</text>`);
  const dot = (x, y, fill = "black") =>
    out.push(`  <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="${fill}"/>`);
  const arrow = (x, y, dir, filled) =>
    path(
      `M${(x - dir * 11).toFixed(1)} ${(y - 5).toFixed(1)} L${x.toFixed(1)} ${y.toFixed(1)} L${(x - dir * 11).toFixed(1)} ${(y + 5).toFixed(1)}${filled ? " Z" : ""}`,
      false,
      filled ? "black" : "none"
    );
  const pentagonTab = (x, y, label, maxRight) => {
    const w = Math.min(Math.max(52, estimateTextWidth(label, 13.5) + 28), Math.max(52, maxRight - x - 6));
    path(`M${x.toFixed(1)} ${y.toFixed(1)} H${(x + w).toFixed(1)} V${(y + 13).toFixed(1)} L${(x + w - 10).toFixed(1)} ${(y + 24).toFixed(1)} H${x.toFixed(1)} Z`, false, "white");
    text(x + 9, y + 17, label, "start", true, 13);
    return w;
  };

  // Layer 1: Background & Group A outer `sd` diagram frame
  out.push('<g id="layer-background">');
  out.push(`  <rect x="0" y="0" width="${width}" height="${height}" fill="white"/>`);
  rect(sd.x, sd.y, sd.width, sd.height, "none");
  pentagonTab(sd.x, sd.y, sd.label, sd.x + sd.width);
  out.push("</g>");

  // Layer 2: Lifelines (Group A style with create/delete lifecycle support)
  out.push('<g id="layer-lifelines">');
  for (const ll of lifelines) {
    const startY = createdAt.has(ll.id) ? createdAt.get(ll.id) + header_box_height / 2 : lifeline_start_y;
    const endY = deletedAt.has(ll.id) ? deletedAt.get(ll.id) : lifeline_end_y;
    const hy = createdAt.has(ll.id) ? createdAt.get(ll.id) - header_box_height / 2 : header_top_y;
    rect(ll.box_left_x, hy, ll.box_width, header_box_height, "white");
    if (ll.role && ll.role !== "participant") {
      text(ll.center_x, hy + 14, `«${ll.role}»`, "middle", false, 10.5, "#444");
      text(ll.center_x, hy + 30, ll.name, "middle", true, 13);
    } else {
      text(ll.center_x, hy + 25, ll.name, "middle", true, 13.5);
    }
    line(ll.center_x, startY, ll.center_x, endY, true);
  }
  out.push("</g>");

  // Layer 3: Activations (Group A style white bars with black outline & nesting offset)
  out.push('<g id="layer-activations">');
  const sortedActs = [...(model.activations || [])].sort((a, b) => (a.depth || 0) - (b.depth || 0));
  for (const act of sortedActs) {
    const ll = byId.get(act.lifeline_id);
    if (!ll) continue;
    const x = ll.center_x + (act.depth || 0) * 5 - 5;
    const h = Math.max(16, act.end_y - act.start_y);
    rect(x, act.start_y, 10, h, "white");
  }
  out.push("</g>");

  // Layer 4: Nested Combined Fragments & Strict/Seq Frames
  out.push('<g id="layer-frames">');
  for (const f of model.frames || []) {
    const isSeq = f.style_kind === "seq";
    rect(f.x, f.y, f.width, f.height, "none", isSeq ? ' stroke-dasharray="7 4"' : "");
    const tabW = pentagonTab(f.x, f.y, f.operator, f.x + f.width);
    if (f.header) {
      const hx = f.x + tabW + 8;
      const hw = estimateTextWidth(f.header, 12.5);
      out.push(`  <rect x="${(hx - 2).toFixed(1)}" y="${(f.y + 4).toFixed(1)}" width="${(hw + 4).toFixed(1)}" height="17" fill="white"/>`);
      text(hx, f.y + 17, f.header, "start", false, 12.5);
    }
    for (const d of f.dividers || []) {
      line(f.x, d.y, f.x + f.width, d.y, true);
      if (d.label) {
        const gx = f.x + 12;
        const gw = estimateTextWidth(d.label, 12.5);
        out.push(`  <rect x="${(gx - 3).toFixed(1)}" y="${(d.y + 3).toFixed(1)}" width="${(gw + 6).toFixed(1)}" height="17" fill="white"/>`);
        text(gx, d.y + 16, d.label, "start", false, 12.5);
      }
    }
  }
  out.push("</g>");

  // Layer 5: Reference Frames (`ref`)
  out.push('<g id="layer-refs">');
  for (const r of model.refs || []) {
    rect(r.x, r.y, r.width, r.height, "white");
    pentagonTab(r.x, r.y, "ref", r.x + r.width);
    const midX = r.x + r.width / 2;
    const baseY = r.y + 28 + (r.height - 28 - (r.lines.length - 1) * 16) / 2 + 4;
    r.lines.forEach((l, i) => text(midX, baseY + i * 16, l, "middle", true, 13.5));
  }
  out.push("</g>");

  // Layer 6: Gates (computed via Group C `src/frames.js` `getGatePosition`)
  out.push('<g id="layer-gates">');
  for (const gate of gateMap.values()) {
    dot(gate.x, gate.y, "black");
    const lx = gate.side === "left" ? gate.x + 8 : gate.side === "right" ? gate.x - 8 : gate.x;
    const anchor = gate.side === "left" ? "start" : gate.side === "right" ? "end" : "middle";
    const ly = gate.side === "top" ? gate.y + 16 : gate.side === "bottom" ? gate.y - 8 : gate.y - 8;
    text(lx, ly, gate.id, anchor, true, 11.5);
  }
  out.push("</g>");

  // Layer 7: Messages & Arrows (Group A style + white lifeline halos + C gate endpoints)
  out.push('<g id="layer-messages">');
  for (const m of model.messages || []) {
    const dashed = m.type === "reply" || m.type === "create";
    const filled = m.type === "sync" || m.type === "delete";
    const lines = m.label_lines && m.label_lines.length ? m.label_lines : [m.label || ""];
    const maxLW = Math.max(...lines.map((l) => estimateTextWidth(l, 13)));

    if (m.type === "found" || m.type === "lost") {
      const targetLL = byId.get(m.type === "found" ? m.to : m.from);
      if (!targetLL) continue;
      const side = m.side === "right" ? 1 : m.side === "left" ? -1 : m.type === "found" ? -1 : 1;
      const dist = Math.max(68, maxLW + 18);
      let x1, x2, dir;
      if (m.type === "found") {
        x2 = targetLL.center_x + side * 5;
        x1 = m.gate_id && gateMap.has(m.gate_id) ? gateMap.get(m.gate_id).x : x2 + side * dist;
        dir = Math.sign(x2 - x1) || -side;
        dot(x1, m.y);
      } else {
        x1 = targetLL.center_x + side * 5;
        x2 = m.gate_id && gateMap.has(m.gate_id) ? gateMap.get(m.gate_id).x : x1 + side * dist;
        dir = Math.sign(x2 - x1) || side;
      }
      line(x1, m.y, x2, m.y, dashed);
      if (m.type === "lost") {
        arrow(x2 - dir * 5, m.y, dir, false);
        dot(x2, m.y);
      } else {
        arrow(x2, m.y, dir, true);
      }
      const mid = (x1 + x2) / 2;
      const baseY = m.y - 8 - (lines.length - 1) * 16;
      lines.forEach((l, i) => text(mid, baseY + i * 16, l, "middle", false, 13));
      continue;
    }

    const fromLL = byId.get(m.from);
    const toLL = byId.get(m.to);
    if (!fromLL || !toLL) continue;

    if (m.is_self) {
      const sx = fromLL.center_x + 5;
      const rx = sx + 44;
      path(`M${sx.toFixed(1)} ${m.y.toFixed(1)} H${rx.toFixed(1)} V${(m.y + 26).toFixed(1)} H${sx.toFixed(1)}`, dashed);
      arrow(sx, m.y + 26, -1, filled);
      const baseY = m.y - 7 - (lines.length - 1) * 16;
      lines.forEach((l, i) => text(sx + 6, baseY + i * 16, l, "start", false, 13));
      continue;
    }

    const dir = Math.sign(toLL.center_x - fromLL.center_x) || 1;
    const x1 = fromLL.center_x + dir * 5;
    const x2 =
      m.type === "create"
        ? toLL.center_x - dir * (toLL.box_width / 2)
        : m.type === "delete"
        ? toLL.center_x
        : toLL.center_x - dir * 5;

    line(x1, m.y, x2, m.y, dashed);
    arrow(x2, m.y, dir, filled);

    const mid = (x1 + x2) / 2;
    const baseY = m.y - 8 - (lines.length - 1) * 16;
    const crossesLifeline = lifelines.some(
      (p) => p.center_x > Math.min(x1, x2) && p.center_x < Math.max(x1, x2) && Math.abs(p.center_x - mid) < maxLW / 2 + 8
    );
    if (crossesLifeline) {
      out.push(
        `  <rect x="${(mid - maxLW / 2 - 4).toFixed(1)}" y="${(baseY - 13).toFixed(1)}" width="${(maxLW + 8).toFixed(1)}" height="${(lines.length * 16 + 4).toFixed(1)}" fill="white"/>`
      );
    }
    lines.forEach((l, i) => text(mid, baseY + i * 16, l, "middle", false, 13));

    if (m.type === "delete") {
      line(x2 - 8, m.y - 8, x2 + 8, m.y + 8);
      line(x2 + 8, m.y - 8, x2 - 8, m.y + 8);
    }
  }
  out.push("</g>");

  // Layer 8: Dog-eared UML Notes (Actions, raise, terminal, cross-diagram annotations)
  out.push('<g id="layer-notes">');
  for (const n of model.notes || []) {
    const lines = n.lines || [""];
    const maxW = Math.max(96, ...lines.map((l) => estimateTextWidth(l, 12.5) + 26));
    let nx;
    if (n.anchor_id && byId.has(n.anchor_id)) {
      nx = Math.max(sd.x + 12, Math.min(byId.get(n.anchor_id).center_x - maxW / 2, sd.x + sd.width - maxW - 12));
    } else {
      nx = sd.x + (sd.width - maxW) / 2;
    }
    const ny = n.y;
    const nh = n.height;
    path(`M${nx.toFixed(1)} ${ny.toFixed(1)} H${(nx + maxW - 10).toFixed(1)} L${(nx + maxW).toFixed(1)} ${(ny + 10).toFixed(1)} V${(ny + nh).toFixed(1)} H${nx.toFixed(1)} Z`, false, "#FFFDF6");
    path(`M${(nx + maxW - 10).toFixed(1)} ${ny.toFixed(1)} V${(ny + 10).toFixed(1)} H${(nx + maxW).toFixed(1)}`);
    lines.forEach((l, i) => text(nx + maxW / 2, ny + 19 + i * 16, l, "middle", false, 12));
  }
  out.push("</g>");

  out.push("</svg>");
  return out.join("\n") + "\n";
}

// Node.js CLI entrypoint (when executed directly via `node integrated_renderer.mjs`)
if (typeof process !== "undefined" && process.argv?.[1]) {
  const [{ fileURLToPath }, pathMod] = await Promise.all([
    import("node:url"),
    import("node:path"),
  ]);
  if (pathMod.resolve(fileURLToPath(import.meta.url)) === pathMod.resolve(process.argv[1])) {
    const fs = await import("node:fs");
    const args = process.argv.slice(2);
    if (!args.length || args.includes("--help") || args.includes("-h")) {
      console.log("Usage: node integrated_renderer.mjs <render_model.json> [-o <output.svg>]");
      process.exit(0);
    }
    const inputPath = args[0];
    const outIdx = args.indexOf("-o");
    const outputPath = outIdx !== -1 ? args[outIdx + 1] : null;
    const model = JSON.parse(fs.readFileSync(inputPath, "utf8"));
    const svg = renderIntegratedSvg(model);
    if (outputPath) {
      fs.writeFileSync(outputPath, svg, "utf8");
    } else {
      process.stdout.write(svg);
    }
  }
}
