"""End-to-end pipeline connecting parser.py (Module 1) and renderer.py (Module 2).

Compiles SBC Revised Process Algebra expressions and 8-Field Guarded Interaction
Tables (GIT) into schema v1.0 intermediate AST JSON and styled PlantUML sequence
diagrams (with optional local PlantUML JAR SVG/PNG export).
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from typing import Any, Mapping, Sequence

import integrated_adapter
import parser as pa_parser
import renderer as puml_renderer
import svg_renderer


_INTEGRATED_RENDERER_JS = Path(__file__).with_name("integrated_renderer.mjs")


def render_integrated_abc_svg(
    document: dict[str, Any],
    *,
    message_metadata: Mapping[str, Mapping[str, Any]] | None = None,
    gates: list[Mapping[str, Any]] | None = None,
) -> tuple[dict[str, Any], str]:
    """Run B->A/C adapter and invoke integrated_renderer.mjs (Group A style + Group C helpers)."""
    render_model = integrated_adapter.adapt_document(
        document,
        message_metadata=message_metadata,
        gates=gates,
    )
    with tempfile.TemporaryDirectory() as tmp:
        model_path = Path(tmp) / "render_model.json"
        out_svg = Path(tmp) / "diagram.svg"
        model_path.write_text(json.dumps(render_model, ensure_ascii=False), encoding="utf-8")
        proc = subprocess.run(
            ["node", str(_INTEGRATED_RENDERER_JS), str(model_path), "-o", str(out_svg)],
            capture_output=True,
            text=True,
            check=False,
        )
        if proc.returncode != 0:
            raise ValueError(f"integrated_renderer.mjs failed: {proc.stderr.strip() or proc.returncode}")
        return render_model, out_svg.read_text(encoding="utf-8")


def run_pipeline(
    expression: str,
    git_table: Any = None,
    *,
    title: str | None = None,
    lifeline_roles: Mapping[str, str] | None = None,
    external_layout: Mapping[str, Any] | None = None,
    strict_git: bool = False,
) -> tuple[dict[str, Any], str]:
    """Run Module 1 (parser) -> Module 2 (renderer) and return ``(ast_doc, puml)``."""
    document = pa_parser.parse_process_algebra(
        expression,
        git_table,
        title=title,
        lifeline_roles=lifeline_roles,
        external_layout=external_layout,
        strict_git=strict_git,
    )
    plantuml = puml_renderer.render_plantuml(document)
    return document, plantuml


def run_svg_pipeline(
    expression: str,
    git_table: Any = None,
    *,
    title: str | None = None,
    lifeline_roles: Mapping[str, str] | None = None,
    strict_git: bool = False,
) -> tuple[dict[str, Any], str]:
    """Run Module 1 (parser) -> zero-dependency SVG renderer and return ``(ast_doc, svg)``."""
    document = pa_parser.parse_process_algebra(
        expression,
        git_table,
        title=title,
        lifeline_roles=lifeline_roles,
        strict_git=strict_git,
    )
    svg_source = svg_renderer.render_svg(document)
    return document, svg_source


def load_case_spec(case_path: Path) -> dict[str, Any]:
    """Load a JSON test case specification file."""
    data = json.loads(case_path.read_text(encoding="utf-8-sig"))
    if not isinstance(data, dict) or "expression" not in data:
        raise ValueError(f"Case file {case_path} must be a JSON object with an 'expression' field")
    return data


def _write_outputs(
    document: dict[str, Any],
    plantuml: str | None,
    puml_path: Path | None,
    *,
    ast_path: Path | None = None,
    svg_source: str | None = None,
    svg_path: Path | None = None,
    plantuml_jar: Path | None = None,
) -> list[Path]:
    written: list[Path] = []
    if puml_path is not None and plantuml is not None:
        puml_path.parent.mkdir(parents=True, exist_ok=True)
        puml_path.write_text(plantuml, encoding="utf-8")
        written.append(puml_path)

    if svg_path is not None and svg_source is not None:
        svg_path.parent.mkdir(parents=True, exist_ok=True)
        svg_path.write_text(svg_source, encoding="utf-8")
        written.append(svg_path)

    if ast_path is not None:
        ast_path.parent.mkdir(parents=True, exist_ok=True)
        ast_path.write_text(
            json.dumps(document, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        written.append(ast_path)

    if plantuml_jar is not None and plantuml is not None and puml_path is not None:
        for fmt in ("svg", "png"):
            img_bytes = puml_renderer._export(plantuml, plantuml_jar, fmt)
            img_path = puml_path.with_suffix(f".{fmt}")
            img_path.write_bytes(img_bytes)
            written.append(img_path)

    return written


def run_case_file(
    case_path: Path,
    output_dir: Path | None = None,
    *,
    save_ast: bool = False,
    plantuml_jar: Path | None = None,
    strict_git: bool = False,
    output_format: str = "plantuml",
) -> dict[str, Any]:
    """Compile a single JSON case file and optionally write outputs into ``output_dir``."""
    spec = load_case_spec(case_path)
    document, plantuml = run_pipeline(
        spec["expression"],
        spec.get("git"),
        title=spec.get("title"),
        lifeline_roles=spec.get("lifeline_roles"),
        external_layout=spec.get("external_layout"),
        strict_git=strict_git,
    )
    render_model: dict[str, Any] | None = None
    if output_format == "integrated":
        render_model, svg_source = render_integrated_abc_svg(
            document,
            message_metadata=spec.get("message_metadata"),
            gates=spec.get("gates"),
        )
    elif output_format in {"svg", "both"}:
        svg_source = svg_renderer.render_svg(document)
    else:
        svg_source = None
    written: list[Path] = []
    if output_dir is not None:
        puml_path = (
            (output_dir / f"{case_path.stem}.puml")
            if output_format in {"plantuml", "both"}
            else None
        )
        svg_path = (
            (output_dir / f"{case_path.stem}.svg")
            if output_format in {"svg", "both", "integrated"}
            else None
        )
        ast_path = (output_dir / f"{case_path.stem}.ast.json") if save_ast else None
        written = _write_outputs(
            document,
            plantuml,
            puml_path,
            ast_path=ast_path,
            svg_source=svg_source,
            svg_path=svg_path,
            plantuml_jar=plantuml_jar,
        )
        if save_ast and render_model is not None:
            rm_path = output_dir / f"{case_path.stem}.render_model.json"
            rm_path.write_text(
                json.dumps(render_model, ensure_ascii=False, indent=2) + "\n",
                encoding="utf-8",
            )
            written.append(rm_path)
    return {
        "case": case_path.name,
        "title": document["metadata"].get("title", case_path.stem),
        "lifelines": len(document["lifelines"]),
        "interactions": len(document["interactions"]),
        "warnings": len(document["metadata"]["warnings"]),
        "document": document,
        "plantuml": plantuml,
        "svg": svg_source,
        "written": written,
    }


def _build_cli() -> argparse.ArgumentParser:
    cli = argparse.ArgumentParser(
        description="Pretty Sequence Diagrams Generator: Revised Process Algebra + GIT -> AST JSON -> PlantUML."
    )
    mode = cli.add_mutually_exclusive_group(required=True)
    mode.add_argument("--case", type=Path, help="Single JSON test case file to compile")
    mode.add_argument(
        "--all-cases",
        nargs="?",
        const=Path("test_cases"),
        type=Path,
        help="Batch-compile all *.json cases in a directory (default: test_cases/)",
    )
    mode.add_argument("--expr", help="Process Algebra expression string")
    mode.add_argument("--expr-file", type=Path, help="Path to a file containing a Process Algebra expression")

    cli.add_argument(
        "--git",
        type=Path,
        default=None,
        help="Path to 8-field GIT table file (JSON, Markdown table, or CSV) for --expr/--expr-file",
    )
    cli.add_argument("--title", default=None, help="Optional diagram title for --expr/--expr-file")
    cli.add_argument(
        "--format",
        choices=("plantuml", "svg", "both", "integrated"),
        default="plantuml",
        help="Output diagram format: plantuml (default), svg, both, or integrated (Group B->A+C)",
    )
    cli.add_argument(
        "-o",
        "--output",
        type=Path,
        default=None,
        help="Output .puml/.svg file (for --expr/--expr-file) or output directory (for --case/--all-cases)",
    )
    cli.add_argument(
        "--svg-out",
        type=Path,
        default=None,
        help="Optional path to also save zero-dependency SVG output (for --expr/--expr-file)",
    )
    cli.add_argument(
        "--ast-out",
        type=Path,
        default=None,
        help="Optional path to save intermediate schema v1.0 AST JSON (for --expr/--expr-file)",
    )
    cli.add_argument(
        "--save-ast",
        action="store_true",
        help="Also write <case>.ast.json alongside diagram outputs for --case/--all-cases",
    )
    cli.add_argument(
        "--plantuml-jar",
        type=Path,
        default=None,
        help="Optional local PlantUML JAR to also export SVG and PNG images",
    )
    cli.add_argument(
        "--strict-git",
        action="store_true",
        help="Fail if any interaction ID in the expression is missing from the GIT table",
    )
    return cli


def main(argv: Sequence[str] | None = None) -> int:
    cli = _build_cli()
    args = cli.parse_args(argv)

    try:
        if args.case is not None:
            result = run_case_file(
                args.case,
                args.output,
                save_ast=args.save_ast,
                plantuml_jar=args.plantuml_jar,
                strict_git=args.strict_git,
                output_format=args.format,
            )
            if args.output is None:
                if args.format in {"svg", "integrated"}:
                    print(result["svg"], end="")
                else:
                    print(result["plantuml"], end="")
            else:
                print(
                    f"Compiled {result['case']} -> "
                    f"{', '.join(str(p) for p in result['written'])}"
                )
            return 0

        if args.all_cases is not None:
            case_dir = args.all_cases
            case_files = sorted(case_dir.glob("*.json"))
            if not case_files:
                raise ValueError(f"No *.json case files found in {case_dir}")
            for case_path in case_files:
                result = run_case_file(
                    case_path,
                    args.output,
                    save_ast=args.save_ast,
                    plantuml_jar=args.plantuml_jar,
                    strict_git=args.strict_git,
                    output_format=args.format,
                )
                status = (
                    f"-> {', '.join(p.name for p in result['written'])}"
                    if result["written"]
                    else "(validated in memory)"
                )
                print(
                    f"[OK] {result['case']} | lifelines={result['lifelines']} "
                    f"interactions={result['interactions']} warnings={result['warnings']} {status}"
                )
            return 0

        expression = (
            args.expr
            if args.expr is not None
            else args.expr_file.read_text(encoding="utf-8-sig").strip()
        )
        document, plantuml = run_pipeline(
            expression,
            args.git,
            title=args.title,
            strict_git=args.strict_git,
        )
        need_svg = args.format in {"svg", "both"} or args.svg_out is not None
        svg_source = svg_renderer.render_svg(document) if need_svg else None

        if args.output is not None:
            if args.format == "svg":
                if args.output.suffix.lower() != ".svg":
                    cli.error("--output must end with .svg when using --format svg")
                _write_outputs(
                    document,
                    None,
                    None,
                    ast_path=args.ast_out,
                    svg_source=svg_source,
                    svg_path=args.output,
                )
            else:
                if args.output.suffix.lower() != ".puml":
                    cli.error("--output must end with .puml when using --expr/--expr-file")
                svg_path = args.svg_out or (
                    args.output.with_suffix(".svg") if args.format == "both" else None
                )
                _write_outputs(
                    document,
                    plantuml,
                    args.output,
                    ast_path=args.ast_out,
                    svg_source=svg_source,
                    svg_path=svg_path,
                    plantuml_jar=args.plantuml_jar,
                )
        else:
            if args.ast_out is not None:
                args.ast_out.parent.mkdir(parents=True, exist_ok=True)
                args.ast_out.write_text(
                    json.dumps(document, ensure_ascii=False, indent=2) + "\n",
                    encoding="utf-8",
                )
            if args.svg_out is not None and svg_source is not None:
                args.svg_out.parent.mkdir(parents=True, exist_ok=True)
                args.svg_out.write_text(svg_source, encoding="utf-8")
            if args.format == "svg" and svg_source is not None:
                print(svg_source, end="")
            else:
                print(plantuml, end="")
        return 0
    except (OSError, ValueError, KeyError, TypeError) as error:
        print(f"main: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
