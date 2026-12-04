# UML/SysML Sequence Diagram Renderer & Process Algebra Compiler (Group B — Integrated Final Project)

一個零外部依賴的 **瀏覽器原生 UML 2.5.1 循序圖渲染器（HTML + JavaScript + SVG）**、**SBC 修訂版行程代數（Revised Process Algebra）解析器與 8 欄位 GIT 管線**，並完成 **Group A + B + C 跨組優勢整合**。

---

## 核心特色（對齊 UML 2.5.1 與課程大系統規格）

- **純瀏覽器原生黑白 UML 2.5.1 SVG 渲染（`web/index.html`）**：零後端、零 Java 依賴，於瀏覽器直接輸入 Process Algebra 與 GIT JSON 即時繪製出版級純白底黑線 SVG 並支援一鍵匯出 `.svg`。
- **完整 8 種 UML 2.5.1 訊息箭頭**：支援 `synchronous`、`asynchronous`、`reply`、`self`、`create`、`destroy`、`found`、`lost`（雙向皆支援）。
- **版面配置與繪圖解耦（`external_layout` 介面）**：支援外部系統決定生命線順序（`lifeline_order`）、精確水平座標（`lifeline_x`）、外層 `sd <title>` 外框（`show_diagram_frame`）、明確嵌套激活條（`activations`）與註記（`notes`）。
- **完整 SD 行程代數語法（`parser.py` & `schema.json` v1.0）**：支援 `>>`、`.`、`strict`、`seq`、`alt`（含 `s1 alt [c1, c2] s2` 與 `[c1] s1 alt [c2] s2`）、`par`、`opt[cond]`、`loop(max)` / `loop(min, max)[cond]`、`break[cond]`、`critical`、`neg`、`assert[cond]`、`ignore[i, ...]`、`consider[i, ...]`、`ref A`、`raise[name]`、`0`/`◉`/`C`/`©` 與跨圖屬性優雅降級。
- **多渲染後端與跨組 A+B+C 整合**：同時提供 `web/` 純瀏覽器黑白渲染器、`integrated_renderer.mjs`（Group A 主視覺 + Group C `getGatePosition`/`validateGeometry` + Group B 解析器）、純 Python 零依賴 `svg_renderer.py`，以及 `renderer.py`（PlantUML）。

---

## 出版級黑白 SVG 與原生 SVG 視覺成果

### 1. 全 8 種 UML 2.5.1 訊息箭頭總覽（`examples/bw-all-8-arrows.svg`）
![All 8 UML 2.5.1 Message Styles](examples/bw-all-8-arrows.svg)

### 2. 外部生命線排序與嵌套激活條（`examples/bw-external-layout.svg`）
![External Lifeline Order and Nested Activations](examples/bw-external-layout.svg)

### 3. 完整行程代數流程：`alt [ok, not ok]` + `loop(1, 3)[retry]` + `opt[valid]` + `ref`（`examples/bw-login-retry.svg`）
![Login and Retry Flow (Monochrome SVG)](examples/bw-login-retry.svg)

### 4. 零依賴原生 SVG 展示（`examples/svg/`）
- **Case 02 — 多層嵌套電商結帳**：![Nested Checkout Fragments SVG](examples/svg/02_nested_checkout_fragments.svg)
- **Case 03 — 5 生命線超長標籤防重疊**：![Long Labels Anti-Overlap SVG](examples/svg/03_long_labels_anti_overlap.svg)
- **Case 04 — 跨圖相容屬性**：![Cross-Diagram Compatibility SVG](examples/svg/04_cross_diagram_compatibility.svg)
- **Case 05 — 邊界案例與降級**：![Edge Cases and Degradation SVG](examples/svg/05_edge_cases_degradation.svg)

---

## 快速開始

### A. 啟動瀏覽器原生黑白 SVG 渲染器（P18 `web/index.html`）
```bash
python -m http.server 8000
```
開啟 `http://localhost:8000/web/index.html`（內建 6 組展示案例、Swap External Lifeline Order 與一鍵匯出 `.svg`）。

### B. 啟動 Group A + B + C 跨組整合網頁介面（`integrated_web.py`）
```bash
python integrated_web.py
```
開啟 `http://127.0.0.1:8780`（由 Group B `parser.py` + `integrated_adapter.py` 解析並以 Group A 視覺風格 + Group C Gate/Validation 即時預覽與 1:1 下載 `.svg`）。

### C. Python CLI 批次編譯（`main.py`）
```bash
# 1. 透過 A+B+C 跨組整合路徑批次產出全部 5 個案例 SVG
python main.py --all-cases test_cases --format integrated -o examples/integrated/ --save-ast

# 2. 零依賴純 Python 直接產出 SVG（免 Java / 免 Node）
python main.py --all-cases test_cases --format svg -o examples/svg/

# 3. 同時產出 PlantUML (.puml)、原生 SVG 與中間 AST JSON
python main.py --all-cases test_cases --format both -o build/ --save-ast

# 4. 單獨執行 Stage 1 Parser（支援 JSON / CSV / Markdown GIT）
python parser.py --expr "i1 >> (i2 alt [ok, err] i3)" --git my_git.md -o ast.json
```

---

## 自動化測試驗證

```bash
# 1. Python 完整測試套件（42 項：Schema、Parser BNF、PlantUML、Python SVG、Pipeline、A+B+C 驗收）
python -m unittest discover -s tests -v

# 2. P18 瀏覽器黑白 UML 2.5.1 SVG 渲染器與 JS 解析器測試
node --test tests/test_web_renderer.mjs

# 3. Group C 基準測試
node --test basicGraphics.test.js

# 4. Group A+B+C 整合渲染器與 Gate 測試
node --test tests/test_integrated_renderer.mjs
```

---

## 專案結構與跨組整合

詳見跨組整合驗收報告：[docs/group-c-handoff/INTEGRATION_REPORT.md](docs/group-c-handoff/INTEGRATION_REPORT.md)

```text
.
├── web/                            # P18 純瀏覽器黑白 UML 2.5.1 SVG 渲染器與 JS 解析器
├── group_a/                        # Group A 鎖定來源封存 (3db4688)
├── src/                            # Group C SVG 輔助模組 (frames.js getGatePosition, validation.js 等)
├── docs/group-c-handoff/           # Group C 交接規格與 A+B+C 整合報告 (INTEGRATION_REPORT.md)
├── schema.json                     # 標準中間 AST & 外部版面 JSON Schema (v1.0)
├── parser.py                       # Stage 1: Python 遞迴下降解析器與多格式 GIT 載入器 (P18)
├── integrated_adapter.py           # B -> A+C 轉換層與嵌套框線包含排版引擎 (P17)
├── integrated_renderer.mjs         # A+B+C 整合 SVG 渲染器 (Group A 視覺 + Group C Gate/Validation)
├── integrated_web.py               # A+B+C 互動網頁預覽與 SVG 下載伺服器
├── svg_renderer.py                 # 零依賴純 Python 原生 SVG 渲染器 (P17)
├── renderer.py / theme.puml        # PlantUML 渲染器與樣式主題 (anthony)
├── main.py                         # Python 端對端 CLI 入口 (--format plantuml|svg|both|integrated)
├── test_cases/                     # 5 組多層嵌套與邊界測試案例
├── examples/                       # 黑白 SVG、原生 SVG、A+B+C 整合 SVG 與 PlantUML 範例
└── tests/                          # Python unittest + Node.js 自動化測試套件
```
