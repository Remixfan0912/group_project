# UML/SysML Sequence Diagram Renderer & Process Algebra Compiler (Group B)

一個零外部依賴的 **瀏覽器原生 UML 2.5.1 循序圖渲染器（HTML + JavaScript + SVG）** 搭配 **SBC 修訂版行程代數（Revised Process Algebra）解析器與 8 欄位 GIT 管線**。

---

## 核心特色（對齊 UML 2.5.1 與課程大系統規格）

- **純瀏覽器原生 SVG 渲染（`web/index.html`）**：零後端、零 Java 依賴，於瀏覽器直接輸入 Process Algebra 與 GIT JSON 即時繪製可縮放向量 SVG 並支援一鍵匯出 `.svg`。
- **出版級純白底黑線風格**：嚴格採用純白背景（`#FFFFFF`）與純黑線條／文字／箭頭（`#000000`），無彩色裝飾、漸層或陰影，文字具備白色外框防遮擋。
- **完整 8 種 UML 2.5.1 訊息箭頭**：支援 `synchronous`（實線實心箭頭）、`asynchronous`（實線空心箭頭）、`reply`（虛線空心箭頭）、`self`（自呼叫迴折）、`create`（虛線指向動態新建物件標頭）、`destroy`（生命線終點 `X`）、`found`（實心圓起點）與 `lost`（實心圓終點），並同時支援左→右與右→左。
- **版面配置與繪圖解耦（外部介面友善）**：支援透過 `external_layout` 接收外部系統決定的生命線順序（`lifeline_order`）、精確水平座標（`lifeline_x`）、外層 `sd <title>` 外框（`show_diagram_frame`）、明確激活區間（`activations`，含多層嵌套 `level`，未提供時絕不自行捏造）與註記（`notes`）。
- **完整 SD 行程代數語法**：支援 `>>`、`.`、`strict`、`seq`、`alt`（含 `s1 alt [c1, c2] s2` 與 `[c1] s1 alt [c2] s2`）、`par`、`opt[cond]`、`loop(max)` / `loop(min, max)[cond]`、`break[cond]`、`critical`、`neg`、`assert[cond]`、`ignore[i, ...]`、`consider[i, ...]`、`ref A`、`raise[name]`、`0`/`◉`/`C`/`©`。

---

## 出版級黑白 SVG 視覺成果

### 1. 全 8 種 UML 2.5.1 訊息箭頭總覽（`examples/bw-all-8-arrows.svg`）
![All 8 UML 2.5.1 Message Styles](examples/bw-all-8-arrows.svg)

### 2. 外部生命線排序與嵌套激活條（`examples/bw-external-layout.svg`）
![External Lifeline Order and Nested Activations](examples/bw-external-layout.svg)

### 3. 完整行程代數流程：`alt [ok, not ok]` + `loop(1, 3)[retry]` + `opt[valid]` + `ref`（`examples/bw-login-retry.svg`）
![Login and Retry Flow (Monochrome SVG)](examples/bw-login-retry.svg)

---

## 快速開始

### A. 啟動瀏覽器原生 SVG 渲染器（推薦）

在專案根目錄啟動任一靜態網頁伺服器（例如 Python 內建伺服器或 VS Code Live Server）：

```bash
python -m http.server 8000
```

接著在瀏覽器開啟：
- `http://localhost:8000/web/index.html`

功能包含：
- **6 組內建複雜展示案例**（全 8 種箭頭、外部順序與嵌套激活條、Login Retry、深度嵌套 Checkout、動態 Create/Destroy、長標籤雙向流程）。
- **Swap External Lifeline Order** 按鈕：即時切換外部 `lifeline_order`，驗證繪圖層完全聽從外部版面決策。
- **即貼即畫＋匯出 SVG**：可直接在左側編輯 Process Algebra、GIT JSON 與 `external_layout` JSON，縮放檢視並下載 `.svg`。

### B. 供其他小組串接的 JavaScript ES Module API

其他小組的解析器或排版引擎可直接匯入 `web/src/renderer.js`：

```javascript
import {
  renderSequenceDiagram,
  renderToSvgString,
  drawLifeline,
  drawActivation,
  drawMessage,
  drawSelfMessage,
  drawCombinedFragment,
  drawReference,
  drawDiagramFrame,
  drawNote,
  getGatePosition
} from "./web/src/renderer.js";

// 直接傳入 Process Algebra + GIT + 外部版面配置（或預先解析好的 schema.json v1.0 物件）
const { svg } = renderSequenceDiagram(document.getElementById("stage"), {
  title: "Auth Flow",
  expression: "i1 >> (i2 alt [ok, fail] i3)",
  git: {
    i1: { caller: "Client", nature: "call", callee: "Server", message_type: "synchronous", operation: "login", inputs: ["user"] },
    i2: { caller: "Server", nature: "return", callee: "Client", message_type: "reply", outputs: ["token"] },
    i3: { caller: "Server", nature: "return", callee: "Client", message_type: "reply", outputs: ["401"] }
  },
  external_layout: {
    lifeline_order: ["Client", "Server"],
    lifeline_x: { Client: 140, Server: 420 },
    show_diagram_frame: true,
    activations: [{ lifeline: "Server", start: "i1", end: "i2", level: 0 }]
  }
});
```

### C. Python CLI 與 PlantUML 備援管線

核心 Python 解析器與備援 PlantUML 管線同樣零外部套件依賴（Python 3.10+）：

```bash
# 編譯單一案例為 PlantUML
python main.py --case test_cases/01_login_retry.json

# 批次編譯 test_cases/ 並儲存 schema.json v1.0 中間 AST JSON
python main.py --all-cases test_cases -o build/ --save-ast

# 單獨執行 Stage 1 Parser（支援 JSON / CSV / Markdown GIT）
python parser.py --expr "i1 >> (i2 alt [ok, err] i3)" --git my_git.md -o ast.json
```

---

## 自動化測試驗證

```bash
# 1. Python 測試套件（29 項：Schema 契約、Parser BNF、PlantUML Renderer、端對端管線）
python -m unittest discover -s tests -v

# 2. 瀏覽器 SVG 渲染器與 JS 解析器測試（6 項：純黑白規範、8 種箭頭、外部座標、嵌套激活條、BNF、Gate）
node --test tests/test_web_renderer.mjs
```

---

## 專案結構

```text
.
├── web/
│   ├── index.html                  # 純瀏覽器 UML 2.5.1 循序圖檢視與展示網頁
│   └── src/
│       ├── paParser.js             # 瀏覽器端 Revised Process Algebra + GIT 解析器
│       ├── svgPrimitives.js        # 純黑白 UML 2.5.1 SVG 繪圖原語（與排版解耦）
│       ├── layout.js               # 外部版面配置與預設座標解析器
│       ├── renderer.js             # 對外統一 API（瀏覽器 DOM + Headless SVG 字串）
│       ├── demos.js                # 6 組完整展示案例
│       └── app.js                  # 靜態預覽器 UI 控制（縮放、案例切換、匯出 SVG）
├── schema.json                     # 標準中間 AST & 外部版面 JSON Schema (v1.0)
├── parser.py                       # Python 遞迴下降解析器與多格式 GIT 載入器
├── renderer.py                     # Python PlantUML 渲染器（選用備援後端）
├── theme.puml                      # PlantUML 樣式主題
├── main.py                         # Python 端對端 CLI 入口
├── test_cases/                     # 5 組多層嵌套與邊界測試案例
├── examples/                       # 預先產出的黑白 SVG 與 PlantUML 範例
└── tests/                          # Python unittest + Node.js 自動化測試
```
