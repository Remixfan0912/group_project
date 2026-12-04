# Assignment: Group C SVG Rendering Handoff to Group B

**Date:** 2026-12-04  
**Provider:** Group C  
**Recipient:** Group B  
**Status:** Integration assignment; implementation and cross-group acceptance are pending.  
**Source baseline:** Group C `integration` at `2f92f0f733ac1c1b6c4b660c5ca3d4cea19173a0`.

## 中文交接摘要

以 B 組程式為基底，B 保留行程代數解析、GIT 載入、Schema 驗證、批次流程與可沿用的排版能力；A 負責網頁操作與主要 SVG 圖形呈現；C 提供可選用的訊息、片段、框線、gate 座標與繪圖驗證模組，補足最終版本的缺漏。

本文件是 C 組給 B 組的整合工作規格，不代表已完成整合。兩張附件保留原始分工建議；「圖使用 A 組」是後續決定，因此 C 的模組作為補強來源，不強制另外啟用一套完整繪圖器。遇到 A、C 都有的圖形，只選一個實作，避免重複繪製。

## 1. Objective and agreed architecture

Use Group B as the application baseline and Group A as the primary SVG renderer. Reuse selected Group C capabilities where the final renderer has missing functionality or where a shared regression fixture is useful.

Target flow:

`Process algebra + GIT -> Group B parser -> validated intermediate model -> adapter and layout -> Group A primary SVG renderer + selected Group C helpers -> SVG preview/export`

Group C's Java parser is reference material, not a required runtime dependency for this handoff. This assignment does not replace Group B's parser with Group A's parser or Group C's parser.

## 2. Reference responsibility allocation

The original Chinese and English screenshots are included unchanged in section 10. The table below clarifies how to apply them together with the later decision to use Group A's graphics.

| Component | Preferred implementation | Group C handoff role |
|---|---|---|
| Process algebra parsing and GIT loading | Group B | Supply compatible rendering cases; do not replace the parser |
| Intermediate data format validation | Group B schema, extended as needed | Document additional message, frame and gate requirements |
| Web input, example selection and SVG download | Group A | Supply helpers only where needed |
| Primary SVG drawing and appearance | Group A | Preserve A's primary renderer; port selected C capabilities |
| SVG messages, fragments and gate helpers | Selected Group C modules | Optional additions after comparing against A's existing support |
| Automatic layout and batch export | Group B capabilities where reusable | Consume generated geometry; add geometry translation where needed |
| Shared regression cases | All three groups | Contribute C fixtures and validation cases |

Group B's Python SVG coordinates, PlantUML layout hints, Group A metadata and Group C model/layout JSON are not interchangeable. A conversion layer is required. A `.puml` file is not an SVG geometry contract.

## 3. Group C modules available for reuse

Paths below are relative to the repository root. Links resolve when this folder is placed at `docs/group-c-handoff/`.

| Source | Current capability | Integration note |
|---|---|---|
| [src/messageArrows.js](../../src/messageArrows.js) | Synchronous/asynchronous/reply arrows, synchronous self-call, found/lost and creation/destruction message primitives | Prefer A's existing message drawing; port only missing behavior |
| [src/layoutAdapter.js](../../src/layoutAdapter.js) | Converts C model message types and message coordinates into drawing options | Uses C IDs and uppercase message types; do not pass B AST directly |
| [src/fragments.js](../../src/fragments.js) | Fragment tabs, operand separators, guards and recursive fragment drawing | Geometry is supplied externally; recursive drawing does not prove child-frame containment |
| [src/frames.js](../../src/frames.js) | Reference frames, diagram frames and `getGatePosition` | Gate helper computes boundary coordinates; full message-to-gate binding still needs integration |
| [src/validation.js](../../src/validation.js) | Checks for geometry, fragment, reference and diagram-frame inputs | Check exact coverage; add final-model and layout containment validation |
| [src/fragmentAdapter.js](../../src/fragmentAdapter.js) | Converts C model fragments, detects repeated/cyclic references and unreachable fragments | Its model contract differs from A's AST |
| [basicGraphics.js](../../basicGraphics.js) | Participants, lifelines, explicit activations and named SVG layers | Uses `window.BasicGraphics`; optional, avoid duplicating A's base graphics |
| [src/sequenceRenderer.js](../../src/sequenceRenderer.js) | Reference entry point `renderSequenceDiagram(svg, model, layout)` | Reference integration path, not a replacement for A's renderer |

### Scope and known limitations

- C consumes externally supplied coordinates; it does not generate automatic layout.
- C's current `layoutAdapter.js` rejects non-synchronous self messages. A reply-to-self must not be silently converted to a synchronous self-call.
- C activation metadata is explicit; automatic call/return lifetime inference is not supplied by this module set.
- `getGatePosition` supports left/right/top/bottom with an offset in `[0,1]`. It does not resolve interaction semantics, draw a complete gate connection or automatically connect messages.
- C's interface document contains older draft statements as well as later integration notes. Inspect the pinned source and tests when they disagree; this assignment does not declare every draft proposal implemented.
- No claim of full UML/SysML conformance or universal overlap prevention is made.

## 4. Required adapter contract

Do not change Group B's core AST shape just to imitate C. Add rendering metadata or an explicit versioned rendering model where needed, and validate it before drawing. The following are requirements for the new adapter, not already implemented cross-group APIs.

| Data | Required handling |
|---|---|
| Lifelines | Stable IDs, display names, order and translated coordinates; distinguish center x from rectangle-left x |
| Message occurrences | Allocate a unique occurrence ID each time an interaction appears; keep the original interaction ID separately |
| Message nature | `call` maps to synchronous by default; `return` maps to reply; `combined` expands to a call and return with separate occurrence IDs |
| Additional message types | Async, create/delete and found/lost require explicit metadata and schema extension; never infer them from method names |
| Self messages | Sender equals receiver; preserve the original type. Unsupported combinations must produce a clear diagnostic |
| Labels | Preserve guard, operation, inputs/outputs and actions; do not discard actions during conversion |
| Fragments | Preserve operator, operand order, guards, nesting, bounds and covered lifelines |
| References | Preserve the target name and explicitly resolve its horizontal span |
| Activations | Supply start/end occurrences and nesting depth or explicit geometry; handle combined calls without unbalanced activations |
| Gates | Supply frame ID, side and normalized offset; bind each message endpoint explicitly |
| Layout | Supply finite coordinates, positive dimensions, frame bounds and sufficient text space |
| Unsupported nodes | Preserve B's degradation warnings; never silently drop `raise`, annotations or other supported B constructs |

C's current model uses `SYNCHRONOUS`, `ASYNCHRONOUS`, `REPLY`, `CREATE`, `DELETE`, `FOUND`, `LOST`. Its primitive renderer uses lowercase types, with `DELETE -> destroy`. Group A uses its own type names; map at the adapter boundary.

Example of C's existing gate helper, not a proposed new implementation:

```javascript
import { getGatePosition } from './src/frames.js';
const point = getGatePosition(
  { x: 80, y: 120, width: 600, height: 300 },
  { side: 'right', offset: 0.5 }
);
// point is { x: 680, y: 270 }
```

## 5. Integration tasks for Group B

| ID | Task | Completion evidence |
|---|---|---|
| C-01 | Pin the A/B/C source revisions used and inventory A/C feature overlap | Revision record and list of selected helpers |
| C-02 | Define the B-to-renderer model, occurrence IDs, coordinate conventions and optional schema extensions | Versioned contract and one valid/invalid fixture |
| C-03 | Make A's drawing stage consume B's parsed result, through an adapter | Same B input produces the expected SVG without a second authoritative parse |
| C-04 | Port only missing C message/frame/gate functionality into the primary rendering path | Focused regression for each imported behavior |
| C-05 | Translate reusable B layout data, and compute missing geometry | Long-label, nested-frame and gate-position checks |
| C-06 | Connect preview, SVG download and batch workflow | Interactive render/download plus batch output of the five B examples |
| C-07 | Run shared regression and document unsupported inputs | Test summary with versions, failures and remaining limitations |

No new Python-to-browser service or CLI flag is prescribed as already available. Choose a file-import workflow or a local service during C-03/C-06 and document its installation and run commands.

## 6. Acceptance criteria

- [ ] Group B remains the application baseline; its parser/GIT behavior is retained.
- [ ] Group A remains the primary SVG drawing implementation and visual style.
- [ ] Each selected C helper has an explicit integration point; overlapping primitives are not drawn twice.
- [ ] All baseline B tests pass. Hong reported 34 tests passing on the downloaded local version; record the actual count and exact commit in the integrated run rather than assuming a fixed count.
- [ ] All five B cases produce SVG through the new primary path, or unsupported behavior is explicitly reported as an acceptance failure/limitation.
- [ ] Repeated interaction IDs produce distinct occurrence IDs with correct ordering.
- [ ] Nested child frames and their content remain inside their parent frames in both x and y; the observed inner-opt/outer-loop overflow does not recur.
- [ ] Long labels remain readable, avoid clipping and prefer natural token/word boundaries where possible. A single unbreakable token has an explicit fallback.
- [ ] Call/return/combined, synchronous self-call, lifecycle and found/lost cases retain their intended notation. Unsupported extra types receive diagnostics.
- [ ] Gate endpoint coordinates match frame boundaries on all four sides; invalid sides and offsets are rejected.
- [ ] Missing geometry, duplicate/cyclic IDs and invalid references produce clear errors.
- [ ] SVG download preserves the displayed result, and batch output corresponds to the same input model.
- [ ] Cross-diagram annotations and unresolved interactions retain B's warnings; strict-GIT mode rejects unresolved interactions.

## 7. Existing C verification and fixtures

Run from the C repository root:

```cmd
node --test basicGraphics.test.js
py -m http.server 8000
```

Open these pages under `http://localhost:8000/`:

| Page | Purpose |
|---|---|
| `demo-arrows.html` | Message primitives |
| `demo-lifecycle.html` | Creation/destruction presentation |
| `tests/test-fragments.html` | Nested fragments |
| `tests/test-frames.html` | Reference and diagram frames |
| `tests/test-advanced.html` | Advanced fragment operators |
| `tests/test-gates.html` | Four gate boundary positions |
| `tests/test-validation.html` | Invalid input checks |
| `tests/test-review.html` | Part D regression checks |

Useful existing fixtures: `layout-sample.json`, `layout-message-types.json`, `layout-activation-reference.json`, `layout-strict-seq.json`. They are examples of C's layout format, not ready-made B/A adapters.

**Verification for this handoff:** the seven `basicGraphics.test.js` Node tests were rerun and passed against the pinned C baseline on 2026-12-04. Browser pages, Java tests and cross-group integration were not rerun or accepted as part of preparing this document. Historical README totals must not be relabeled as current integrated test results.

## 8. Deliverables expected from the integration work

1. B-to-renderer adapter and documented rendering model/schema changes.
2. A-based renderer with selected C enhancements and source attribution.
3. Interactive SVG preview/download and documented batch path.
4. Shared fixtures and regression results, including nested-frame containment.
5. Updated run instructions, revision record and known limitations.

This handoff itself contains this assignment and the two original responsibility screenshots. Source code remains in the C repository; there is no completed A/B/C implementation in this package.

## 9. Source references

- Group B baseline: https://github.com/Remixfan0912/group_project
- Group A primary renderer: https://github.com/raweggwithsalt/pretty-sequence-diagrams
- Group C source branch: https://github.com/chiahonglin1124-cyber/UML-Sequence-Renderer/tree/integration
- Pinned Group C source: https://github.com/chiahonglin1124-cyber/UML-Sequence-Renderer/tree/2f92f0f733ac1c1b6c4b660c5ca3d4cea19173a0

## 10. Original responsibility screenshots

These are planning references, not test-result evidence. They are preserved unchanged. The later choice of A as the primary drawing implementation is clarified in sections 1–2.

### Chinese reference

![Original Chinese component selection](images/component-selection-zh.webp)

### English reference

![Original English component selection](images/component-selection-en.webp)
