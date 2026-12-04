from __future__ import annotations

import json
from pathlib import Path
import unittest
import xml.etree.ElementTree as ET

import integrated_adapter
import integrated_web
import main as pipeline_main
import parser as pa_parser


PROJECT_ROOT = Path(__file__).resolve().parent.parent
TEST_CASES_DIR = PROJECT_ROOT / "test_cases"
SVG_NS = "{http://www.w3.org/2000/svg}"


class IntegratedAbcAcceptanceTests(unittest.TestCase):
    def test_all_five_group_b_cases_produce_valid_integrated_svg_and_containment(self) -> None:
        case_files = sorted(TEST_CASES_DIR.glob("*.json"))
        self.assertEqual(len(case_files), 5)
        for case_path in case_files:
            with self.subTest(case=case_path.name):
                res = pipeline_main.run_case_file(case_path, output_format="integrated")
                svg_root = ET.fromstring(res["svg"])
                self.assertEqual(svg_root.tag, f"{SVG_NS}svg")

                # Re-verify render model invariants including strict x/y nested-frame containment
                render_model = integrated_adapter.adapt_document(res["document"])
                integrated_adapter.validate_render_model(render_model)
                frames_by_id = {f["id"]: f for f in render_model["frames"]}
                for f in render_model["frames"]:
                    if f["parent_id"] is not None:
                        parent = frames_by_id[f["parent_id"]]
                        self.assertLess(parent["x"], f["x"])
                        self.assertLess(f["x"] + f["width"], parent["x"] + parent["width"])
                        self.assertLess(parent["y"], f["y"])
                        self.assertLess(f["y"] + f["height"], parent["y"] + parent["height"])

    def test_repeated_interaction_ids_produce_distinct_occurrence_ids_in_order(self) -> None:
        spec = pipeline_main.load_case_spec(TEST_CASES_DIR / "02_nested_checkout_fragments.json")
        doc = pa_parser.parse_process_algebra(spec["expression"], spec["git"], title=spec["title"])
        model = integrated_adapter.adapt_document(doc)

        i5_msgs = [m for m in model["messages"] if m["interaction_id"] == "i5"]
        self.assertEqual(len(i5_msgs), 2)
        self.assertNotEqual(i5_msgs[0]["occurrence_id"], i5_msgs[1]["occurrence_id"])
        self.assertLess(i5_msgs[0]["order"], i5_msgs[1]["order"])
        self.assertLess(i5_msgs[0]["y"], i5_msgs[1]["y"])

    def test_long_label_word_boundary_wrapping_and_unbreakable_fallback(self) -> None:
        wrapped = integrated_adapter.wrap_natural_tokens(
            "create_international_settlement_order(merchant_id, currency_code, amount_cents)",
            max_chars=36,
        )
        self.assertGreater(len(wrapped), 1)
        self.assertTrue(all(len(line) <= 36 for line in wrapped))

        unbreakable = "X" * 95
        fallback = integrated_adapter.wrap_natural_tokens(unbreakable, max_chars=40)
        self.assertEqual("".join(fallback), unbreakable)
        self.assertTrue(all(len(line) <= 40 for line in fallback))

    def test_lifecycle_found_lost_and_unsupported_extra_type_diagnostics(self) -> None:
        git = {
            "i_found": ["", "Ext", "call", "A", "incoming", [], [], ""],
            "i_create": ["", "A", "call", "B", "spawn", [], [], ""],
            "i_delete": ["", "A", "call", "B", "destroy", [], [], ""],
            "i_lost": ["", "A", "call", "Ext", "fireAndForget", [], [], ""],
        }
        doc = pa_parser.parse_process_algebra("i_found >> i_create >> i_delete >> i_lost", git, title="Lifecycle")
        meta = {
            "i_found": {"type": "FOUND", "side": "left"},
            "i_create": {"type": "CREATE"},
            "i_delete": {"type": "DELETE"},
            "i_lost": {"type": "LOST", "side": "right"},
        }
        model, svg = pipeline_main.render_integrated_abc_svg(doc, message_metadata=meta)
        types = [m["type"] for m in model["messages"]]
        self.assertEqual(types, ["found", "create", "delete", "lost"])
        self.assertEqual(ET.fromstring(svg).tag, f"{SVG_NS}svg")

        with self.assertRaises(ValueError):
            integrated_adapter.adapt_document(doc, message_metadata={"i_create": {"type": "teleport"}})

    def test_four_side_gates_and_invalid_gate_rejection(self) -> None:
        git = {"i1": ["", "Client", "call", "Server", "ping", [], [], ""]}
        doc = pa_parser.parse_process_algebra("i1", git, title="Gate Test")
        gates = [
            {"id": "g_left", "frame_id": "sd", "side": "left", "offset": 0.25},
            {"id": "g_right", "frame_id": "sd", "side": "right", "offset": 0.5},
            {"id": "g_top", "frame_id": "sd", "side": "top", "offset": 0.5},
            {"id": "g_bottom", "frame_id": "sd", "side": "bottom", "offset": 0.75},
        ]
        _, svg = pipeline_main.render_integrated_abc_svg(doc, gates=gates)
        svg_root = ET.fromstring(svg)
        gate_layer = svg_root.find(f"{SVG_NS}g[@id='layer-gates']")
        assert gate_layer is not None
        self.assertEqual(len(gate_layer.findall(f"{SVG_NS}circle")), 4)

        with self.assertRaises(ValueError):
            integrated_adapter.adapt_document(doc, gates=[{"id": "bad", "frame_id": "sd", "side": "diagonal", "offset": 0.5}])
        with self.assertRaises(ValueError):
            integrated_adapter.adapt_document(doc, gates=[{"id": "bad", "frame_id": "sd", "side": "left", "offset": 1.5}])

    def test_validation_rejects_missing_geometry_cyclic_ids_and_overflow(self) -> None:
        git = {"i1": ["", "A", "call", "B", "op", [], [], ""]}
        doc = pa_parser.parse_process_algebra("(loop(1, 2): (opt[ok]: i1))", git)
        model = integrated_adapter.adapt_document(doc)

        # Overflow
        overflow = json.loads(json.dumps(model))
        overflow["frames"][1]["width"] = overflow["frames"][0]["width"] + 50
        with self.assertRaises(ValueError):
            integrated_adapter.validate_render_model(overflow)

        # Cyclic parent reference
        cyclic = json.loads(json.dumps(model))
        cyclic["frames"][0]["parent_id"] = cyclic["frames"][1]["id"]
        with self.assertRaises(ValueError):
            integrated_adapter.validate_render_model(cyclic)

        # Missing geometry
        missing = json.loads(json.dumps(model))
        del missing["canvas"]["width"]
        with self.assertRaises(ValueError):
            integrated_adapter.validate_render_model(missing)

    def test_cross_diagram_warnings_and_strict_git_mode_in_web_api(self) -> None:
        status, cases_data = integrated_web.handle_api("GET", "/api/cases")
        self.assertEqual(status, 200)
        self.assertEqual(len(cases_data["cases"]), 5)

        # Unresolved interaction warns in normal mode, fails in strict_git mode
        status, ok_data = integrated_web.handle_api(
            "POST", "/api/compile", {"expression": "missing_step", "git": {}, "strict_git": False}
        )
        self.assertEqual(status, 200)
        self.assertGreaterEqual(len(ok_data["render_model"]["warnings"]), 1)

        status, err_data = integrated_web.handle_api(
            "POST", "/api/compile", {"expression": "missing_step", "git": {}, "strict_git": True}
        )
        self.assertEqual(status, 400)
        self.assertIn("error", err_data)


if __name__ == "__main__":
    unittest.main()
