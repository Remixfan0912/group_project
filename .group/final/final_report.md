# Group Final Report

## Assignment
﻿# Project Assignment: Pretty Sequence Diagrams Generator

## 1. Project Overview & Goal
本小組（3 人 + 3 AI Agents）負責期末專題七大任務之一的 **Pretty Sequence Diagrams**。
核心目標是建立一個自動化編譯與視覺化管線（Pipeline），將基於 **Structure-Behavior Coalescence (SBC)** 理論的 **修訂版行程代數（Revised Process Algebra）** 與 **受保護交互表（Guarded Interaction Table, GIT）**，轉換為乾淨、美觀、防重疊且完全符合 UML/SysML 標準的 **Sequence Diagrams（循序圖）**。

* **競爭與合併機制**：多個小組正平行開發同一任務，第二輪將進行跨組評比並合併最佳方案。因此我們的產出必須具備極高的語法涵蓋率、視覺美觀度與完整的使用說明文件。
* **協作規範**：所有進度、分支與任務同步必須透過課程開發的 client 軟體（`groupctl` / `person_client`）進行，並妥善分配 AI 用量（避開 5 小時與 7 天 Rate Limit）。

---

## 2. System Architecture (Pipeline)
系統採用類似編譯器的三階段管線設計，透過標準化的中間 JSON 格式解耦前後端：

```text
[Process Algebra String] + [8-Field GIT]
                  │
                  ▼  (Module 1: Parser / AST Builder)
    [Intermediate AST & Lifelines JSON]
                  │
                  ▼  (Module 2: Layout & Pretty Renderer)
    [PlantUML / Mermaid DSL 或客製化 SVG]
                  │
                  ▼
     [High-Quality Sequence Diagram]
```

---

## 3. Input Specifications (輸入規格)

### A. Revised Process Algebra Grammar (修訂版行程代數語法)
解析器必須完整支援以下 BNF 語法規則，不可遺漏循序圖特有的時序與複合片段語意：

* **基礎運算子**：
  * **嚴格順序（Strict Sequencing）**：`>>`、`.`、`strict`（前一動作完全結束，後一動作才能開始）
  * **寬鬆順序（Weak Sequencing）**：`seq`（僅維持同一 Lifeline 上的局部順序，允許不同 Lifeline 的獨立事件在視覺上交錯）
  * **條件分支與平行**：`alt`、`par`
  * **終止與延續**：`0`、`◉`、`C`、`©`
  * **模組引用與事件**：`ref A`、`raise[name]`
* **複合片段（Combined Fragments, `CFtype`）**：
  * 語法格式：`s ::= '(' CFtype ':' expr ')'`
  * 必須支援類型：`neg`、`critical`、`opt[cond]`、`break[cond]`、`assert[cond]`、`ignore[i, ...]`、`consider[i, ...]`、`loop(min, max)[cond]`
* **屬性括號與跨圖相容語法**：
  * 語法格式：`s ::= '(' { '[' attribs ']:' }? expr ')'`
  * 需能安全解析（或優雅降級呈現）來自狀態機或活動圖的屬性，如 `SMDattrib`（`defer`、`invariant`）、`ADattrib`（`swimlanes`、`inlane`、`interrupt`、`catch`、`activityFinal`）、`fork`、`join` 與 `pseudo(...)`。

### B. Guarded Interaction Table (GIT 8 欄位結構)
每個原子交互動作 $i$ 對應 GIT 中的一筆定義：
$$i = (C, \Xi, N, \Gamma, \Lambda, \Theta_{in}, \Theta_{out}, \Pi)$$

* $C$：Guard condition（觸發條件，需顯示為 `[C]`）
* $\Xi$：Caller（呼叫者元件 $\rightarrow$ 對應圖上的來源 Lifeline）
* $N$：Nature（互動性質：`call` 實線箭頭、`return` 虛線返回箭頭，或 `combined`）
* $\Gamma$：Callee（接收者元件 $\rightarrow$ 對應圖上的目標 Lifeline）
* $\Lambda$：Operation（呼叫的方法名稱）
* $\Theta_{in}$ / $\Theta_{out}$：輸入與輸出參數
* $\Pi$：Transition actions / code（附帶動作）

---

## 4. "Pretty" Visual Requirements (美觀與排版標準)
生成的循序圖必須達成以下視覺標準，才能在第二輪評比中勝出：

1. **生命線（Lifelines）最佳化排列**：根據 GIT 的 $\Xi$ 與 $\Gamma$ 自動建立生命線，並依呼叫關係由左至右合理排序，減少箭頭交叉。
2. **動態間距計算（防重疊）**：依據 `[Guard] method(in): out` 標籤長度自動調整相鄰 Lifeline 之間的水平間距，確保文字絕不重疊或截斷。
3. **完整的複合片段框線（Nested Frames）**：正確繪製多層嵌套的 `alt`、`opt`、`par`、`loop`、`critical`、`neg`、`assert`、`break` 方框，包含分區虛線與左上角條件標籤。
4. **激活條（Activation Bars）**：在呼叫與返回期間自動於接收者生命線上繪製執行矩形（Execution Specification）。
5. **嚴格 vs. 寬鬆時序區分**：明確區分 `strict` 區塊與 `seq` 寬鬆順序的視覺呈現。
6. **高質感輸出**：優先採用 `AST` $\rightarrow$ `PlantUML / Mermaid DSL`（搭配客製化美化主題 `skinparam` / `CSS`）輸出高解析度 SVG 與 PNG。

---

## 5. Team Division of Labor (3 人 + 3 AI 分工)

| 角色 | 負責模組 | 核心產出檔案 | 職責說明 |
| :--- | :--- | :--- | :--- |
| **成員 1（翻譯官）** | Parser & AST Builder | `parser.py`、`schema.json` | 實作遞迴下降解析器，將 Process Algebra 字串與 GIT 表格轉換為標準化、嵌套的 JSON 語法樹（AST）。 |
| **成員 2（小畫家）** | Pretty Renderer | `renderer.py`、`theme.puml` | 讀取標準化 JSON，生成具備美化樣式（配色、間距、Activation Bar、Combined Fragments）的繪圖腳本並匯出 SVG/PNG。 |
| **成員 3（品管員）** | Test Suite & Docs | `test_cases/`、`main.py`、`README.md` | 設計多層嵌套與邊界測試案例（Test Cases），串接前後端管線，並撰寫圖文並茂的展示與說明文件。 |

---

## 6. Agent Execution Guidelines (給 AI Agent 的執行守則)
1. **介面契約優先**：在撰寫程式碼前，先確認 `parser.py` 輸出與 `renderer.py` 輸入的 JSON Schema 完全一致。
2. **模組化與零依賴優先**：核心解析邏輯盡量使用 Python 標準函式庫（`re`、`json`、`dataclasses`），降低環境部署門檻。
3. **漸進式開發**：每次對話聚焦於單一模組或特定語法規則的實作與驗證，避免單次生成過長代碼導致上下文混亂或觸發 Token 限制。


## Result
Completed the Pretty Sequence Diagrams Generator three-stage pipeline on main: Module 1 (schema.json v1.0, parser.py recursive-descent SBC Revised Process Algebra parser, 8-field GIT loader, lifeline ordering, layout hints by P18), Module 2 (renderer.py PlantUML renderer, theme.puml, and rendered SVG/PNG examples by anthony, integrated via C-anthony-686b74da6f), and Module 3 (main.py end-to-end CLI/API, 5 JSON test cases in test_cases/, comprehensive unittest suite across schema/parser/renderer/pipeline with 28/28 tests passing, and illustrated README.md).

## Canonical Commit
5cf85d5a43519549eb3d7314f8c4afb34aefd8e2

## Important Changes
- C-P17-35c5ce44fc: Setup Tic-Tac-Toe assignment, agent instructions, and initial tests (P17)
- C-P18-7e5a20a0a2: Implement pure Tic-Tac-Toe game rules and unit tests (P18)
- C-P18-82d03da86a: Complete two-player CLI, replay flow, documentation and end-to-end tests (P18)
- C-P18-81c26e0f0e: Define intermediate AST & Lifelines JSON Schema (schema.json v1.0) and contract tests (P18)
- C-P18-36d4364930: Implement Revised Process Algebra recursive-descent parser, 8-field GIT loader, lifeline ordering and unit tests (P18)
- C-anthony-686b74da6f: Render schema v1.0 AST as UML sequence diagrams and include updated login and pipeline examples (anthony)
- C-P18-7e9cfa8460: Complete Module 3 end-to-end pipeline (main.py), 5 test_cases, renderer/pipeline tests, README.md, and minor renderer fixes (P18)

## Validation
Automated checks passed. Evidence: E-20261204T015231Z-P18-0486b834ec.
- ["C:\\Users\\潘建宏\\OneDrive\\桌面\\115-1\\AIAP\\yunx\\groupctl-ai-collaboration\\.venv\\Scripts\\python.exe", "-m", "unittest", "discover", "-s", "tests", "-v"]
- Review E-20261120T081750Z-P18-d800d51dc1: accept — Agent self-review: inspected core and tests against assignment. All eight win lines, turn preservation on invalid moves, draw precedence and terminal locking are correct; no existing runtime API to conflict with. CLI is explicitly out of scope.
- Review E-20261120T083832Z-P18-b2748c0d37: accept — Agent self-review: inspected CLI, entrypoint, tests, README and config against assignment. Invalid moves preserve turn; terminal board is printed before result; replay constructs fresh Game; EOF and Ctrl+C exit cleanly. No change to core API. AI is optional and documented.
- Review E-20261204T013326Z-P18-4d3baf6ca5: accept_with_changes — Inspected renderer.py, theme.puml, and examples against schema.json v1.0 and parser.py (e850b07). Clean stdlib-only implementation with full coverage of all 8 AST node types, all 10 combined fragments, strict/seq framing, PlantUML/Creole escaping, and sandboxed JAR export. Verified 9 cross-module parser->renderer cases without errors. Requesting dedicated renderer unit tests and minor activation/edge-case cleanup.

## Known Limitations
Optional SVG/PNG export from CLI requires a local Java runtime and PlantUML JAR; automated unittest coverage verifies schema v1.0 conformance, PlantUML syntax structure, and activation balance without requiring Java, while pre-rendered SVG/PNG examples are committed under examples/ for human visual inspection.
Module 2 (C-anthony-686b74da6f) was peer-reviewed by P18 (concerns resolved in C-P18-7e9cfa8460); Module 1 and Module 3 changes by P18 were self-verified and integrated on main without a separate P17 review because P17 had no branch or review events for this assignment.

## Unincorporated Changes

## Contributors
- P17
- P18
- anthony
