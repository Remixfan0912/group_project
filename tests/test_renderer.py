import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

import parser as pa_parser
import renderer


SAMPLE_GIT = {
    "i1": ("", "Client", "call", "AuthService", "login", ["user", "pwd"], [], ""),
    "i2": ("", "AuthService", "combined", "UserDB", "verify", ["user"], ["ok"], ""),
    "i3": ("ok", "AuthService", "return", "Client", "issueToken", [], ["token"], "logSuccess()"),
}


class RendererUnitTests(unittest.TestCase):
    def test_renders_all_ast_nodes_and_combined_fragments(self) -> None:
        expr = (
            "(neg: i1) >> "
            "(critical: i2) >> "
            "(opt[valid]: i3) >> "
            "(break[abort]: raise[StopSignal]) >> "
            "(assert[ok == 1]: i2) >> "
            "(ignore[i1, i2]: i3) >> "
            "(consider[i2]: i2) >> "
            "(loop(1, 3)[retry]: i2) >> "
            "(loop(0, *)[more]: i2) >> "
            "([ok] ref SubFlow alt [err] 0) >> "
            "(i1 par i2) >> "
            "(strict: i1 >> i2) >> "
            "(seq: i1 seq i2) >> "
            "([defer(ev), inlane(Core)]: pseudo(choice, x > 0)) >> ◉"
        )
        doc = pa_parser.parse_process_algebra(expr, SAMPLE_GIT, title="Full Feature Render")
        puml = renderer.render_plantuml(doc)

        self.assertTrue(puml.startswith("@startuml\n"))
        self.assertTrue(puml.endswith("@enduml\n"))
        for expected in (
            "title Full Feature Render",
            "group neg",
            "critical",
            "opt valid",
            "break abort",
            "group assert [ok == 1]",
            "group ignore [(i1, i2)]",
            "group consider [(i2)]",
            "loop (1, 3) [retry]",
            "loop (0, *) [more]",
            "alt ok",
            "ref over L0, L2 : SubFlow",
            "else err",
            "par",
            "group strict",
            "group seq",
            "note over L0, L2 : stop 0",
            "note over L0, L2 : final ◉",
            "note over L0, L2 : defer(ev), inlane(Core)",
            "note over L0, L2 : pseudo(choice, x <U+003E> 0)",
        ):
            self.assertIn(expected, puml)

    def test_top_level_unclosed_activations_are_drained(self) -> None:
        git = {
            "c1": ("", "A", "call", "B", "step1", [], [], ""),
            "c2": ("", "B", "call", "C", "step2", [], [], ""),
        }
        doc = pa_parser.parse_process_algebra("c1 >> c2", git)
        puml = renderer.render_plantuml(doc)
        lines = puml.splitlines()

        activate_count = sum(1 for line in lines if line.startswith("activate "))
        deactivate_count = sum(1 for line in lines if line.startswith("deactivate "))
        self.assertEqual(activate_count, 2)
        self.assertEqual(deactivate_count, 2)
        # LIFO order: C (L2) deactivates before B (L1).
        self.assertLess(lines.index("deactivate L2"), lines.index("deactivate L1"))

    def test_combined_empty_operation_does_not_repeat_output_on_call(self) -> None:
        git = {"c1": ("ready", "A", "combined", "B", "", [], ["ack"], "")}
        doc = pa_parser.parse_process_algebra("c1", git)
        puml = renderer.render_plantuml(doc)
        self.assertIn("L0 -> L1 : <U+005B>ready<U+005D>", puml)
        self.assertIn("L1 --> L0 : ack", puml)

    def test_empty_lifelines_and_unresolved_interactions(self) -> None:
        doc = pa_parser.parse_process_algebra("missing_step >> 0")
        puml = renderer.render_plantuml(doc)
        self.assertIn('participant "Process" as Process', puml)
        self.assertIn("note over Process : Unresolved interaction: missing<U+005F>step", puml)
        self.assertIn("note over Process : stop 0", puml)

    def test_escaping_and_wrapping(self) -> None:
        long_op = "very_long_operation_name_with_special_chars"
        git = {
            "i1": (
                "a < b && c[0] != \"x\"",
                "Client",
                "call",
                "Server",
                long_op,
                ["param_one", "param_two", "param_three"],
                [],
                "",
            )
        }
        doc = pa_parser.parse_process_algebra("i1", git)
        puml = renderer.render_plantuml(doc)
        self.assertIn("<U+003C>", puml)
        self.assertIn("<U+0026>", puml)
        self.assertIn(r"\n", puml)

    def test_validation_errors(self) -> None:
        base_doc = pa_parser.parse_process_algebra("i1", {"i1": SAMPLE_GIT["i1"]})

        bad_version = dict(base_doc, schema_version="2.0")
        with self.assertRaises(ValueError):
            renderer.render_plantuml(bad_version)

        dup_lifelines = dict(
            base_doc,
            lifelines=[
                {"id": "A", "name": "A", "order": 0, "role": "participant"},
                {"id": "A", "name": "A2", "order": 1, "role": "participant"},
            ],
        )
        with self.assertRaises(ValueError):
            renderer.render_plantuml(dup_lifelines)

        bad_role = dict(
            base_doc,
            lifelines=[{"id": "A", "name": "A", "order": 0, "role": "unknown"}],
        )
        with self.assertRaises(ValueError):
            renderer.render_plantuml(bad_role)

        bad_ast = dict(base_doc, ast={"type": "bogus"})
        with self.assertRaises(ValueError):
            renderer.render_plantuml(bad_ast)

    def test_renderer_cli_writes_puml(self) -> None:
        doc = pa_parser.parse_process_algebra("i1 >> i2 >> i3", SAMPLE_GIT, title="CLI Render")
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            ast_file = tmp_path / "doc.json"
            out_file = tmp_path / "doc.puml"
            ast_file.write_text(json.dumps(doc), encoding="utf-8")

            proc = subprocess.run(
                [sys.executable, str(Path(renderer.__file__)), str(ast_file), "-o", str(out_file)],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(proc.returncode, 0, proc.stderr)
            text = out_file.read_text(encoding="utf-8")
            self.assertTrue(text.startswith("@startuml\n"))
            self.assertIn("title CLI Render", text)


if __name__ == "__main__":
    unittest.main()
