# Pretty Sequence Diagrams Generator (Group B)

一個零外部 Python 依賴的自動化編譯與視覺化管線（Pipeline），將基於 **Structure-Behavior Coalescence (SBC)** 理論的 **修訂版行程代數（Revised Process Algebra）** 與 **8 欄位受保護交互表（Guarded Interaction Table, GIT）**，編譯為標準化中間 AST JSON（`schema.json` v1.0），並渲染為美觀、防重疊且符合 UML/SysML 標準的 **Sequence Diagrams（循序圖）**。

---

## 系統架構（Three-Stage Compiler Pipeline）

![Pipeline Architecture](examples/pipeline-architecture.svg)

1. **Module 1 — Parser & AST Builder（`parser.py`、`schema.json`）**
   - 實作純 Python 標準函式庫遞迴下降解析器，支援完整 Revised Process Algebra 語法。
   - 支援 JSON、Markdown 表格、CSV 與 Python 8-tuple / dict 多格式 GIT 載入（同時相容英文與希臘字母欄位 `C, Ξ, N, Γ, Λ, Θ_in, Θ_out, Π`）。
   - 自動依呼叫流向由左至右排序生命線（減少箭頭交叉），並預先計算 `label`、`label_length` 與 `layout_hints`（`pair_spacings`、最大嵌套深度等）。
2. **Module 2 — Layout & Pretty Renderer（`renderer.py`、`theme.puml`、`svg_renderer.py`）**
   - **PlantUML 後端（`renderer.py`、`theme.puml`）**：讀取 `schema.json` v1.0 中間 JSON，輸出自包含（self-contained）美化主題 PlantUML 腳本，並支援透過本機 PlantUML JAR 在沙盒模式（`PLANTUML_SECURITY_PROFILE=SANDBOX`）匯出高解析度 SVG 與 PNG。
   - **零依賴原生 SVG 後端（`svg_renderer.py`）**：純 Python 標準函式庫實作，**不需安裝 Java 或 PlantUML JAR** 即可直接將 `schema.json` v1.0 AST 渲染為高解析度、防重疊、支援 CJK 寬度估算與 `strict`/`seq` 視覺區分的標準 UML SVG 循序圖。
   - 內建動態間距防重疊計算、長標籤自動換行、特殊字元安全跳脫、激活條（Activation Bars）平衡管理與多層嵌套複合片段繪製。
3. **Module 3 — End-to-End Pipeline & Test Suite（`main.py`、`test_cases/`、`tests/`）**
   - 透過 `main.py` 一鍵串接 `parser.py` → `renderer.py`，支援單一案例、批次編譯整個 `test_cases/` 與直接輸入表達式＋GIT 表格。

---

## 視覺輸出展示

以下為 `test_cases/01_login_retry.json` 經由本管線編譯生成的實際循序圖（涵蓋嚴格順序 `>>`、`loop(1, 3)[retry]`、`opt[valid]`、`alt`、`ref`、`raise`、激活條與 Transition Action 註記）：

![Login and Retry Sequence Diagram](examples/login-sequence.svg)

### 零依賴原生 SVG 展示（免 Java 直接由 `svg_renderer.py` 產出）

- **Case 02 — 多層嵌套電商結帳（`strict`/`seq`、`par`、`critical`、`break`、`assert`、`neg`、`ignore`、`consider`、`0`、`◉`）**

  ![Nested Checkout Fragments SVG](examples/svg/02_nested_checkout_fragments.svg)

- **Case 03 — 5 生命線超長標籤防重疊與特殊字元跳脫**

  ![Long Labels Anti-Overlap SVG](examples/svg/03_long_labels_anti_overlap.svg)

- **Case 04 — 跨圖相容屬性（`SMDattrib`、`ADattrib`、`fork`/`join`、`pseudo(...)`、`C`/`©`）**

  ![Cross-Diagram Compatibility SVG](examples/svg/04_cross_diagram_compatibility.svg)

- **Case 05 — 邊界案例、自呼叫與優雅降級**

  ![Edge Cases and Degradation SVG](examples/svg/05_edge_cases_degradation.svg)

---

## 語法與功能涵蓋表

| 類別 | 支援語法 / 功能 | AST / 視覺呈現 |
| :--- | :--- | :--- |
| **嚴格與寬鬆順序** | `>>`、`.`、`strict`、`(strict: ...)`、`seq`、`(seq: ...)` | `SequenceNode`（區分 `strict` / `weak` 與 `explicit_frame`，渲染 `group strict` / `group seq`） |
| **分支與平行** | `alt`（含 `[guard] expr`）、`par` | `CombinedFragmentNode`（`alt` / `par` 多分區虛線框） |
| **複合片段（`CFtype`）** | `neg`、`critical`、`opt[cond]`、`break[cond]`、`assert[cond]`、`ignore[i, ...]`、`consider[i, ...]`、`loop(min, max)[cond]`（支援 `*` 無上限） | 完整嵌套 `CombinedFragmentNode` 與 PlantUML 原生／`group` 框線 |
| **終止、引用與事件** | `0`、`◉`、`C`、`©`、`ref A`、`raise[name]` | `TerminalNode`、`RefNode`（`ref over ...`）、`RaiseNode` |
| **跨圖相容屬性** | `([attribs]: expr)` 含 `SMDattrib`（`defer`、`invariant`）、`ADattrib`（`swimlanes`、`inlane`、`interrupt`、`catch`、`activityFinal`）、`fork`、`join`、`pseudo(...)` | `AnnotatedNode` / `PseudoNode`，自動記錄 `DEGRADED_CROSS_DIAGRAM_ATTRIB` 警告並以註記優雅降級呈現 |
| **GIT 8 欄位** | $(C, \Xi, N, \Gamma, \Lambda, \Theta_{in}, \Theta_{out}, \Pi)$，`N ∈ {call, return, combined}` | 實線呼叫箭頭、虛線返回箭頭、`combined` 呼叫＋返回對、自動激活條與 `Action:` 註記 |

---

## 快速開始（CLI 使用方式）

需要 **Python 3.10+**（核心解析、PlantUML 生成與**原生 SVG 匯出**皆零外部依賴；若要透過 PlantUML 額外匯出 PNG 圖片，另需本機安裝 Java 與 PlantUML JAR）。

### 1. 一鍵編譯測試案例（`main.py`）
```bash
# 編譯單一測試案例並輸出 PlantUML 至標準輸出
python main.py --case test_cases/01_login_retry.json

# 零依賴直接批次產出全部測試案例的 SVG 循序圖（不需 Java）
python main.py --all-cases test_cases --format svg -o examples/svg/

# 同時產出 .puml、原生 .svg 與中間 AST JSON
python main.py --all-cases test_cases --format both -o build/ --save-ast

# 搭配本機 PlantUML JAR 額外匯出 PlantUML SVG 與 PNG
python main.py --all-cases test_cases -o build/ --save-ast --plantuml-jar /path/to/plantuml.jar

# 直接傳入 Process Algebra 字串與 GIT 檔案（JSON / CSV / Markdown 皆可）
python main.py --expr "i1 >> (opt[ok]: i2)" --git my_git.md --title "My Flow" --format svg -o my_flow.svg --ast-out my_flow.ast.json
```

### 2. 單獨呼叫各階段模組
```bash
# Stage 1: Process Algebra + GIT -> schema v1.0 AST JSON
python parser.py --expr "i1 >> (opt[ok]: i2)" --git my_git.json --title "Demo" -o ast.json

# Stage 2A: schema v1.0 AST JSON -> PlantUML（可加 --plantuml-jar 匯出 SVG/PNG）
python renderer.py ast.json -o diagram.puml

# Stage 2B: schema v1.0 AST JSON -> 零依賴原生 SVG（免 Java）
python svg_renderer.py ast.json -o diagram.svg
```

### 3. Python API 串接
```python
from main import run_pipeline, run_svg_pipeline

git = {
    "i1": ("", "Client", "call", "Server", "login", ["user", "pwd"], [], ""),
    "i2": ("ok", "Server", "return", "Client", "issueToken", [], ["token"], ""),
}
ast_doc, plantuml_source = run_pipeline(
    "i1 >> (opt[ok]: i2)",
    git,
    title="Simple Auth",
)
ast_doc, svg_source = run_svg_pipeline(
    "i1 >> (opt[ok]: i2)",
    git,
    title="Simple Auth",
)
```

---

## 內建測試案例（`test_cases/`）

| 案例檔案 | 驗證重點 |
| :--- | :--- |
| `test_cases/01_login_retry.json` | 登入重試流程：`>>`、`loop(1, 3)[retry]`、`opt[valid]`、帶條件 `alt`、`ref`、`raise`、三種互動性質與 `actions` |
| `test_cases/02_nested_checkout_fragments.json` | 深度嵌套電商結帳：`strict`/`seq` 區分、`par`、`critical`、`break`、`assert`、`neg`、`ignore`、`consider`、`0`、`◉` |
| `test_cases/03_long_labels_anti_overlap.json` | 5 條生命線、超長標籤（>70 字元）自動換行與動態間距、PlantUML/Creole 特殊字元跳脫 |
| `test_cases/04_cross_diagram_compatibility.json` | `SMDattrib`（`defer`、`invariant`）、`ADattrib`（`swimlanes`、`inlane`、`interrupt`、`catch`、`activityFinal`）、`fork`/`join`、`pseudo(...)`、`C`/`©` |
| `test_cases/05_edge_cases_degradation.json` | `.` 與 `strict` 關鍵字、`loop(0, *)`、無條件 `loop`/`opt`、自呼叫、空操作 `combined` 與未定義互動優雅降級 |

---

## 執行自動化測試

```bash
python -m unittest discover -s tests -v
```

測試套件涵蓋：
- `tests/test_setup.py`：專案規格與協作中繼資料檢查
- `tests/test_schema.py`：JSON Schema Draft 2020-12 完整性、內部 `$ref` 與內嵌範例檢查
- `tests/test_parser.py`：全語法遞迴下降解析、多格式 GIT 載入、生命線排序、排版提示與錯誤回報
- `tests/test_renderer.py`：PlantUML 渲染器全 AST 節點與複合片段、激活條平衡、字元跳脫、邊界與錯誤處理
- `tests/test_svg_renderer.py`：零依賴原生 SVG 渲染器 XML 結構驗證、防重疊動態間距、`strict`/`seq` 區分與 CLI 測試
- `tests/test_pipeline.py`：全部 `test_cases/*.json` 端對端編譯、`schema.json` 契約驗證與 PlantUML 結構平衡驗證

---

## 專案結構與協作分工

```text
.
├── assignment.md            # 小組專題規格
├── schema.json              # Module 1 -> Module 2 標準中間 JSON Schema (v1.0)
├── parser.py                # Module 1: 遞迴下降解析器、GIT 載入器與生命線排序 (P18)
├── renderer.py              # Module 2: PlantUML 美化渲染器與 SVG/PNG 匯出 (anthony)
├── theme.puml               # Module 2: 客製化視覺主題樣式 (anthony)
├── svg_renderer.py          # Module 2/3: 零依賴純 Python 原生 SVG 渲染器 (P17)
├── main.py                  # Module 3: 前後端端對端管線與 CLI 入口 (--format plantuml|svg|both)
├── test_cases/              # Module 3: 5 組多層嵌套、防重疊、跨圖與邊界測試案例
├── examples/                # 實際渲染範例 (.puml / .svg / .png 與 examples/svg/ 原生 SVG)
└── tests/                   # unittest 自動化測試套件
```

---

## Group A + B + C 跨組整合 Final Project（`C-01` ～ `C-07` 已完成）

本專案已完成三組優勢整合（詳見 [docs/group-c-handoff/INTEGRATION_REPORT.md](docs/group-c-handoff/INTEGRATION_REPORT.md)）：
- **Group B（基底）**：`parser.py`、`schema.json` v1.0、8 欄位 GIT 載入、`main.py` 批次流程
- **Group A（主要 SVG 外觀，來源留存於 `group_a/`）**：`integrated_renderer.mjs` 保留 Group A 的標準 UML 2.5 `sd` 外框、五邊形標籤、生命線白底遮罩與生命週期圖示
- **Group C（補強模組）**：直接串接 `src/frames.js`（`getGatePosition` 四邊 Gate 座標）與 `src/validation.js`（幾何驗證）

```bash
# 批次透過 A+B+C 整合路徑產出全部 5 個案例 SVG
python main.py --all-cases test_cases --format integrated -o examples/integrated/ --save-ast

# 啟動 A+B+C 整合互動網頁預覽與 SVG 下載（預設 http://127.0.0.1:8780）
python integrated_web.py

# 執行完整跨組回歸測試（Python 41 項 + Node 10 項）
python -m unittest discover -s tests -v
node --test basicGraphics.test.js
node --test tests/test_integrated_renderer.mjs
```
