"""Zero-dependency pure-Python SVG renderer for schema v1.0 sequence diagrams.

Renders the intermediate AST and lifelines JSON produced by ``parser.py`` into
high-resolution, anti-overlap, UML/SysML-compliant SVG sequence diagrams without
requiring Java or PlantUML JAR.

Use ``render_svg(document)`` from Python, or run ``python svg_renderer.py --help``.
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass, field
import html
import json
from pathlib import Path
import sys
import textwrap
from typing import Any
import unicodedata


_ROLES = {"participant", "actor", "boundary", "control", "entity", "database"}
_ALL_FRAGMENTS = {
    "alt",
    "par",
    "opt",
    "loop",
    "break",
    "critical",
    "neg",
    "assert",
    "ignore",
    "consider",
}
_LABEL_WRAP_WIDTH = 44
_NOTE_WRAP_WIDTH = 56

# Visual palette harmonized with theme.puml
_BG_COLOR = "#F8FAFC"
_CANVAS_BORDER = "#DCE6F0"
_INK_COLOR = "#172C44"
_MUTED_INK = "#486581"
_ARROW_COLOR = "#235C78"
_LIFELINE_COLOR = "#7892AB"
_ACTIVATION_FILL = "#CBE8EF"
_ACTIVATION_STROKE = "#3A6582"
_PARTICIPANT_FILL = "#E8F3FA"
_PARTICIPANT_BORDER = "#3A6582"
_FRAME_BORDER = "#7892AB"
_FRAME_HEADER_FILL = "#E5EFF8"
_STRICT_BORDER = "#3A6582"
_STRICT_HEADER_FILL = "#DCEBF7"
_SEQ_BORDER = "#2B7A78"
_SEQ_HEADER_FILL = "#DDF3F0"
_NEG_BORDER = "#B84A4A"
_NEG_HEADER_FILL = "#FCEAEA"
_CRITICAL_BORDER = "#B4690E"
_CRITICAL_HEADER_FILL = "#FEF3DF"
_NOTE_FILL = "#FFF6E3"
_NOTE_BORDER = "#AD8756"
_REF_FILL = "#F1F7FC"
_FONT_FAMILY = (
    'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", '
    '"Noto Sans TC", "Microsoft JhengHei", sans-serif'
)


def _esc(text: str) -> str:
    return html.escape(str(text), quote=True)


def _text_width(text: str, font_size: float = 12.0) -> float:
    """Estimate rendered pixel width with CJK wide-character awareness."""
    scale = font_size / 12.0
    width = 0.0
    for ch in str(text):
        ea = unicodedata.east_asian_width(ch)
        if ea in ("W", "F"):
            width += 12.4 * scale
        elif ch in "ilI1.,;:|!'` ":
            width += 4.6 * scale
        elif ch in "mwMW@#%&":
            width += 9.8 * scale
        else:
            width += 7.1 * scale
    return width


def _wrap_lines(text: str, max_chars: int) -> list[str]:
    raw_lines = str(text).splitlines() or [""]
    wrapped: list[str] = []
    for line in raw_lines:
        if not line:
            wrapped.append("")
            continue
        parts = textwrap.wrap(
            line,
            width=max_chars,
            break_long_words=True,
            break_on_hyphens=False,
        )
        wrapped.extend(parts or [""])
    return wrapped


def _description(node: dict[str, Any]) -> str:
    raw = node.get("raw")
    if raw:
        return str(raw)
    name = node.get("name") or node["kind"]
    args = node.get("args", [])
    return f"{name}({', '.join(args)})" if args else str(name)


@dataclass
class _MessageItem:
    caller_idx: int
    callee_idx: int
    lines: list[str]
    dashed: bool
    y: float = 0.0


@dataclass
class _NoteItem:
    lines: list[str]
    anchor_idx: int | None  # None means span across all lifelines
    kind: str = "note"  # "note" | "ref" | "terminal" | "raise" | "attrib"
    header: str = ""
    y: float = 0.0
    height: float = 0.0


@dataclass
class _ActivationSpan:
    lifeline_idx: int
    depth: int
    start_y: float
    end_y: float


@dataclass
class _FrameBox:
    operator: str
    header_label: str
    depth: int
    start_y: float
    end_y: float = 0.0
    dividers: list[tuple[float, str]] = field(default_factory=list)
    style_kind: str = "default"  # "default" | "strict" | "seq" | "neg" | "critical"


class _SvgSequenceBuilder:
    def __init__(self, document: dict[str, Any]) -> None:
        if document.get("schema_version") != "1.0":
            raise ValueError("Expected schema_version '1.0'")
        self.document = document
        self.interactions: dict[str, dict[str, Any]] = document["interactions"]
        raw_lifelines = sorted(document["lifelines"], key=lambda item: item["order"])

        seen_ids: set[str] = set()
        self.lifelines: list[dict[str, Any]] = []
        self.id_to_index: dict[str, int] = {}
        for idx, item in enumerate(raw_lifelines):
            lid = item["id"]
            if lid in seen_ids:
                raise ValueError("Lifeline IDs must be unique")
            role = item.get("role", "participant")
            if role not in _ROLES:
                raise ValueError(f"Unsupported lifeline role: {role}")
            seen_ids.add(lid)
            self.id_to_index[lid] = idx
            self.lifelines.append(item)

        if not self.lifelines:
            self.lifelines = [{"id": "__process__", "name": "Process", "role": "participant", "order": 0}]
            self.id_to_index = {"__process__": 0}

        self.title: str = str(document.get("metadata", {}).get("title") or "")
        self.title_lines: list[str] = _wrap_lines(self.title, 64) if self.title else []

        # Collected drawables from AST walk
        self.messages: list[_MessageItem] = []
        self.notes: list[_NoteItem] = []
        self.frames: list[_FrameBox] = []
        self.activations: list[_ActivationSpan] = []

        # Active call stacks for activation bar tracking:
        # receiver_idx -> list of (caller_idx, token_id, start_y, depth)
        self._next_call_token = 0
        self._active_depth: dict[int, int] = {}
        self._max_frame_depth = 0

        # Vertical cursor
        title_height = (len(self.title_lines) * 26 + 22) if self.title_lines else 0
        self.header_top_y = 24.0 + title_height
        self.header_box_height = self._compute_header_height()
        self.lifeline_start_y = self.header_top_y + self.header_box_height
        self.cursor_y = self.lifeline_start_y + 28.0

    def _compute_header_height(self) -> float:
        has_actor = any(item.get("role") == "actor" for item in self.lifelines)
        has_database = any(item.get("role") == "database" for item in self.lifelines)
        max_name_lines = max(
            len(_wrap_lines(item["name"], 22)) for item in self.lifelines
        )
        base = 42.0 + (max_name_lines - 1) * 16.0
        if has_actor:
            base = max(base, 64.0 + (max_name_lines - 1) * 15.0)
        if has_database:
            base = max(base, 54.0 + (max_name_lines - 1) * 15.0)
        return base

    def _open_activation(self, callee_idx: int, caller_idx: int, calls: dict[int, list[tuple[int, int, float, int]]]) -> int:
        depth = self._active_depth.get(callee_idx, 0)
        self._active_depth[callee_idx] = depth + 1
        token = self._next_call_token
        self._next_call_token += 1
        calls.setdefault(callee_idx, []).append((caller_idx, token, self.cursor_y, depth))
        return token

    def _close_top_activation(self, receiver_idx: int, calls: dict[int, list[tuple[int, int, float, int]]], end_y: float) -> None:
        pending = calls.get(receiver_idx)
        if not pending:
            return
        _, _, start_y, depth = pending.pop()
        self._active_depth[receiver_idx] = max(0, self._active_depth.get(receiver_idx, 1) - 1)
        self.activations.append(
            _ActivationSpan(
                lifeline_idx=receiver_idx,
                depth=depth,
                start_y=start_y,
                end_y=max(end_y, start_y + 18.0),
            )
        )

    def _add_note(
        self,
        text: str,
        *,
        anchor_idx: int | None = None,
        kind: str = "note",
        header: str = "",
    ) -> None:
        wrap_limit = 34 if anchor_idx is not None else _NOTE_WRAP_WIDTH
        lines = _wrap_lines(text, wrap_limit)
        line_h = 16.0
        extra_header = 18.0 if kind == "ref" else 0.0
        box_h = max(30.0, len(lines) * line_h + 16.0 + extra_header)
        item = _NoteItem(
            lines=lines,
            anchor_idx=anchor_idx,
            kind=kind,
            header=header,
            y=self.cursor_y,
            height=box_h,
        )
        self.notes.append(item)
        self.cursor_y += box_h + 16.0

    def _add_message(self, caller_idx: int, callee_idx: int, label: str, *, dashed: bool) -> float:
        lines = _wrap_lines(label, _LABEL_WRAP_WIDTH)
        line_h = 16.0
        label_block_h = len(lines) * line_h
        if caller_idx == callee_idx:
            # Self-call loop needs vertical space for the return loop
            arrow_y = self.cursor_y + label_block_h + 8.0
            self.messages.append(
                _MessageItem(
                    caller_idx=caller_idx,
                    callee_idx=callee_idx,
                    lines=lines,
                    dashed=dashed,
                    y=arrow_y,
                )
            )
            self.cursor_y = arrow_y + 38.0
            return arrow_y
        arrow_y = self.cursor_y + label_block_h + 10.0
        self.messages.append(
            _MessageItem(
                caller_idx=caller_idx,
                callee_idx=callee_idx,
                lines=lines,
                dashed=dashed,
                y=arrow_y,
            )
        )
        self.cursor_y = arrow_y + 22.0
        return arrow_y

    def _visit_interaction(
        self,
        node: dict[str, Any],
        calls: dict[int, list[tuple[int, int, float, int]]],
    ) -> None:
        interaction_id = node["id"]
        if not node["resolved"]:
            self._add_note(f"Unresolved interaction: {interaction_id}", kind="note")
            return
        if interaction_id not in self.interactions:
            raise ValueError(f"Resolved interaction {interaction_id!r} has no GIT entry")
        entry = self.interactions[interaction_id]
        try:
            caller_idx = self.id_to_index[entry["caller"]]
            callee_idx = self.id_to_index[entry["callee"]]
        except KeyError as error:
            raise ValueError(
                f"Interaction {interaction_id!r} references unknown lifeline {error.args[0]!r}"
            ) from error

        nature = entry["nature"]
        label = str(entry["label"])
        outputs = ", ".join(entry.get("outputs", []))
        if nature == "combined" and outputs:
            if label.endswith(f": {outputs}"):
                label = label.removesuffix(f": {outputs}")
            elif not entry.get("operation"):
                label = f"[{entry['guard']}]" if entry.get("guard") else "call"

        if nature == "return":
            arrow_y = self._add_message(caller_idx, callee_idx, label, dashed=True)
            pending = calls.get(caller_idx)
            if pending and pending[-1][0] == callee_idx:
                self._close_top_activation(caller_idx, calls, end_y=arrow_y + 4.0)
        elif nature == "call":
            arrow_y = self._add_message(caller_idx, callee_idx, label, dashed=False)
            # Open activation at arrow_y
            depth = self._active_depth.get(callee_idx, 0)
            self._active_depth[callee_idx] = depth + 1
            token = self._next_call_token
            self._next_call_token += 1
            calls.setdefault(callee_idx, []).append((caller_idx, token, arrow_y, depth))
        elif nature == "combined":
            call_y = self._add_message(caller_idx, callee_idx, label, dashed=False)
            depth = self._active_depth.get(callee_idx, 0)
            self._active_depth[callee_idx] = depth + 1
            if entry.get("actions"):
                self._add_note(f"Action: {entry['actions']}", anchor_idx=callee_idx, kind="note")
            response_label = outputs or "return"
            ret_y = self._add_message(callee_idx, caller_idx, response_label, dashed=True)
            self._active_depth[callee_idx] = max(0, self._active_depth.get(callee_idx, 1) - 1)
            self.activations.append(
                _ActivationSpan(
                    lifeline_idx=callee_idx,
                    depth=depth,
                    start_y=call_y,
                    end_y=max(ret_y + 4.0, call_y + 22.0),
                )
            )
            return
        else:
            raise ValueError(f"Unsupported interaction nature: {nature}")

        if entry.get("actions"):
            anchor = caller_idx if nature == "return" else callee_idx
            self._add_note(f"Action: {entry['actions']}", anchor_idx=anchor, kind="note")

    def _visit_fragment(
        self,
        node: dict[str, Any],
        calls: dict[int, list[tuple[int, int, float, int]]],
        depth: int,
    ) -> None:
        kind = node["kind"]
        if kind not in _ALL_FRAGMENTS:
            raise ValueError(f"Unsupported combined fragment: {kind}")
        operands = node["operands"]
        if not operands:
            raise ValueError(f"Fragment {kind!r} needs an operand")

        self._max_frame_depth = max(self._max_frame_depth, depth + 1)

        heading_parts: list[str] = []
        if kind == "loop":
            minimum, maximum = node.get("min"), node.get("max")
            if minimum is not None or maximum is not None:
                lower = minimum if minimum is not None else "?"
                upper = maximum if maximum is not None else "?"
                heading_parts.append(f"({lower}, {upper})")
        if kind in {"ignore", "consider"} and node.get("items"):
            heading_parts.append(f"({', '.join(node['items'])})")

        first_labels = list(heading_parts)
        first_guards = [node.get("guard"), operands[0].get("guard")]
        for g in dict.fromkeys(filter(None, first_guards)):
            first_labels.append(f"[{g}]")
        if operands[0].get("label"):
            first_labels.append(str(operands[0]["label"]))

        style_kind = "default"
        if kind == "neg":
            style_kind = "neg"
        elif kind == "critical":
            style_kind = "critical"

        frame = _FrameBox(
            operator=kind,
            header_label=" ".join(first_labels),
            depth=depth,
            start_y=self.cursor_y,
            style_kind=style_kind,
        )
        self.frames.append(frame)
        self.cursor_y += 34.0

        for index, operand in enumerate(operands):
            if index > 0:
                div_parts: list[str] = []
                if operand.get("guard"):
                    div_parts.append(f"[{operand['guard']}]")
                if operand.get("label"):
                    div_parts.append(str(operand["label"]))
                div_label = " ".join(div_parts)
                div_y = self.cursor_y + 4.0
                frame.dividers.append((div_y, div_label))
                self.cursor_y = div_y + (26.0 if div_label else 16.0)

            local_calls = calls if len(operands) == 1 and kind != "neg" else {}
            incoming_tokens = {
                token
                for pending in local_calls.values()
                for _, token, _, _ in pending
            }
            self._visit_node(operand["body"], local_calls, depth + 1)
            for receiver_idx, pending in local_calls.items():
                while pending and pending[-1][1] not in incoming_tokens:
                    self._close_top_activation(receiver_idx, local_calls, end_y=self.cursor_y - 6.0)

        frame.end_y = self.cursor_y + 8.0
        self.cursor_y = frame.end_y + 14.0

    def _visit_node(
        self,
        node: dict[str, Any],
        calls: dict[int, list[tuple[int, int, float, int]]],
        depth: int,
    ) -> None:
        node_type = node["type"]
        if node_type == "interaction":
            self._visit_interaction(node, calls)
        elif node_type == "sequence":
            framed = bool(node["explicit_frame"] or node["mode"] == "weak")
            if framed:
                self._max_frame_depth = max(self._max_frame_depth, depth + 1)
                is_weak = node["mode"] == "weak"
                frame = _FrameBox(
                    operator="seq" if is_weak else "strict",
                    header_label="weak sequencing" if is_weak else "strict sequencing",
                    depth=depth,
                    start_y=self.cursor_y,
                    style_kind="seq" if is_weak else "strict",
                )
                self.frames.append(frame)
                self.cursor_y += 34.0
                for index, child in enumerate(node["children"]):
                    if index > 0:
                        div_y = self.cursor_y + 4.0
                        frame.dividers.append((div_y, ""))
                        self.cursor_y = div_y + 14.0
                    self._visit_node(child, calls, depth + 1)
                frame.end_y = self.cursor_y + 8.0
                self.cursor_y = frame.end_y + 14.0
            else:
                for child in node["children"]:
                    self._visit_node(child, calls, depth)
        elif node_type == "combined_fragment":
            self._visit_fragment(node, calls, depth)
        elif node_type == "ref":
            self._add_note(str(node["target"]), kind="ref", header="ref")
        elif node_type == "raise":
            self._add_note(f"raise[{node['event']}]", kind="raise")
        elif node_type == "terminal":
            self._add_note(f"{node['kind']} {node['symbol']}", kind="terminal")
        elif node_type == "annotated":
            desc = ", ".join(_description(attr) for attr in node["attributes"])
            self._add_note(desc, kind="attrib")
            self._visit_node(node["body"], calls, depth)
        elif node_type == "pseudo":
            self._add_note(_description(node), kind="attrib")
        else:
            raise ValueError(f"Unsupported AST node type: {node_type}")

    def _compute_horizontal_layout(self) -> tuple[list[float], list[float], float, float]:
        """Compute anti-overlap lifeline x-coordinates and canvas width."""
        n = len(self.lifelines)
        box_widths: list[float] = []
        for item in self.lifelines:
            name_lines = _wrap_lines(item["name"], 22)
            max_w = max(_text_width(line, 13.0) for line in name_lines)
            role = item.get("role", "participant")
            if role in {"boundary", "control", "entity"}:
                max_w = max(max_w, _text_width(f"«{role}»", 10.5))
            box_widths.append(max(118.0, max_w + 30.0))

        # Initial adjacent gaps
        gaps = [
            max(180.0, (box_widths[i] + box_widths[i + 1]) / 2.0 + 44.0)
            for i in range(n - 1)
        ]

        # Expand gaps to fit every message label cleanly without overlap
        right_extra = 0.0
        for msg in self.messages:
            max_line_w = max((_text_width(line, 12.0) for line in msg.lines), default=40.0)
            if msg.caller_idx == msg.callee_idx:
                needed_right = 46.0 + max_line_w + 26.0
                if msg.caller_idx < n - 1:
                    gaps[msg.caller_idx] = max(gaps[msg.caller_idx], needed_right + box_widths[msg.caller_idx + 1] / 2.0)
                else:
                    right_extra = max(right_extra, needed_right)
            else:
                left_i = min(msg.caller_idx, msg.callee_idx)
                right_i = max(msg.caller_idx, msg.callee_idx)
                needed_span = max_line_w + 54.0
                current_span = sum(gaps[left_i:right_i])
                if needed_span > current_span:
                    delta = (needed_span - current_span) / (right_i - left_i)
                    for k in range(left_i, right_i):
                        gaps[k] += delta

        # Expand gaps if anchored notes are wide
        for note in self.notes:
            if note.anchor_idx is not None:
                note_w = max((_text_width(line, 11.5) for line in note.lines), default=60.0) + 28.0
                idx = note.anchor_idx
                if idx < n - 1:
                    gaps[idx] = max(gaps[idx], note_w / 2.0 + 60.0)
                else:
                    right_extra = max(right_extra, note_w / 2.0 + 28.0)

        frame_margin = 28.0 + self._max_frame_depth * 14.0
        left_margin = max(frame_margin + box_widths[0] / 2.0, 96.0)

        xs = [left_margin]
        for g in gaps:
            xs.append(xs[-1] + g)

        # Ensure spanning notes and title fit inside the canvas
        min_content_w = (xs[-1] + max(box_widths[-1] / 2.0, right_extra) + frame_margin)
        max_span_note_w = 0.0
        for note in self.notes:
            if note.anchor_idx is None:
                w = max((_text_width(line, 11.5) for line in note.lines), default=80.0) + 48.0
                max_span_note_w = max(max_span_note_w, w)
        title_w = max((_text_width(line, 19.0) for line in self.title_lines), default=0.0) + 80.0
        total_width = max(min_content_w, max_span_note_w + frame_margin * 2.0, title_w, 420.0)

        # If single lifeline or extra width added, center lifelines gracefully
        used_span = (xs[-1] + max(box_widths[-1] / 2.0, right_extra)) - (xs[0] - box_widths[0] / 2.0)
        if total_width > min_content_w + 2.0:
            shift = (total_width - used_span) / 2.0 - (xs[0] - box_widths[0] / 2.0)
            xs = [x + shift for x in xs]

        return xs, box_widths, total_width, frame_margin

    def _render_participant(self, x: float, top_y: float, width: float, height: float, item: dict[str, Any]) -> list[str]:
        role = item.get("role", "participant")
        name_lines = _wrap_lines(item["name"], 22)
        out: list[str] = []

        if role == "actor":
            # Stick figure above label
            cx = x
            head_y = top_y + 10.0
            out.append(f'<circle cx="{cx:.1f}" cy="{head_y:.1f}" r="7.5" fill="{_PARTICIPANT_FILL}" stroke="{_PARTICIPANT_BORDER}" stroke-width="1.8"/>')
            out.append(f'<line x1="{cx:.1f}" y1="{head_y + 7.5:.1f}" x2="{cx:.1f}" y2="{head_y + 23.0:.1f}" stroke="{_PARTICIPANT_BORDER}" stroke-width="1.8"/>')
            out.append(f'<line x1="{cx - 12.0:.1f}" y1="{head_y + 13.0:.1f}" x2="{cx + 12.0:.1f}" y2="{head_y + 13.0:.1f}" stroke="{_PARTICIPANT_BORDER}" stroke-width="1.8"/>')
            out.append(f'<line x1="{cx:.1f}" y1="{head_y + 23.0:.1f}" x2="{cx - 9.0:.1f}" y2="{head_y + 34.0:.1f}" stroke="{_PARTICIPANT_BORDER}" stroke-width="1.8"/>')
            out.append(f'<line x1="{cx:.1f}" y1="{head_y + 23.0:.1f}" x2="{cx + 9.0:.1f}" y2="{head_y + 34.0:.1f}" stroke="{_PARTICIPANT_BORDER}" stroke-width="1.8"/>')
            text_start_y = top_y + 56.0
            for idx, line in enumerate(name_lines):
                out.append(
                    f'<text x="{cx:.1f}" y="{text_start_y + idx * 15.0:.1f}" '
                    f'text-anchor="middle" font-size="13" font-weight="600" fill="{_INK_COLOR}">{_esc(line)}</text>'
                )
            return out

        if role == "database":
            # Cylinder shape
            rx = width / 2.0
            ry = 8.0
            left = x - rx
            body_top = top_y + ry + 2.0
            body_bottom = top_y + height - ry - 2.0
            out.append(
                f'<path d="M {left:.1f} {body_top:.1f} '
                f'A {rx:.1f} {ry:.1f} 0 0 1 {left + width:.1f} {body_top:.1f} '
                f'L {left + width:.1f} {body_bottom:.1f} '
                f'A {rx:.1f} {ry:.1f} 0 0 1 {left:.1f} {body_bottom:.1f} Z" '
                f'fill="{_PARTICIPANT_FILL}" stroke="{_PARTICIPANT_BORDER}" stroke-width="1.6"/>'
            )
            out.append(
                f'<ellipse cx="{x:.1f}" cy="{body_top:.1f}" rx="{rx:.1f}" ry="{ry:.1f}" '
                f'fill="{_PARTICIPANT_FILL}" stroke="{_PARTICIPANT_BORDER}" stroke-width="1.6"/>'
            )
            text_mid_y = (body_top + ry + body_bottom) / 2.0 - (len(name_lines) - 1) * 7.5 + 4.0
            for idx, line in enumerate(name_lines):
                out.append(
                    f'<text x="{x:.1f}" y="{text_mid_y + idx * 15.0:.1f}" '
                    f'text-anchor="middle" font-size="13" font-weight="600" fill="{_INK_COLOR}">{_esc(line)}</text>'
                )
            return out

        # Standard participant / boundary / control / entity box
        left = x - width / 2.0
        out.append(
            f'<rect x="{left:.1f}" y="{top_y:.1f}" width="{width:.1f}" height="{height:.1f}" '
            f'rx="7" ry="7" fill="{_PARTICIPANT_FILL}" stroke="{_PARTICIPANT_BORDER}" stroke-width="1.6"/>'
        )
        stereotype = f"«{role}»" if role in {"boundary", "control", "entity"} else ""
        if stereotype:
            total_text_h = 14.0 + len(name_lines) * 16.0
            start_y = top_y + (height - total_text_h) / 2.0 + 11.0
            out.append(
                f'<text x="{x:.1f}" y="{start_y:.1f}" text-anchor="middle" '
                f'font-size="10.5" fill="{_MUTED_INK}">{_esc(stereotype)}</text>'
            )
            for idx, line in enumerate(name_lines):
                out.append(
                    f'<text x="{x:.1f}" y="{start_y + 16.0 + idx * 16.0:.1f}" '
                    f'text-anchor="middle" font-size="13" font-weight="600" fill="{_INK_COLOR}">{_esc(line)}</text>'
                )
        else:
            start_y = top_y + height / 2.0 - (len(name_lines) - 1) * 8.0 + 4.5
            for idx, line in enumerate(name_lines):
                out.append(
                    f'<text x="{x:.1f}" y="{start_y + idx * 16.0:.1f}" '
                    f'text-anchor="middle" font-size="13" font-weight="600" fill="{_INK_COLOR}">{_esc(line)}</text>'
                )
        return out

    def build(self) -> str:
        calls: dict[int, list[tuple[int, int, float, int]]] = {}
        self._visit_node(self.document["ast"], calls, depth=0)

        # Drain any top-level unclosed activations
        unclosed = [
            (token, receiver_idx)
            for receiver_idx, pending in calls.items()
            for _, token, _, _ in pending
        ]
        for _, receiver_idx in sorted(unclosed, reverse=True):
            self._close_top_activation(receiver_idx, calls, end_y=self.cursor_y)

        lifeline_end_y = self.cursor_y + 20.0
        total_height = lifeline_end_y + 28.0
        xs, box_widths, total_width, _ = self._compute_horizontal_layout()

        svg: list[str] = [
            '<?xml version="1.0" encoding="UTF-8"?>',
            (
                f'<svg xmlns="http://www.w3.org/2000/svg" '
                f'viewBox="0 0 {total_width:.1f} {total_height:.1f}" '
                f'width="{total_width:.1f}" height="{total_height:.1f}" '
                f'font-family=\'{_esc(_FONT_FAMILY)}\'>'
            ),
            "<defs>",
            (
                f'  <marker id="arrow-solid" viewBox="0 0 10 10" refX="9" refY="5" '
                f'markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
                f'<path d="M 0 1 L 10 5 L 0 9 z" fill="{_ARROW_COLOR}"/></marker>'
            ),
            (
                f'  <marker id="arrow-open" viewBox="0 0 10 10" refX="9" refY="5" '
                f'markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
                f'<path d="M 1 1 L 9 5 L 1 9" fill="none" stroke="{_ARROW_COLOR}" '
                f'stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker>'
            ),
            "</defs>",
        ]

        # Layer 1: Background & Title
        svg.append('<g id="layer-background">')
        svg.append(
            f'  <rect x="0.5" y="0.5" width="{total_width - 1.0:.1f}" height="{total_height - 1.0:.1f}" '
            f'rx="10" ry="10" fill="{_BG_COLOR}" stroke="{_CANVAS_BORDER}" stroke-width="1"/>'
        )
        if self.title_lines:
            for idx, line in enumerate(self.title_lines):
                svg.append(
                    f'  <text x="{total_width / 2.0:.1f}" y="{34.0 + idx * 25.0:.1f}" '
                    f'text-anchor="middle" font-size="19" font-weight="700" fill="{_INK_COLOR}">{_esc(line)}</text>'
                )
        svg.append("</g>")

        # Layer 2: Lifelines (vertical dashed lines)
        svg.append('<g id="layer-lifelines">')
        for idx, x in enumerate(xs):
            svg.append(
                f'  <line x1="{x:.1f}" y1="{self.lifeline_start_y:.1f}" '
                f'x2="{x:.1f}" y2="{lifeline_end_y:.1f}" '
                f'stroke="{_LIFELINE_COLOR}" stroke-width="1.4" stroke-dasharray="5,5"/>'
            )
        svg.append("</g>")

        # Layer 3: Combined Fragments & Strict/Seq Frames
        svg.append('<g id="layer-frames">')
        outer_left = max(18.0, xs[0] - box_widths[0] / 2.0 - 10.0)
        outer_right = min(total_width - 18.0, xs[-1] + box_widths[-1] / 2.0 + 10.0)
        for frame in self.frames:
            inset = frame.depth * 12.0
            fx = outer_left + inset
            fw = max(160.0, (outer_right - outer_left) - inset * 2.0)
            fh = max(36.0, frame.end_y - frame.start_y)

            border = _FRAME_BORDER
            header_fill = _FRAME_HEADER_FILL
            dash_attr = ""
            if frame.style_kind == "strict":
                border = _STRICT_BORDER
                header_fill = _STRICT_HEADER_FILL
            elif frame.style_kind == "seq":
                border = _SEQ_BORDER
                header_fill = _SEQ_HEADER_FILL
                dash_attr = ' stroke-dasharray="7,4"'
            elif frame.style_kind == "neg":
                border = _NEG_BORDER
                header_fill = _NEG_HEADER_FILL
            elif frame.style_kind == "critical":
                border = _CRITICAL_BORDER
                header_fill = _CRITICAL_HEADER_FILL

            svg.append(
                f'  <rect x="{fx:.1f}" y="{frame.start_y:.1f}" width="{fw:.1f}" height="{fh:.1f}" '
                f'rx="4" ry="4" fill="rgba(255,255,255,0.45)" stroke="{border}" stroke-width="1.4"{dash_attr}/>'
            )
            # UML pentagon tab
            tab_w = max(54.0, _text_width(frame.operator, 11.5) + 24.0)
            tab_h = 22.0
            notch = 8.0
            tx1, ty1 = fx, frame.start_y
            tx2, ty2 = fx + tab_w, frame.start_y + tab_h
            svg.append(
                f'  <polygon points="{tx1:.1f},{ty1:.1f} {tx2:.1f},{ty1:.1f} '
                f'{tx2:.1f},{ty2 - notch:.1f} {tx2 - notch:.1f},{ty2:.1f} {tx1:.1f},{ty2:.1f}" '
                f'fill="{header_fill}" stroke="{border}" stroke-width="1.2"/>'
            )
            svg.append(
                f'  <text x="{tx1 + 10.0:.1f}" y="{ty1 + 15.0:.1f}" '
                f'font-size="11.5" font-weight="700" fill="{_INK_COLOR}">{_esc(frame.operator)}</text>'
            )
            if frame.header_label:
                svg.append(
                    f'  <text x="{tx2 + 10.0:.1f}" y="{ty1 + 15.0:.1f}" '
                    f'font-size="11.5" font-weight="600" fill="{_MUTED_INK}">{_esc(frame.header_label)}</text>'
                )

            for div_y, div_label in frame.dividers:
                svg.append(
                    f'  <line x1="{fx:.1f}" y1="{div_y:.1f}" x2="{fx + fw:.1f}" y2="{div_y:.1f}" '
                    f'stroke="{border}" stroke-width="1.1" stroke-dasharray="6,4"/>'
                )
                if div_label:
                    svg.append(
                        f'  <text x="{fx + 10.0:.1f}" y="{div_y + 15.0:.1f}" '
                        f'font-size="11.5" font-weight="600" fill="{_MUTED_INK}">{_esc(div_label)}</text>'
                    )
        svg.append("</g>")

        # Layer 4: Activation Bars
        svg.append('<g id="layer-activations">')
        bar_w = 12.0
        for act in self.activations:
            ax = xs[act.lifeline_idx] - bar_w / 2.0 + act.depth * 4.0
            ah = max(16.0, act.end_y - act.start_y)
            svg.append(
                f'  <rect x="{ax:.1f}" y="{act.start_y:.1f}" width="{bar_w:.1f}" height="{ah:.1f}" '
                f'rx="2" ry="2" fill="{_ACTIVATION_FILL}" stroke="{_ACTIVATION_STROKE}" stroke-width="1.2"/>'
            )
        svg.append("</g>")

        # Layer 5: Messages & Arrows
        svg.append('<g id="layer-messages">')
        for msg in self.messages:
            x1 = xs[msg.caller_idx]
            x2 = xs[msg.callee_idx]
            marker = "url(#arrow-open)" if msg.dashed else "url(#arrow-solid)"
            dash_attr = ' stroke-dasharray="6,4"' if msg.dashed else ""

            if msg.caller_idx == msg.callee_idx:
                loop_w = 38.0
                loop_h = 22.0
                start_x = x1 + 6.0
                y_top = msg.y
                y_bot = msg.y + loop_h
                svg.append(
                    f'  <path d="M {start_x:.1f} {y_top:.1f} L {start_x + loop_w:.1f} {y_top:.1f} '
                    f'L {start_x + loop_w:.1f} {y_bot:.1f} L {start_x:.1f} {y_bot:.1f}" '
                    f'fill="none" stroke="{_ARROW_COLOR}" stroke-width="1.6"{dash_attr} marker-end="{marker}"/>'
                )
                label_x = start_x + 8.0
                base_y = y_top - 6.0 - (len(msg.lines) - 1) * 16.0
                for idx, line in enumerate(msg.lines):
                    svg.append(
                        f'  <text x="{label_x:.1f}" y="{base_y + idx * 16.0:.1f}" '
                        f'text-anchor="start" font-size="12" fill="{_INK_COLOR}">{_esc(line)}</text>'
                    )
            else:
                direction = 1.0 if x2 > x1 else -1.0
                sx = x1 + direction * 6.0
                ex = x2 - direction * 7.0
                svg.append(
                    f'  <line x1="{sx:.1f}" y1="{msg.y:.1f}" x2="{ex:.1f}" y2="{msg.y:.1f}" '
                    f'stroke="{_ARROW_COLOR}" stroke-width="1.6"{dash_attr} marker-end="{marker}"/>'
                )
                mid_x = (sx + ex) / 2.0
                base_y = msg.y - 7.0 - (len(msg.lines) - 1) * 16.0
                for idx, line in enumerate(msg.lines):
                    svg.append(
                        f'  <text x="{mid_x:.1f}" y="{base_y + idx * 16.0:.1f}" '
                        f'text-anchor="middle" font-size="12" fill="{_INK_COLOR}">{_esc(line)}</text>'
                    )
        svg.append("</g>")

        # Layer 6: Notes & Ref Boxes
        svg.append('<g id="layer-notes">')
        for note in self.notes:
            text_w = max((_text_width(line, 11.5) for line in note.lines), default=60.0)
            if note.kind == "ref":
                rx = outer_left + 14.0
                rw = max(160.0, (outer_right - outer_left) - 28.0)
                ry = note.y
                rh = note.height
                svg.append(
                    f'  <rect x="{rx:.1f}" y="{ry:.1f}" width="{rw:.1f}" height="{rh:.1f}" '
                    f'rx="4" ry="4" fill="{_REF_FILL}" stroke="{_FRAME_BORDER}" stroke-width="1.4"/>'
                )
                svg.append(
                    f'  <polygon points="{rx:.1f},{ry:.1f} {rx + 46.0:.1f},{ry:.1f} '
                    f'{rx + 46.0:.1f},{ry + 14.0:.1f} {rx + 38.0:.1f},{ry + 21.0:.1f} {rx:.1f},{ry + 21.0:.1f}" '
                    f'fill="{_FRAME_HEADER_FILL}" stroke="{_FRAME_BORDER}" stroke-width="1.2"/>'
                )
                svg.append(
                    f'  <text x="{rx + 10.0:.1f}" y="{ry + 14.5:.1f}" '
                    f'font-size="11" font-weight="700" fill="{_INK_COLOR}">ref</text>'
                )
                mid_x = rx + rw / 2.0
                start_y = ry + 26.0 + (rh - 26.0 - (len(note.lines) - 1) * 16.0) / 2.0 + 3.0
                for idx, line in enumerate(note.lines):
                    svg.append(
                        f'  <text x="{mid_x:.1f}" y="{start_y + idx * 16.0:.1f}" '
                        f'text-anchor="middle" font-size="12.5" font-weight="600" fill="{_INK_COLOR}">{_esc(line)}</text>'
                    )
            else:
                nw = max(110.0, text_w + 28.0)
                if note.anchor_idx is not None:
                    cx = xs[note.anchor_idx]
                    nx = max(18.0, min(cx - nw / 2.0, total_width - nw - 18.0))
                else:
                    span_mid = (xs[0] + xs[-1]) / 2.0
                    nx = max(24.0, min(span_mid - nw / 2.0, total_width - nw - 24.0))
                ny = note.y
                nh = note.height
                fold = 10.0
                # Dog-eared note polygon
                svg.append(
                    f'  <polygon points="{nx:.1f},{ny:.1f} {nx + nw - fold:.1f},{ny:.1f} '
                    f'{nx + nw:.1f},{ny + fold:.1f} {nx + nw:.1f},{ny + nh:.1f} {nx:.1f},{ny + nh:.1f}" '
                    f'fill="{_NOTE_FILL}" stroke="{_NOTE_BORDER}" stroke-width="1.2"/>'
                )
                svg.append(
                    f'  <polyline points="{nx + nw - fold:.1f},{ny:.1f} {nx + nw - fold:.1f},{ny + fold:.1f} '
                    f'{nx + nw:.1f},{ny + fold:.1f}" fill="none" stroke="{_NOTE_BORDER}" stroke-width="1.1"/>'
                )
                text_start_y = ny + 19.0
                for idx, line in enumerate(note.lines):
                    svg.append(
                        f'  <text x="{nx + nw / 2.0:.1f}" y="{text_start_y + idx * 16.0:.1f}" '
                        f'text-anchor="middle" font-size="11.5" fill="{_INK_COLOR}">{_esc(line)}</text>'
                    )
        svg.append("</g>")

        # Layer 7: Participant Headers
        svg.append('<g id="layer-headers">')
        for idx, item in enumerate(self.lifelines):
            for el in self._render_participant(
                xs[idx], self.header_top_y, box_widths[idx], self.header_box_height, item
            ):
                svg.append(f"  {el}")
        svg.append("</g>")

        svg.append("</svg>")
        return "\n".join(svg) + "\n"


def render_svg(document: dict[str, Any]) -> str:
    """Return a standalone, anti-overlap SVG sequence diagram from a schema v1.0 document."""
    return _SvgSequenceBuilder(document).build()


def main(argv: list[str] | None = None) -> int:
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("input", type=Path, help="Intermediate AST and lifelines JSON file")
    cli.add_argument("-o", "--output", type=Path, help="SVG output file (default: input with .svg suffix)")
    args = cli.parse_args(argv)

    output = args.output or args.input.with_suffix(".svg")
    if output.suffix.lower() != ".svg":
        cli.error("--output must end in .svg")
    if args.input.resolve() == output.resolve():
        cli.error("Output must not overwrite the input document")

    try:
        document = json.loads(args.input.read_text(encoding="utf-8-sig"))
        svg_source = render_svg(document)
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(svg_source, encoding="utf-8")
        return 0
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as error:
        print(f"svg_renderer: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
