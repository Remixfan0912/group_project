import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { renderIntegratedSvg, validateIntegratedModel } from "../integrated_renderer.mjs";
import { getGatePosition } from "../src/frames.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..");

test("Group C getGatePosition computes exact 4-side frame boundary coordinates", () => {
  const frame = { x: 10, y: 20, width: 400, height: 200 };
  assert.deepEqual(getGatePosition(frame, { side: "left", offset: 0.5 }), { x: 10, y: 120 });
  assert.deepEqual(getGatePosition(frame, { side: "right", offset: 0.25 }), { x: 410, y: 70 });
  assert.deepEqual(getGatePosition(frame, { side: "top", offset: 0.5 }), { x: 210, y: 20 });
  assert.deepEqual(getGatePosition(frame, { side: "bottom", offset: 0.75 }), { x: 310, y: 220 });
  assert.throws(() => getGatePosition(frame, { side: "center", offset: 0.5 }));
  assert.throws(() => getGatePosition(frame, { side: "left", offset: -0.1 }));
});

test("integrated_renderer.mjs renders all 5 Group B render models with Group A style", () => {
  const integratedDir = path.join(PROJECT_ROOT, "examples", "integrated");
  const modelFiles = fs.readdirSync(integratedDir).filter((f) => f.endsWith(".render_model.json")).sort();
  assert.equal(modelFiles.length, 5);
  for (const file of modelFiles) {
    const model = JSON.parse(fs.readFileSync(path.join(integratedDir, file), "utf8"));
    const svg = renderIntegratedSvg(model);
    assert.match(svg, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
    assert.match(svg, /<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.match(svg, /id="layer-gates"/);
    assert.match(svg, /sd /);
  }
});

test("validateIntegratedModel rejects containment overflow and invalid gates", () => {
  const modelPath = path.join(PROJECT_ROOT, "examples", "integrated", "01_login_retry.render_model.json");
  const base = JSON.parse(fs.readFileSync(modelPath, "utf8"));
  const badGate = structuredClone(base);
  badGate.gates = [{ id: "g1", frame_id: "sd", side: "invalid", offset: 0.5 }];
  assert.throws(() => validateIntegratedModel(badGate));

  const badFrame = structuredClone(base);
  badFrame.frames[1].x = badFrame.frames[0].x - 5;
  assert.throws(() => validateIntegratedModel(badFrame));
});
