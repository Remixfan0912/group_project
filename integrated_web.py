"""Integrated A+B+C Interactive Web Preview & SVG Download Server (C-06).

Serves a browser UI that:
1. Sends Process Algebra + 8-Field GIT (or any Group B test_cases/*.json) to
   Group B's authoritative ``parser.py`` + ``integrated_adapter.py`` via
   ``POST /api/compile``.
2. Renders the resulting ``render_model_version: "1.0"`` directly in the
   browser using ``integrated_renderer.mjs`` (Group A primary SVG visual style
   + Group C ``src/frames.js`` ``getGatePosition`` & ``src/validation.js``).
3. Downloads the exact displayed SVG string (1:1 identical to batch output).

Run: ``python integrated_web.py`` (opens http://127.0.0.1:8780 by default).
"""

from __future__ import annotations

import argparse
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sys
import webbrowser

import integrated_adapter
import main as pipeline_main
import parser as pa_parser


PROJECT_ROOT = Path(__file__).resolve().parent
TEST_CASES_DIR = PROJECT_ROOT / "test_cases"

_STATIC_FILES = {
    "/integrated_renderer.mjs": (PROJECT_ROOT / "integrated_renderer.mjs", "text/javascript; charset=utf-8"),
    "/src/frames.js": (PROJECT_ROOT / "src" / "frames.js", "text/javascript; charset=utf-8"),
    "/src/validation.js": (PROJECT_ROOT / "src" / "validation.js", "text/javascript; charset=utf-8"),
}

_INDEX_HTML = """<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Pretty Sequence Diagrams — Integrated A+B+C Final Project</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Arial, Helvetica, "Noto Sans TC", sans-serif; background: #F7F9FB; color: #111; }
  header { background: #172C44; color: #fff; padding: 14px 22px; display: flex; justify-content: space-between; align-items: center; }
  header h1 { margin: 0; font-size: 18px; }
  header span { font-size: 12px; opacity: 0.85; }
  .wrap { display: grid; grid-template-columns: 360px 1fr; min-height: calc(100vh - 52px); }
  aside { background: #fff; border-right: 1px solid #d9e2ec; padding: 16px; display: flex; flex-direction: column; gap: 10px; }
  main { padding: 16px 20px; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  label { font-size: 12px; font-weight: bold; color: #334e68; display: block; margin-bottom: 4px; }
  select, input, textarea { width: 100%; padding: 8px; border: 1px solid #bcccdc; border-radius: 5px; font-family: Consolas, monospace; font-size: 12.5px; }
  textarea { resize: vertical; }
  .row { display: flex; gap: 8px; align-items: center; }
  button { cursor: pointer; border: 1px solid #172C44; background: #172C44; color: #fff; padding: 8px 14px; border-radius: 5px; font-size: 13px; font-weight: bold; }
  button.sec { background: #fff; color: #172C44; }
  .viewer { background: #fff; border: 1px solid #d9e2ec; border-radius: 8px; padding: 16px; overflow: auto; flex: 1; }
  #svg-host svg { max-width: 100%; height: auto; display: block; margin: 0 auto; }
  .err { display: none; background: #fceaea; color: #9b1c1c; border: 1px solid #e5b4b4; padding: 10px; border-radius: 6px; font-size: 13px; }
  .status { font-size: 12px; color: #486581; }
</style>
</head>
<body>
<header>
  <h1>Pretty Sequence Diagrams — Integrated A + B + C</h1>
  <span>Group B Parser + Adapter &rarr; Group A Primary SVG Style + Group C Gate/Validation Helpers</span>
</header>
<div class="wrap">
  <aside>
    <div>
      <label for="case-select">Load Group B Regression Case</label>
      <select id="case-select"></select>
    </div>
    <div>
      <label for="title-input">Title</label>
      <input id="title-input" value="Login and Retry Flow" />
    </div>
    <div>
      <label for="expr-input">Revised Process Algebra Expression</label>
      <textarea id="expr-input" rows="4"></textarea>
    </div>
    <div>
      <label for="git-input">8-Field GIT (JSON)</label>
      <textarea id="git-input" rows="10"></textarea>
    </div>
    <div class="row">
      <input id="strict-git" type="checkbox" style="width:auto" />
      <label for="strict-git" style="margin:0">Strict GIT mode (reject unresolved interactions)</label>
    </div>
    <div class="row">
      <button id="render-btn" style="flex:1">Compile &amp; Render SVG</button>
      <button id="download-btn" class="sec">Download .svg</button>
    </div>
    <div id="status-box" class="status">Ready.</div>
  </aside>
  <main>
    <div id="err-box" class="err"></div>
    <div class="viewer"><div id="svg-host">Select a case or click Compile &amp; Render SVG.</div></div>
  </main>
</div>
<script type="module">
import { renderIntegratedSvg } from "/integrated_renderer.mjs";

let lastSvg = "";
let lastStem = "sequence_diagram";

const errBox = document.getElementById("err-box");
const statusBox = document.getElementById("status-box");
const svgHost = document.getElementById("svg-host");
const caseSelect = document.getElementById("case-select");
const titleInput = document.getElementById("title-input");
const exprInput = document.getElementById("expr-input");
const gitInput = document.getElementById("git-input");
const strictGit = document.getElementById("strict-git");

function showError(msg) {
  errBox.style.display = msg ? "block" : "none";
  errBox.textContent = msg || "";
}

async function compileAndRender() {
  showError("");
  try {
    const gitObj = gitInput.value.trim() ? JSON.parse(gitInput.value) : {};
    const res = await fetch("/api/compile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: titleInput.value.trim(),
        expression: exprInput.value.trim(),
        git: gitObj,
        strict_git: strictGit.checked
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Compilation failed");
    lastSvg = renderIntegratedSvg(data.render_model);
    svgHost.innerHTML = lastSvg;
    statusBox.textContent = `OK | lifelines=${data.render_model.lifelines.length} | occurrences=${data.render_model.messages.length} | frames=${data.render_model.frames.length} | warnings=${data.render_model.warnings.length}`;
  } catch (err) {
    showError(err.message);
  }
}

async function loadCase(name) {
  showError("");
  const res = await fetch("/api/case/" + encodeURIComponent(name));
  const spec = await res.json();
  if (!res.ok) { showError(spec.error || "Failed to load case"); return; }
  lastStem = name.replace(/\.json$/i, "");
  titleInput.value = spec.title || lastStem;
  exprInput.value = spec.expression || "";
  gitInput.value = JSON.stringify(spec.git || {}, null, 2);
  await compileAndRender();
}

document.getElementById("render-btn").addEventListener("click", compileAndRender);
document.getElementById("download-btn").addEventListener("click", () => {
  if (!lastSvg) return;
  const blob = new Blob([lastSvg], { type: "image/svg+xml;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = lastStem + ".svg";
  a.click();
  URL.revokeObjectURL(a.href);
});
caseSelect.addEventListener("change", () => loadCase(caseSelect.value));

const listRes = await fetch("/api/cases");
const listData = await listRes.json();
for (const name of listData.cases || []) {
  const opt = document.createElement("option");
  opt.value = name;
  opt.textContent = name;
  caseSelect.appendChild(opt);
}
if (listData.cases?.length) {
  await loadCase(listData.cases[0]);
}
</script>
</body>
</html>
"""


def handle_api(method: str, path: str, body: dict[str, object] | None = None) -> tuple[int, dict[str, object]]:
    """Pure socket-free API handler for both HTTP server and automated unit tests."""
    payload = body or {}
    try:
        if method == "GET" and path == "/api/cases":
            cases = sorted(p.name for p in TEST_CASES_DIR.glob("*.json")) if TEST_CASES_DIR.is_dir() else []
            return int(HTTPStatus.OK), {"cases": cases}

        if method == "GET" and path.startswith("/api/case/"):
            name = Path(path.removeprefix("/api/case/")).name
            case_path = TEST_CASES_DIR / name
            if not case_path.is_file():
                return int(HTTPStatus.NOT_FOUND), {"error": f"Case not found: {name}"}
            return int(HTTPStatus.OK), pipeline_main.load_case_spec(case_path)

        if method == "POST" and path == "/api/compile":
            expression = str(payload.get("expression") or "").strip()
            if not expression:
                raise ValueError("Missing 'expression'")
            document = pa_parser.parse_process_algebra(
                expression,
                payload.get("git"),
                title=str(payload.get("title") or "") or None,
                lifeline_roles=payload.get("lifeline_roles"),  # type: ignore[arg-type]
                strict_git=bool(payload.get("strict_git", False)),
            )
            render_model = integrated_adapter.adapt_document(
                document,
                message_metadata=payload.get("message_metadata"),  # type: ignore[arg-type]
                gates=payload.get("gates"),  # type: ignore[arg-type]
            )
            return int(HTTPStatus.OK), {
                "document": document,
                "render_model": render_model,
            }

        return int(HTTPStatus.NOT_FOUND), {"error": f"Unknown endpoint: {path}"}
    except (OSError, ValueError, KeyError, TypeError) as err:
        return int(HTTPStatus.BAD_REQUEST), {"error": str(err)}


def create_server(host: str = "127.0.0.1", port: int = 8780) -> ThreadingHTTPServer:
    index_bytes = _INDEX_HTML.encode("utf-8")

    class _Handler(BaseHTTPRequestHandler):
        def log_message(self, format: str, *args: object) -> None:  # noqa: A002
            return

        def _send_json(self, status: int, data: dict[str, object]) -> None:
            raw = json.dumps(data, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def do_GET(self) -> None:
            if self.path in {"/", "/index.html"}:
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(index_bytes)))
                self.end_headers()
                self.wfile.write(index_bytes)
                return
            if self.path in _STATIC_FILES:
                file_path, mime = _STATIC_FILES[self.path]
                raw = file_path.read_bytes()
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", mime)
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)
                return
            status, data = handle_api("GET", self.path)
            self._send_json(status, data)

        def do_POST(self) -> None:
            length = int(self.headers.get("Content-Length", "0") or 0)
            raw = self.rfile.read(length)
            try:
                body = json.loads(raw.decode("utf-8")) if raw else {}
            except json.JSONDecodeError as err:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": f"Invalid JSON: {err}"})
                return
            status, data = handle_api("POST", self.path, body)
            self._send_json(status, data)

    return ThreadingHTTPServer((host, port), _Handler)


def main(argv: list[str] | None = None) -> int:
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--host", default="127.0.0.1")
    cli.add_argument("--port", type=int, default=8780)
    cli.add_argument("--no-browser", action="store_true")
    args = cli.parse_args(argv)
    server = create_server(args.host, args.port)
    url = f"http://{args.host}:{server.server_port}/"
    print(f"Integrated A+B+C Web UI running at {url} (Press Ctrl+C to stop)")
    if not args.no_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
