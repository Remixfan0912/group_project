"""Cross-Group B-to-A/C Rendering Adapter & Geometry Engine (C-02 / C-05).

Consumes Group B's authoritative ``schema.json`` v1.0 intermediate AST JSON
(produced by ``parser.py`` without a second parse) and builds a validated,
versioned ``render_model_version: "1.0"`` JSON document ready for the
integrated Group A (primary visual style) + Group C (selected helpers) SVG
renderer (``integrated_renderer.js``).
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass, field
import json
import math
from pathlib import Path
import re
import sys
from typing import Any, Mapping
import unicodedata


RENDER_MODEL_VERSION = "1.0"
VALID_ROLES = {"participant", "actor", "boundary", "control", "entity", "database"}
VALID_MESSAGE_TYPES = {"sync", "async", "signal", "reply", "create", "delete", "found", "lost"}
VALID_GATE_SIDES = {"left", "right", "top", "bottom"}
ALL_FRAGMENTS = {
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

_GROUP_C_TYPE_MAP = {
    "SYNCHRONOUS": "sync",
    "ASYNCHRONOUS": "async",
    "SIGNAL": "signal",
    "REPLY": "reply",
    "CREATE": "create",
    "DELETE": "delete",
    "DESTROY": "delete",
    "FOUND": "found",
    "LOST": "lost",
}


def _text_width(text: str, font_size: float = 13.0) -> float:
    scale = font_size / 13.0
    total = 0.0
    for ch in str(text):
        ea = unicodedata.east_asian_width(ch)
        if ea in ("W", "F"):
            total += 13.2 * scale
        elif ch in "ilI1.,;:|!'` ":
            total += 4.8 * scale
        elif ch in "mwMW@#%&":
            total += 10.4 * scale
        else:
            total += 7.5 * scale
    return total


def wrap_natural_tokens(text: str, max_chars: int = 42) -> list[str]:
    """Wrap text preferring natural token/word boundaries with unbreakable fallback."""
    out: list[str] = []
    for raw_line in str(text).splitlines() or [""]:
        line = raw_line.strip()
        if not line:
            out.append("")
            continue
        if len(line) <= max_chars:
            out.append(line)
            continue

        # Split on spaces or after comma/semicolon/colon while keeping separators
        tokens = re.findall(r"\S+\s*", line)
        current = ""
        for tok in tokens:
            t = tok.rstrip()
            sep = " " if current else ""
            if len(current) + len(sep) + len(t) <= max_chars:
                current = f"{current}{sep}{t}"
                continue
            if current:
                out.append(current)
                current = ""
            if len(t) <= max_chars:
                current = t
            else:
                # Try secondary natural split on commas/parens/underscores before hard split
                sub_parts = re.split(r"(?<=[,():/])", t)
                sub_cur = ""
                for sp in [p for p in sub_parts if p]:
                    if len(sub_cur) + len(sp) <= max_chars:
                        sub_cur += sp
                    else:
                        if sub_cur:
                            out.append(sub_cur)
                            sub_cur = ""
                        if len(sp) <= max_chars:
                            sub_cur = sp
                        else:
                            # Explicit fallback for a single unbreakable token
                            for i in range(0, len(sp), max_chars):
                                chunk = sp[i : i + max_chars]
                                if len(chunk) == max_chars:
                                    out.append(chunk)
                                else:
                                    sub_cur = chunk
                current = sub_cur
        if current:
            out.append(current)
    return out or [""]


def _node_description(node: dict[str, Any]) -> str:
    raw = node.get("raw")
    if raw:
        return str(raw)
    name = node.get("name") or node["kind"]
    args = node.get("args", [])
    return f"{name}({', '.join(args)})" if args else str(name)


def _normalize_explicit_type(raw_type: str) -> str:
    upper = str(raw_type).strip().upper()
    if upper in _GROUP_C_TYPE_MAP:
        return _GROUP_C_TYPE_MAP[upper]
    lower = str(raw_type).strip().lower()
    if lower in VALID_MESSAGE_TYPES:
        return lower
    raise ValueError(
        f"Unsupported explicit message type {raw_type!r}; "
        f"expected one of {sorted(VALID_MESSAGE_TYPES)}"
    )


@dataclass
class _FrameRecord:
    id: str
    parent_id: str | None
    operator: str
    header: str
    depth: int
    style_kind: str
    start_y: float
    end_y: float = 0.0
    dividers: list[dict[str, Any]] = field(default_factory=list)
    covered_lifelines: list[str] = field(default_factory=list)


class _RenderModelBuilder:
    def __init__(
        self,
        document: dict[str, Any],
        *,
        message_metadata: Mapping[str, Mapping[str, Any]] | None = None,
        gates: list[Mapping[str, Any]] | None = None,
    ) -> None:
        if document.get("schema_version") != "1.0":
            raise ValueError("Expected Group B schema_version '1.0'")
        self.document = document
        self.interactions: dict[str, dict[str, Any]] = document["interactions"]
        self.message_metadata = dict(message_metadata or {})
        self.input_gates = list(gates or [])
        self.diagnostics: list[dict[str, Any]] = []

        raw_lifelines = sorted(document["lifelines"], key=lambda item: item["order"])
        seen: set[str] = set()
        self.lifelines: list[dict[str, Any]] = []
        self.id_to_index: dict[str, int] = {}
        for idx, item in enumerate(raw_lifelines):
            lid = item["id"]
            if lid in seen:
                raise ValueError(f"Duplicate lifeline ID: {lid!r}")
            role = item.get("role", "participant")
            if role not in VALID_ROLES:
                raise ValueError(f"Unsupported lifeline role: {role!r}")
            seen.add(lid)
            self.id_to_index[lid] = idx
            self.lifelines.append(
                {
                    "id": lid,
                    "name": item["name"],
                    "role": role,
                    "order": idx,
                }
            )
        if not self.lifelines:
            self.lifelines = [{"id": "__process__", "name": "Process", "role": "participant", "order": 0}]
            self.id_to_index = {"__process__": 0}

        self.title = str(document.get("metadata", {}).get("title") or "Interaction")
        self.warnings = list(document.get("metadata", {}).get("warnings", []))

        self.messages: list[dict[str, Any]] = []
        self.activations: list[dict[str, Any]] = []
        self.frames: list[_FrameRecord] = []
        self.refs: list[dict[str, Any]] = []
        self.notes: list[dict[str, Any]] = []

        self._occ_counter = 0
        self._frame_counter = 0
        self._call_token = 0
        self._active_depth: dict[int, int] = {}
        self._max_frame_depth = 0

        # Vertical metrics (outer sd frame starts at y=10, header tab height=26)
        self.sd_top = 10.0
        self.header_top_y = 48.0
        self.header_box_height = 40.0
        self.lifeline_start_y = self.header_top_y + self.header_box_height
        self.cursor_y = self.lifeline_start_y + 26.0

    def _next_occurrence_id(self) -> str:
        self._occ_counter += 1
        return f"occ_{self._occ_counter}"

    def _next_frame_id(self, operator: str) -> str:
        self._frame_counter += 1
        return f"frame_{self._frame_counter}_{operator}"

    def _add_note(self, text: str, *, anchor_id: str | None = None, kind: str = "note") -> None:
        wrap_limit = 34 if anchor_id is not None else 54
        lines = wrap_natural_tokens(text, wrap_limit)
        height = max(30.0, len(lines) * 16.0 + 16.0)
        self.notes.append(
            {
                "kind": kind,
                "anchor_id": anchor_id,
                "lines": lines,
                "y": self.cursor_y,
                "height": height,
            }
        )
        self.cursor_y += height + 14.0

    def _add_ref(self, target: str) -> None:
        lines = wrap_natural_tokens(target, 48)
        height = max(48.0, len(lines) * 16.0 + 34.0)
        self.refs.append(
            {
                "target": target,
                "lines": lines,
                "y": self.cursor_y,
                "height": height,
            }
        )
        self.cursor_y += height + 16.0

    def _add_message(
        self,
        *,
        interaction_id: str,
        caller_id: str | None,
        callee_id: str | None,
        msg_type: str,
        label: str,
        guard: str = "",
        operation: str = "",
        inputs: list[str] | None = None,
        outputs: list[str] | None = None,
        actions: str = "",
        side: str | None = None,
        gate_id: str | None = None,
    ) -> dict[str, Any]:
        occ_id = self._next_occurrence_id()
        lines = wrap_natural_tokens(label, 42)
        label_h = len(lines) * 16.0
        is_self = caller_id is not None and caller_id == callee_id
        arrow_y = self.cursor_y + label_h + 10.0
        record = {
            "occurrence_id": occ_id,
            "interaction_id": interaction_id,
            "order": self._occ_counter,
            "from": caller_id,
            "to": callee_id,
            "type": msg_type,
            "label": label,
            "label_lines": lines,
            "guard": guard,
            "operation": operation,
            "inputs": list(inputs or []),
            "outputs": list(outputs or []),
            "actions": actions,
            "is_self": is_self,
            "side": side,
            "gate_id": gate_id,
            "y": arrow_y,
        }
        self.messages.append(record)
        self.cursor_y = arrow_y + (38.0 if is_self else 24.0)
        return record

    def _close_top_activation(
        self,
        receiver_idx: int,
        calls: dict[int, list[tuple[int, int, float, int]]],
        end_y: float,
    ) -> None:
        pending = calls.get(receiver_idx)
        if not pending:
            return
        _, _, start_y, depth = pending.pop()
        self._active_depth[receiver_idx] = max(0, self._active_depth.get(receiver_idx, 1) - 1)
        self.activations.append(
            {
                "lifeline_id": self.lifelines[receiver_idx]["id"],
                "depth": depth,
                "start_y": start_y,
                "end_y": max(end_y, start_y + 18.0),
            }
        )

    def _visit_interaction(
        self,
        node: dict[str, Any],
        calls: dict[int, list[tuple[int, int, float, int]]],
    ) -> None:
        iid = node["id"]
        if not node["resolved"]:
            self._add_note(f"Unresolved interaction: {iid}", kind="warning")
            return
        if iid not in self.interactions:
            raise ValueError(f"Resolved interaction {iid!r} has no GIT entry")
        entry = self.interactions[iid]
        caller_id = entry["caller"]
        callee_id = entry["callee"]
        if caller_id not in self.id_to_index:
            raise ValueError(f"Interaction {iid!r} references unknown caller lifeline {caller_id!r}")
        if callee_id not in self.id_to_index:
            raise ValueError(f"Interaction {iid!r} references unknown callee lifeline {callee_id!r}")

        caller_idx = self.id_to_index[caller_id]
        callee_idx = self.id_to_index[callee_id]
        nature = entry["nature"]
        meta = self.message_metadata.get(iid, {})
        explicit_type = _normalize_explicit_type(meta["type"]) if "type" in meta else None
        side = meta.get("side")
        gate_id = meta.get("gate_id")

        if side is not None and side not in {"left", "right"}:
            raise ValueError(f"Invalid message side {side!r} for interaction {iid!r}")

        label = str(entry["label"])
        outputs = ", ".join(entry.get("outputs", []))
        if nature == "combined" and outputs:
            if label.endswith(f": {outputs}"):
                label = label.removesuffix(f": {outputs}")
            elif not entry.get("operation"):
                label = f"[{entry['guard']}]" if entry.get("guard") else "call"

        if explicit_type in {"found", "lost"}:
            self._add_message(
                interaction_id=iid,
                caller_id=None if explicit_type == "found" else caller_id,
                callee_id=callee_id if explicit_type == "found" else None,
                msg_type=explicit_type,
                label=label,
                guard=entry.get("guard", ""),
                operation=entry.get("operation", ""),
                inputs=entry.get("inputs", []),
                outputs=entry.get("outputs", []),
                actions=entry.get("actions", ""),
                side=side,
                gate_id=gate_id,
            )
            if entry.get("actions"):
                self._add_note(f"Action: {entry['actions']}", anchor_id=callee_id if explicit_type == "found" else caller_id)
            return

        if nature == "return":
            msg_type = explicit_type or "reply"
            msg = self._add_message(
                interaction_id=iid,
                caller_id=caller_id,
                callee_id=callee_id,
                msg_type=msg_type,
                label=label,
                guard=entry.get("guard", ""),
                operation=entry.get("operation", ""),
                inputs=entry.get("inputs", []),
                outputs=entry.get("outputs", []),
                actions=entry.get("actions", ""),
                gate_id=gate_id,
            )
            pending = calls.get(caller_idx)
            if pending and pending[-1][0] == callee_idx:
                self._close_top_activation(caller_idx, calls, end_y=msg["y"] + 4.0)
        elif nature == "call":
            msg_type = explicit_type or "sync"
            msg = self._add_message(
                interaction_id=iid,
                caller_id=caller_id,
                callee_id=callee_id,
                msg_type=msg_type,
                label=label,
                guard=entry.get("guard", ""),
                operation=entry.get("operation", ""),
                inputs=entry.get("inputs", []),
                outputs=entry.get("outputs", []),
                actions=entry.get("actions", ""),
                gate_id=gate_id,
            )
            if msg_type != "delete":
                depth = self._active_depth.get(callee_idx, 0)
                self._active_depth[callee_idx] = depth + 1
                self._call_token += 1
                calls.setdefault(callee_idx, []).append((caller_idx, self._call_token, msg["y"], depth))
        elif nature == "combined":
            call_type = explicit_type or "sync"
            call_msg = self._add_message(
                interaction_id=iid,
                caller_id=caller_id,
                callee_id=callee_id,
                msg_type=call_type,
                label=label,
                guard=entry.get("guard", ""),
                operation=entry.get("operation", ""),
                inputs=entry.get("inputs", []),
                outputs=[],
                actions=entry.get("actions", ""),
                gate_id=gate_id,
            )
            depth = self._active_depth.get(callee_idx, 0)
            self._active_depth[callee_idx] = depth + 1
            if entry.get("actions"):
                self._add_note(f"Action: {entry['actions']}", anchor_id=callee_id)
            ret_msg = self._add_message(
                interaction_id=iid,
                caller_id=callee_id,
                callee_id=caller_id,
                msg_type="reply",
                label=outputs or "return",
                guard="",
                operation=entry.get("operation", ""),
                inputs=[],
                outputs=entry.get("outputs", []),
                actions="",
            )
            self._active_depth[callee_idx] = max(0, self._active_depth.get(callee_idx, 1) - 1)
            self.activations.append(
                {
                    "lifeline_id": callee_id,
                    "depth": depth,
                    "start_y": call_msg["y"],
                    "end_y": max(ret_msg["y"] + 4.0, call_msg["y"] + 22.0),
                }
            )
            return
        else:
            raise ValueError(f"Unsupported interaction nature: {nature!r}")

        if entry.get("actions"):
            self._add_note(
                f"Action: {entry['actions']}",
                anchor_id=caller_id if nature == "return" else callee_id,
            )

    def _visit_fragment(
        self,
        node: dict[str, Any],
        calls: dict[int, list[tuple[int, int, float, int]]],
        depth: int,
        parent_frame_id: str | None,
    ) -> None:
        kind = node["kind"]
        if kind not in ALL_FRAGMENTS:
            raise ValueError(f"Unsupported combined fragment: {kind!r}")
        operands = node["operands"]
        if not operands:
            raise ValueError(f"Fragment {kind!r} needs at least one operand")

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
        for g in dict.fromkeys(filter(None, [node.get("guard"), operands[0].get("guard")])):
            first_labels.append(f"[{g}]")
        if operands[0].get("label"):
            first_labels.append(str(operands[0]["label"]))

        frame_id = self._next_frame_id(kind)
        frame = _FrameRecord(
            id=frame_id,
            parent_id=parent_frame_id,
            operator=kind,
            header=" ".join(first_labels),
            depth=depth,
            style_kind=kind if kind in {"neg", "critical"} else "default",
            start_y=self.cursor_y,
            covered_lifelines=[ll["id"] for ll in self.lifelines],
        )
        self.frames.append(frame)
        self.cursor_y += 34.0

        for idx, operand in enumerate(operands):
            if idx > 0:
                div_parts: list[str] = []
                if operand.get("guard"):
                    div_parts.append(f"[{operand['guard']}]")
                if operand.get("label"):
                    div_parts.append(str(operand["label"]))
                div_label = " ".join(div_parts)
                div_y = self.cursor_y + 4.0
                frame.dividers.append({"y": div_y, "label": div_label})
                self.cursor_y = div_y + (26.0 if div_label else 16.0)

            local_calls = calls if len(operands) == 1 and kind != "neg" else {}
            incoming = {tok for pending in local_calls.values() for _, tok, _, _ in pending}
            self._visit_node(operand["body"], local_calls, depth + 1, frame_id)
            for rec_idx, pending in local_calls.items():
                while pending and pending[-1][1] not in incoming:
                    self._close_top_activation(rec_idx, local_calls, end_y=self.cursor_y - 6.0)

        frame.end_y = self.cursor_y + 10.0
        self.cursor_y = frame.end_y + 14.0

    def _visit_node(
        self,
        node: dict[str, Any],
        calls: dict[int, list[tuple[int, int, float, int]]],
        depth: int,
        parent_frame_id: str | None,
    ) -> None:
        ntype = node["type"]
        if ntype == "interaction":
            self._visit_interaction(node, calls)
        elif ntype == "sequence":
            framed = bool(node["explicit_frame"] or node["mode"] == "weak")
            if framed:
                self._max_frame_depth = max(self._max_frame_depth, depth + 1)
                is_weak = node["mode"] == "weak"
                op = "seq" if is_weak else "strict"
                frame_id = self._next_frame_id(op)
                frame = _FrameRecord(
                    id=frame_id,
                    parent_id=parent_frame_id,
                    operator=op,
                    header="weak sequencing" if is_weak else "strict sequencing",
                    depth=depth,
                    style_kind=op,
                    start_y=self.cursor_y,
                    covered_lifelines=[ll["id"] for ll in self.lifelines],
                )
                self.frames.append(frame)
                self.cursor_y += 34.0
                for idx, child in enumerate(node["children"]):
                    if idx > 0:
                        div_y = self.cursor_y + 4.0
                        frame.dividers.append({"y": div_y, "label": ""})
                        self.cursor_y = div_y + 14.0
                    self._visit_node(child, calls, depth + 1, frame_id)
                frame.end_y = self.cursor_y + 10.0
                self.cursor_y = frame.end_y + 14.0
            else:
                for child in node["children"]:
                    self._visit_node(child, calls, depth, parent_frame_id)
        elif ntype == "combined_fragment":
            self._visit_fragment(node, calls, depth, parent_frame_id)
        elif ntype == "ref":
            self._add_ref(str(node["target"]))
        elif ntype == "raise":
            self._add_note(f"raise[{node['event']}]", kind="raise")
        elif ntype == "terminal":
            self._add_note(f"{node['kind']} {node['symbol']}", kind="terminal")
        elif ntype == "annotated":
            desc = ", ".join(_node_description(a) for a in node["attributes"])
            self._add_note(desc, kind="annotation")
            self._visit_node(node["body"], calls, depth, parent_frame_id)
        elif ntype == "pseudo":
            self._add_note(_node_description(node), kind="pseudo")
        else:
            raise ValueError(f"Unsupported AST node type: {ntype!r}")

    def build(self) -> dict[str, Any]:
        calls: dict[int, list[tuple[int, int, float, int]]] = {}
        self._visit_node(self.document["ast"], calls, depth=0, parent_frame_id=None)

        unclosed = [
            (tok, rec_idx)
            for rec_idx, pending in calls.items()
            for _, tok, _, _ in pending
        ]
        for _, rec_idx in sorted(unclosed, reverse=True):
            self._close_top_activation(rec_idx, calls, end_y=self.cursor_y)

        lifeline_end_y = self.cursor_y + 20.0
        sd_height = lifeline_end_y + 16.0 - self.sd_top
        total_height = self.sd_top + sd_height + 16.0

        # Horizontal layout with anti-overlap spacing + nested frame margin guarantee
        n = len(self.lifelines)
        box_widths: list[float] = []
        for item in self.lifelines:
            max_w = _text_width(item["name"], 13.5)
            if item["role"] != "participant":
                max_w = max(max_w, _text_width(f"«{item['role']}»", 10.5))
            box_widths.append(max(114.0, max_w + 30.0))

        gaps = [
            max(176.0, (box_widths[i] + box_widths[i + 1]) / 2.0 + 44.0)
            for i in range(n - 1)
        ]
        right_extra = 0.0
        left_extra = 0.0
        for msg in self.messages:
            max_lw = max((_text_width(line, 12.5) for line in msg["label_lines"]), default=40.0)
            if msg["type"] in {"found", "lost"}:
                dist = max(72.0, max_lw + 24.0)
                if msg["type"] == "found" and msg.get("side") != "right":
                    left_extra = max(left_extra, dist + 20.0)
                else:
                    right_extra = max(right_extra, dist + 20.0)
                continue
            ci = self.id_to_index[msg["from"]]
            ti = self.id_to_index[msg["to"]]
            if ci == ti:
                needed_r = 46.0 + max_lw + 28.0
                if ci < n - 1:
                    gaps[ci] = max(gaps[ci], needed_r + box_widths[ci + 1] / 2.0)
                else:
                    right_extra = max(right_extra, needed_r)
            else:
                li, ri = min(ci, ti), max(ci, ti)
                needed_span = max_lw + 56.0
                cur_span = sum(gaps[li:ri])
                if needed_span > cur_span:
                    delta = (needed_span - cur_span) / (ri - li)
                    for k in range(li, ri):
                        gaps[k] += delta

        frame_pad = 24.0 + self._max_frame_depth * 12.0
        left_margin = max(24.0 + frame_pad + box_widths[0] / 2.0, 96.0 + left_extra)
        xs = [left_margin]
        for g in gaps:
            xs.append(xs[-1] + g)

        min_frame_w = 180.0 + self._max_frame_depth * 24.0 + 48.0
        content_right = xs[-1] + max(box_widths[-1] / 2.0, right_extra) + frame_pad + 24.0
        title_w = _text_width(f"sd {self.title}", 14.0) + 84.0
        total_width = max(content_right, min_frame_w + 48.0, title_w, 460.0)

        # Center lifelines if canvas expanded for title or deep frames
        if total_width > content_right + 2.0:
            used_span = (xs[-1] + max(box_widths[-1] / 2.0, right_extra)) - (xs[0] - box_widths[0] / 2.0)
            shift = (total_width - used_span) / 2.0 - (xs[0] - box_widths[0] / 2.0)
            xs = [x + shift for x in xs]

        for idx, item in enumerate(self.lifelines):
            item["center_x"] = round(xs[idx], 2)
            item["box_width"] = round(box_widths[idx], 2)
            item["box_left_x"] = round(xs[idx] - box_widths[idx] / 2.0, 2)

        sd_frame = {
            "id": "sd",
            "x": 10.0,
            "y": self.sd_top,
            "width": round(total_width - 20.0, 2),
            "height": round(sd_height, 2),
            "label": f"sd {self.title}",
        }

        # Compute strictly contained frame bounds (outer -> inner)
        outer_left = sd_frame["x"] + 12.0
        outer_right = sd_frame["x"] + sd_frame["width"] - 12.0
        serialized_frames: list[dict[str, Any]] = []
        frame_bounds_by_id: dict[str, dict[str, float]] = {
            "sd": {
                "x": sd_frame["x"],
                "y": sd_frame["y"],
                "width": sd_frame["width"],
                "height": sd_frame["height"],
            }
        }
        for f in self.frames:
            inset = f.depth * 12.0
            fx = round(outer_left + inset, 2)
            fw = round((outer_right - outer_left) - inset * 2.0, 2)
            fy = round(f.start_y, 2)
            fh = round(max(36.0, f.end_y - f.start_y), 2)
            serialized_frames.append(
                {
                    "id": f.id,
                    "parent_id": f.parent_id,
                    "operator": f.operator,
                    "header": f.header,
                    "depth": f.depth,
                    "style_kind": f.style_kind,
                    "x": fx,
                    "y": fy,
                    "width": fw,
                    "height": fh,
                    "dividers": f.dividers,
                    "covered_lifelines": f.covered_lifelines,
                }
            )
            frame_bounds_by_id[f.id] = {"x": fx, "y": fy, "width": fw, "height": fh}

        # Resolve refs horizontal spans
        for ref in self.refs:
            ref["x"] = round(outer_left + 12.0, 2)
            ref["width"] = round(max(160.0, (outer_right - outer_left) - 24.0), 2)

        # Normalize & validate gates
        serialized_gates: list[dict[str, Any]] = []
        for g in self.input_gates:
            gid = str(g.get("id") or "")
            fid = str(g.get("frame_id") or "sd")
            side = str(g.get("side") or "")
            offset = g.get("offset")
            serialized_gates.append(
                {
                    "id": gid,
                    "frame_id": fid,
                    "side": side,
                    "offset": offset,
                }
            )

        model: dict[str, Any] = {
            "render_model_version": RENDER_MODEL_VERSION,
            "source_schema_version": self.document["schema_version"],
            "title": self.title,
            "canvas": {
                "width": round(total_width, 2),
                "height": round(total_height, 2),
                "header_top_y": self.header_top_y,
                "header_box_height": self.header_box_height,
                "lifeline_start_y": self.lifeline_start_y,
                "lifeline_end_y": round(lifeline_end_y, 2),
            },
            "sd_frame": sd_frame,
            "lifelines": self.lifelines,
            "messages": self.messages,
            "activations": self.activations,
            "frames": serialized_frames,
            "refs": self.refs,
            "notes": self.notes,
            "gates": serialized_gates,
            "warnings": self.warnings,
            "diagnostics": self.diagnostics,
        }
        validate_render_model(model)
        return model


def _is_finite_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def validate_render_model(model: Mapping[str, Any]) -> None:
    """Validate geometry, unique IDs, acyclic frame hierarchy, containment, and gates."""
    if model.get("render_model_version") != RENDER_MODEL_VERSION:
        raise ValueError(f"Unsupported render_model_version: {model.get('render_model_version')!r}")

    canvas = model.get("canvas")
    if not isinstance(canvas, Mapping):
        raise ValueError("Missing canvas geometry")
    for key in ("width", "height"):
        if not _is_finite_number(canvas.get(key)) or canvas[key] <= 0:
            raise ValueError(f"Invalid canvas {key}: {canvas.get(key)!r}")

    lifeline_ids: set[str] = set()
    for ll in model.get("lifelines", []):
        lid = ll.get("id")
        if not lid or lid in lifeline_ids:
            raise ValueError(f"Invalid or duplicate lifeline ID: {lid!r}")
        lifeline_ids.add(lid)
        if not _is_finite_number(ll.get("center_x")) or not _is_finite_number(ll.get("box_width")) or ll["box_width"] <= 0:
            raise ValueError(f"Invalid geometry for lifeline {lid!r}")

    occ_ids: set[str] = set()
    for msg in model.get("messages", []):
        oid = msg.get("occurrence_id")
        if not oid or oid in occ_ids:
            raise ValueError(f"Duplicate or missing occurrence_id: {oid!r}")
        occ_ids.add(oid)
        if msg.get("type") not in VALID_MESSAGE_TYPES:
            raise ValueError(f"Unsupported message type: {msg.get('type')!r}")
        if not _is_finite_number(msg.get("y")):
            raise ValueError(f"Non-finite y coordinate for message {oid!r}")

    frames_by_id: dict[str, Mapping[str, Any]] = {}
    sd = model.get("sd_frame")
    if not isinstance(sd, Mapping):
        raise ValueError("Missing sd_frame geometry")
    frames_by_id["sd"] = sd

    for f in model.get("frames", []):
        fid = f.get("id")
        if not fid or fid in frames_by_id:
            raise ValueError(f"Duplicate or missing frame ID: {fid!r}")
        for k in ("x", "y", "width", "height"):
            if not _is_finite_number(f.get(k)):
                raise ValueError(f"Non-finite {k} on frame {fid!r}")
        if f["width"] <= 0 or f["height"] <= 0:
            raise ValueError(f"Non-positive dimensions on frame {fid!r}")
        frames_by_id[fid] = f

    # Check acyclic parent chain + strict parent-child containment in x and y
    for f in model.get("frames", []):
        fid = f["id"]
        visited = {fid}
        cur_parent = f.get("parent_id")
        while cur_parent is not None:
            if cur_parent in visited:
                raise ValueError(f"Cyclic frame hierarchy detected at {fid!r}")
            if cur_parent not in frames_by_id:
                raise ValueError(f"Frame {fid!r} references unknown parent {cur_parent!r}")
            visited.add(cur_parent)
            cur_parent = frames_by_id[cur_parent].get("parent_id")

        pid = f.get("parent_id")
        if pid is not None:
            parent = frames_by_id[pid]
            if not (
                parent["x"] < f["x"]
                and f["x"] + f["width"] < parent["x"] + parent["width"]
                and parent["y"] < f["y"]
                and f["y"] + f["height"] < parent["y"] + parent["height"]
            ):
                raise ValueError(
                    f"Containment violation: child frame {fid!r} overflows parent {pid!r}"
                )

    gate_ids: set[str] = set()
    for g in model.get("gates", []):
        gid = g.get("id")
        if not gid or gid in gate_ids:
            raise ValueError(f"Duplicate or missing gate ID: {gid!r}")
        gate_ids.add(gid)
        if g.get("frame_id") not in frames_by_id:
            raise ValueError(f"Gate {gid!r} references unknown frame {g.get('frame_id')!r}")
        if g.get("side") not in VALID_GATE_SIDES:
            raise ValueError(f"Invalid gate side {g.get('side')!r} on gate {gid!r}")
        off = g.get("offset")
        if not _is_finite_number(off) or off < 0.0 or off > 1.0:
            raise ValueError(f"Invalid gate offset {off!r} on gate {gid!r}; expected [0, 1]")


def adapt_document(
    document: dict[str, Any],
    *,
    message_metadata: Mapping[str, Mapping[str, Any]] | None = None,
    gates: list[Mapping[str, Any]] | None = None,
) -> dict[str, Any]:
    """Convert Group B schema v1.0 AST JSON into a validated A+C render model."""
    return _RenderModelBuilder(
        document,
        message_metadata=message_metadata,
        gates=gates,
    ).build()


def main(argv: list[str] | None = None) -> int:
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("input", type=Path, help="Group B schema v1.0 AST JSON file")
    cli.add_argument("-o", "--output", type=Path, default=None, help="Output render model JSON file")
    args = cli.parse_args(argv)
    try:
        doc = json.loads(args.input.read_text(encoding="utf-8-sig"))
        model = adapt_document(doc)
        text = json.dumps(model, ensure_ascii=False, indent=2) + "\n"
        if args.output is not None:
            args.output.parent.mkdir(parents=True, exist_ok=True)
            args.output.write_text(text, encoding="utf-8")
        else:
            print(text, end="")
        return 0
    except (OSError, ValueError, KeyError, TypeError) as err:
        print(f"integrated_adapter: {err}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
