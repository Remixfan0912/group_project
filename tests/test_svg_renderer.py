from __future__ import annotations

import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET

import main as pipeline_main
import parser as pa_parser
import svg_renderer


PROJECT_ROOT = Path(__file__).resolve().parent.parent
TEST_CASES_DIR = PROJECT_ROOT / "test_cases"
SVG_NS = "{http://www.w3.org/2000/svg}"


def _parse_svg(svg_text: str) -> ET.Element:
    root = ET.fromstring(svg_text)
    if root.tag != f"{SVG_NS}svg":
        raise AssertionError(f"Expected root <svg>, got {root.tag}")
    return root


class SvgRendererTests(unittest.TestCase):
    def test_all_test_cases_render_valid_svg_and_layers(self) -> None:
        case_files = sorted(TEST_CASES_DIR.glob("*.json"))
        self.assertGreaterEqual(len(case_files), 5)
        for case_path in case_files:
            with self.subTest(case=case_path.name):
                spec = pipeline_main.load_case_spec(case_path)
                doc, svg_source = pipeline_main.run_svg_pipeline(
                    spec["expression"],
                    spec.get("git"),
                    title=spec.get("title"),
                    lifeline_roles=spec.get("lifeline_roles"),
                )
                root = _parse_svg(svg_source)
                width = float(root.attrib["width"])
                height = float(root.attrib["height"])
                self.assertGreater(width, 300.0)
                self.assertGreater(height, 120.0)

                layer_ids = {
                    el.attrib["id"]
                    for el in root.findall(f"{SVG_NS}g")
                    if "id" in el.attrib
                }
                self.assertEqual(
                    layer_ids,
                    {
                        "layer-background",
                        "layer-lifelines",
                        "layer-frames",
                        "layer-activations",
                        "layer-messages",
                        "layer-notes",
                        "layer-headers",
                    },
                )
                # Every lifeline in the document has a vertical dashed lifeline
                lifelines_layer = root.find(f"{SVG_NS}g[@id='layer-lifelines']")
                assert lifelines_layer is not None
                expected_lines = max(1, len(doc["lifelines"]))
                self.assertEqual(len(lifelines_layer.findall(f"{SVG_NS}line")), expected_lines)

    def test_renders_all_ast_nodes_fragments_and_strict_vs_seq_styling(self) -> None:
        git = {
            "i1": ["", "A", "call", "B", "start", ["x"], [], "init()"],
            "i2": ["", "B", "combined", "C", "compute", ["x"], ["y"], ""],
            "i3": ["ok", "B", "return", "A", "done", [], ["y"], ""],
        }
        expr = (
            "pseudo(initial) >> "
            "(strict: i1 >> (loop(1, 3)[retry]: (opt[ok]: i2))) >> "
            "(seq: (i2 par (critical: (neg: (assert[y > 0]: (break[err]: "
            "(ignore[i1]: (consider[i2]: i3)))))))) >> "
            "([defer(x)]: (ref SubFlow alt raise[Done])) >> 0 >> ◉ >> C >> ©"
        )
        doc = pa_parser.parse_process_algebra(
            expr,
            git,
            title="Full Grammar SVG",
            lifeline_roles={"A": "actor", "B": "control", "C": "database"},
        )
        svg_source = svg_renderer.render_svg(doc)
        root = _parse_svg(svg_source)

        all_text = " ".join(el.text or "" for el in root.iter(f"{SVG_NS}text"))
        for expected_token in (
            "Full Grammar SVG",
            "strict",
            "seq",
            "loop",
            "opt",
            "par",
            "critical",
            "neg",
            "assert",
            "break",
            "ignore",
            "consider",
            "ref",
            "SubFlow",
            "raise[Done]",
            "Action: init()",
            "«control»",
        ):
            self.assertIn(expected_token, all_text)

        # strict and seq frames are visually distinct (seq uses dashed frame border)
        frames_layer = root.find(f"{SVG_NS}g[@id='layer-frames']")
        assert frames_layer is not None
        frame_rects = frames_layer.findall(f"{SVG_NS}rect")
        self.assertTrue(any("stroke-dasharray" in r.attrib for r in frame_rects))
        self.assertTrue(any("stroke-dasharray" not in r.attrib for r in frame_rects))

    def test_dynamic_anti_overlap_spacing_expands_for_long_and_cjk_labels(self) -> None:
        short_git = {"i1": ["", "A", "call", "B", "go", [], [], ""]}
        long_git = {
            "i1": [
                "驗證通過 && quota < 100%",
                "A",
                "call",
                "B",
                "create_international_settlement_order",
                ["merchant_id", "currency_code", "amount_cents"],
                [],
                "",
            ]
        }
        short_svg = _parse_svg(svg_renderer.render_svg(pa_parser.parse_process_algebra("i1", short_git)))
        long_svg = _parse_svg(svg_renderer.render_svg(pa_parser.parse_process_algebra("i1", long_git)))
        self.assertGreater(float(long_svg.attrib["width"]), float(short_svg.attrib["width"]))

    def test_empty_lifelines_self_call_and_unresolved_interaction(self) -> None:
        empty_doc = pa_parser.parse_process_algebra("missing_step", {}, title="Empty Lifelines")
        empty_svg = svg_renderer.render_svg(empty_doc)
        root = _parse_svg(empty_svg)
        all_text = " ".join(el.text or "" for el in root.iter(f"{SVG_NS}text"))
        self.assertIn("Process", all_text)
        self.assertIn("Unresolved interaction: missing_step", all_text)

        self_git = {
            "i1": ["", "Worker", "call", "Worker", "tick", [], [], ""],
            "i2": ["", "Worker", "combined", "Worker", "", [], ["ok"], ""],
        }
        self_doc = pa_parser.parse_process_algebra("i1 >> i2", self_git)
        self_root = _parse_svg(svg_renderer.render_svg(self_doc))
        activations_layer = self_root.find(f"{SVG_NS}g[@id='layer-activations']")
        assert activations_layer is not None
        # Both unclosed call i1 and combined i2 should produce activation bars
        self.assertGreaterEqual(len(activations_layer.findall(f"{SVG_NS}rect")), 2)

    def test_validation_errors(self) -> None:
        with self.assertRaises(ValueError):
            svg_renderer.render_svg({"schema_version": "2.0"})

        valid_doc = pa_parser.parse_process_algebra(
            "i1", {"i1": ["", "A", "call", "B", "ping", [], [], ""]}
        )
        bad_role = json.loads(json.dumps(valid_doc))
        bad_role["lifelines"][0]["role"] = "unknown_role"
        with self.assertRaises(ValueError):
            svg_renderer.render_svg(bad_role)

        dup_id = json.loads(json.dumps(valid_doc))
        dup_id["lifelines"][1]["id"] = dup_id["lifelines"][0]["id"]
        with self.assertRaises(ValueError):
            svg_renderer.render_svg(dup_id)

    def test_cli_entrypoints_svg_renderer_and_main_format_options(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            # 1) main.py --all-cases --format both
            out_dir = tmp_dir / "both_out"
            rc = pipeline_main.main(
                ["--all-cases", str(TEST_CASES_DIR), "--format", "both", "-o", str(out_dir), "--save-ast"]
            )
            self.assertEqual(rc, 0)
            for case_path in TEST_CASES_DIR.glob("*.json"):
                self.assertTrue((out_dir / f"{case_path.stem}.puml").is_file())
                svg_file = out_dir / f"{case_path.stem}.svg"
                self.assertTrue(svg_file.is_file())
                _parse_svg(svg_file.read_text(encoding="utf-8"))
                self.assertTrue((out_dir / f"{case_path.stem}.ast.json").is_file())

            # 2) standalone svg_renderer.py CLI on an AST JSON file
            ast_file = out_dir / "01_login_retry.ast.json"
            cli_svg = tmp_dir / "standalone.svg"
            proc = subprocess.run(
                [sys.executable, str(PROJECT_ROOT / "svg_renderer.py"), str(ast_file), "-o", str(cli_svg)],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(proc.returncode, 0, proc.stderr)
            _parse_svg(cli_svg.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
