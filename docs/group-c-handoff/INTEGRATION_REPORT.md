# Cross-Group A + B + C Integration Report (C-01 ～ C-07)

**Date:** 2026-12-04  
**Status:** Integrated & Verified

## 1. Pinned Source Revisions (C-01)

| Group | Repository | Pinned Revision | Role in Final Project |
| :--- | :--- | :--- | :--- |
| **Group B (Baseline)** | `https://github.com/Remixfan0912/group_project` (`main`) | `6d1aacc` (merged C at `e41efe9`) | Authoritative Process Algebra parser (`parser.py`), 8-field GIT loader, `schema.json` v1.0, batch CLI (`main.py`), and zero-dependency Python SVG fallback (`svg_renderer.py`). |
| **Group A (Primary SVG Style)** | `https://github.com/raweggwithsalt/pretty-sequence-diagrams` (`main`) | `3db4688503e41788e508dde053bbe7ae9273fc6f` (archived in `group_a/`) | Primary UML 2.5 SVG visual style (`sd <title>` outer frame, pentagon tabs, crisp black-and-white publication aesthetic, lifeline white label halos, `create`/`delete` lifecycle, `found`/`lost` dots, nested activations, dog-eared notes). |
| **Group C (Selected Helpers)** | `https://github.com/chiahonglin1124-cyber/UML-Sequence-Renderer` (`handoff/group-c-to-b`) | `daf03872eb4b2baeaabd9320ffeb1cd9165a1432` (source baseline `2f92f0f`) | Reused `getGatePosition` (`src/frames.js`) for 4-side frame gate coordinates, `validateGeometry` (`src/validation.js`), Group C message type mapping (`SYNCHRONOUS`/`ASYNCHRONOUS`/`REPLY`/`CREATE`/`DELETE`/`FOUND`/`LOST`), and regression fixtures. |

### A / C Feature Overlap & Selection Inventory (C-01)
- **Primary SVG drawing (participants, lifelines, activations, messages, fragments, refs, notes)**: Group A visual style is preserved as the single primary renderer (`integrated_renderer.mjs`). Group C's `basicGraphics.js`, `src/messageArrows.js`, and `src/fragments.js` are retained in the repo for reference/regression without duplicate drawing.
- **Gate boundary geometry & geometry validation**: Group C's `getGatePosition` (`src/frames.js`) and `validateGeometry` (`src/validation.js`) are directly imported by `integrated_renderer.mjs` at explicit integration points.
- **Authoritative parsing**: Group B's `parser.py` (`schema.json` v1.0) is the sole authoritative parser. Neither Group A's `parse()` nor Group C's Java parser runs as a second authoritative parse.

---

## 2. Implemented Integration Artifacts (C-02 ～ C-06)

| Task | Deliverable | File(s) |
| :--- | :--- | :--- |
| **C-02** | Versioned B-to-renderer contract (`render_model_version: "1.0"`), unique `occurrence_id` per interaction occurrence, explicit extra message type mapping, and strict geometry/containment/gate validation | `integrated_adapter.py` |
| **C-03** | Integrated SVG renderer consuming Group B's adapted model in Group A's primary visual style (zero second parse) | `integrated_renderer.mjs` |
| **C-04** | Explicit reuse of Group C's `getGatePosition` (`src/frames.js`) and `validateGeometry` (`src/validation.js`), plus `create`/`delete`/`found`/`lost` message support | `integrated_renderer.mjs`, `integrated_adapter.py` |
| **C-05** | Anti-overlap horizontal layout, natural token/word-boundary wrapping with unbreakable-token fallback, and mathematically guaranteed parent-child frame containment in both `x` and `y` | `integrated_adapter.py` |
| **C-06** | Interactive browser preview + 1:1 SVG download (`integrated_web.py`) and batch CLI (`python main.py --all-cases test_cases --format integrated -o examples/integrated/ --save-ast`) | `integrated_web.py`, `main.py`, `examples/integrated/` |
| **C-07** | Shared Python + Node regression suites verifying all acceptance criteria | `tests/test_integrated_abc.py`, `tests/test_integrated_renderer.mjs` |

---

## 3. Acceptance Criteria Verification (C-07)

- [x] Group B remains the application baseline; its parser/GIT behavior is retained.
- [x] Group A remains the primary SVG drawing visual style (`group_a/` attributed; `integrated_renderer.mjs` implements Group A's look on Group B's adapted model).
- [x] Selected Group C helpers (`getGatePosition`, `validateGeometry`) have explicit integration points; overlapping primitives are not drawn twice.
- [x] All baseline Group B Python tests + new integrated A+B+C tests pass: **41 / 41 passed** (`python -m unittest discover -s tests -v`).
- [x] Group C Node baseline tests pass: **7 / 7 passed** (`node --test basicGraphics.test.js`).
- [x] Integrated A+B+C Node tests pass: **3 / 3 passed** (`node --test tests/test_integrated_renderer.mjs`).
- [x] All 5 Group B cases (`01` ～ `05`) compile through the integrated A+B+C path into `examples/integrated/*.svg`.
- [x] Repeated interaction IDs (e.g., `i5` in Case 02) produce distinct `occurrence_id` values in order.
- [x] Nested child frames and their content remain strictly inside their parent frames in both `x` and `y`.
- [x] Long labels wrap at natural token/word boundaries with an explicit fallback for unbreakable tokens.
- [x] `call`/`return`/`combined`, synchronous self-call, explicit `create`/`delete`, and `found`/`lost` retain their intended notation; unsupported extra types raise clear errors.
- [x] Gate endpoint coordinates match frame boundaries on all four sides (`left`/`right`/`top`/`bottom`); invalid sides and offsets outside `[0, 1]` are rejected.
- [x] Missing geometry, duplicate/cyclic IDs, and containment violations produce clear errors.
- [x] Interactive Web UI (`integrated_web.py`) renders via `integrated_renderer.mjs` and downloads the exact displayed SVG matching batch output.
- [x] Cross-diagram annotations and unresolved interactions retain Group B warnings; `strict_git=True` rejects unresolved interactions.

---

## 4. Run Commands & Known Limitations

### Run Commands
```bash
# 1. Batch-render all 5 Group B cases via integrated A+B+C path (requires Python 3.10+ and Node.js 20+)
python main.py --all-cases test_cases --format integrated -o examples/integrated/ --save-ast

# 2. Launch interactive A+B+C Web UI (preview + 1:1 SVG download)
python integrated_web.py

# 3. Run full regression suites
python -m unittest discover -s tests -v
node --test basicGraphics.test.js
node --test tests/test_integrated_renderer.mjs
```

### Known Limitations
- `--format integrated` invokes Node.js (`node integrated_renderer.mjs`); environments without Node.js can still use `--format svg` (zero-dependency pure-Python `svg_renderer.py`) or `--format plantuml`.
- Optional PlantUML PNG export still requires a local Java runtime and `plantuml.jar`.
- Extra UML message types (`async`, `create`, `delete`, `found`, `lost`) and `gates` are supplied via explicit metadata (`message_metadata` / `gates`) rather than inferred from method names.
