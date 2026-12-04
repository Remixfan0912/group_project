import assert from "node:assert/strict";
import test from "node:test";

import {
  parseProcessAlgebra,
  renderToSvgString,
  getGatePosition
} from "../web/src/renderer.js";
import { DEMOS } from "../web/src/demos.js";

test("all 6 built-in demos render valid pure black-and-white SVGs", () => {
  for (const demo of DEMOS) {
    const { svgString, scene } = renderToSvgString(demo.spec);
    assert.ok(svgString.startsWith("<svg "), `${demo.id}: missing <svg> root`);
    assert.ok(svgString.endsWith("</svg>"), `${demo.id}: missing </svg> close`);
    assert.ok(svgString.includes('fill="#FFFFFF"'), `${demo.id}: must have pure white background`);
    assert.ok(svgString.includes('stroke="#000000"'), `${demo.id}: must use black strokes`);
    // Ensure zero colored decorations (only #000000 and #FFFFFF allowed)
    const hexColors = [...svgString.matchAll(/#[0-9A-Fa-f]{6}/g)].map((m) => m[0].toUpperCase());
    for (const color of hexColors) {
      assert.ok(
        color === "#000000" || color === "#FFFFFF",
        `${demo.id}: disallowed non-monochrome color ${color}`
      );
    }
    assert.ok(scene.lifelines.length >= 1, `${demo.id}: expected lifelines`);
  }
});

test("supports all 8 UML 2.5.1 message types in SVG output", () => {
  const demo1 = DEMOS.find((d) => d.id === "all-8-arrows");
  const { svgString } = renderToSvgString(demo1.spec);
  for (const kind of [
    "synchronous",
    "asynchronous",
    "reply",
    "self",
    "create",
    "destroy",
    "found",
    "lost"
  ]) {
    assert.ok(
      svgString.includes(`data-message-type="${kind}"`),
      `Missing UML message type '${kind}' in rendered SVG`
    );
  }
});

test("honors external lifeline order and X coordinates without inventing activations", () => {
  const spec = {
    title: "External Order Check",
    expression: "m1 >> m2",
    git: {
      m1: { caller: "A", nature: "call", callee: "B", operation: "first" },
      m2: { caller: "B", nature: "call", callee: "C", operation: "second" }
    },
    external_layout: {
      lifeline_order: ["A", "C", "B"],
      lifeline_x: { A: 120, C: 340, B: 560 },
      show_diagram_frame: true
    }
  };
  const { svgString, scene } = renderToSvgString(spec);
  assert.deepEqual(
    scene.lifelines.map((l) => [l.id, l.x]),
    [["A", 120], ["C", 340], ["B", 560]]
  );
  // No activations supplied -> zero activation bars drawn!
  assert.equal(scene.activations.length, 0);
  assert.ok(!svgString.includes('class="activation-bar"'));
});

test("renders explicit nested activations when supplied", () => {
  const demo2 = DEMOS.find((d) => d.id === "external-layout-activations");
  const { svgString, scene } = renderToSvgString(demo2.spec);
  assert.equal(scene.activations.length, 4);
  assert.ok(svgString.includes('data-level="0"'));
  assert.ok(svgString.includes('data-level="1"'));
  assert.deepEqual(
    scene.lifelines.map((l) => l.id),
    ["Client", "Database", "AuthService"]
  );
});

test("parses revised BNF alt [c1, c2] and loop(max) correctly", () => {
  const doc = parseProcessAlgebra(
    "(loop(3)[retry]: i1) >> (i2 alt [ok, err] i3)",
    {
      i1: ["", "A", "call", "B", "ping", [], [], ""],
      i2: ["", "B", "return", "A", "pong", [], ["ok"], ""],
      i3: ["", "B", "return", "A", "fail", [], ["err"], ""]
    }
  );
  const loopNode = doc.ast.children[0];
  assert.equal(loopNode.kind, "loop");
  assert.equal(loopNode.min, null);
  assert.equal(loopNode.max, 3);
  assert.equal(loopNode.guard, "retry");

  const altNode = doc.ast.children[1];
  assert.equal(altNode.kind, "alt");
  assert.equal(altNode.operands[0].guard, "ok");
  assert.equal(altNode.operands[1].guard, "err");
});

test("getGatePosition computes all 4 frame sides accurately", () => {
  const geom = { x: 100, y: 200, width: 300, height: 100 };
  assert.deepEqual(getGatePosition(geom, { side: "left", offset: 0.5 }), { x: 100, y: 250 });
  assert.deepEqual(getGatePosition(geom, { side: "right", offset: 0.25 }), { x: 400, y: 225 });
  assert.deepEqual(getGatePosition(geom, { side: "top", offset: 0.5 }), { x: 250, y: 200 });
  assert.deepEqual(getGatePosition(geom, { side: "bottom", offset: 1 }), { x: 400, y: 300 });
});
