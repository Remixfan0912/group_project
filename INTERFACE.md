# UML Sequence Renderer - Interface Specification

Version: 0.1 (Draft)

## 1. System Pipeline

Process Algebra
-> Tokenizer
-> Parser
-> AST
-> Diagram Model + Metadata
-> JSON
-> Layout Adapter
-> SVG Renderer

## 2. Diagram Model JSON

Top-level fields:

| Field | Type | Description |
|---|---|---|
| id | String | Diagram ID |
| name | String | Diagram name |
| lifelines | Array | Participant definitions |
| messages | Array | Message occurrences |
| fragments | Array | Combined fragments |
| references | Array | Interaction references |
| activations | Array | Execution specifications |
| rootElementIds | Array | Ordered root elements |
| sourceAST | Object | Original syntax tree |

## 3. Lifeline

```json
{
    "id": "L1",
    "name": "user",
    "classifier": "User",
    "displayName": "user : User"
}
```

## 4. Message

```json
{
    "id": "M1",
    "interactionId": "i1",
    "senderId": "L1",
    "receiverId": "L2",
    "label": "login()",
    "type": "SYNCHRONOUS",
    "selfMessage": false
}
```

Supported message types:

| JSON Type | Renderer Type |
|---|---|
| SYNCHRONOUS | synchronous |
| ASYNCHRONOUS | asynchronous |
| REPLY | reply |
| CREATE | create |
| DELETE | destroy |
| FOUND | found |
| LOST | lost |

Self messages are identified by selfMessage.

The current adapter supports synchronous self messages.

FOUND messages have a null senderId.

LOST messages have a null receiverId.

Each message occurrence has a unique ID.

An interactionId may appear multiple times.

## 5. Combined Fragment

```json
{
    "id": "F1",
    "type": "LOOP",
    "label": "loop",
    "attributes": {
        "min": "1",
        "max": "5",
        "guard": "x > 0"
    },
    "operands": [
        {
            "id": "O1",
            "guard": "x > 0",
            "elementIds": ["M1", "F2"]
        }
    ]
}
```

Supported fragment types in the model:

- ALT
- PAR
- LOOP
- OPT
- BREAK
- NEG
- CRITICAL
- ASSERT
- IGNORE
- CONSIDER
- STRICT
- SEQ

STRICT and SEQ frame generation is pending.

Nested fragments are represented by element IDs.

Operand order must be preserved.

## 6. Interaction Reference

```json
{
    "id": "R1",
    "name": "Login"
}
```

## 7. Activation

```json
{
    "id": "A1",
    "lifelineId": "L2",
    "startMessageId": "M1",
    "endMessageId": "M2"
}
```

Activation metadata must be supplied explicitly.

The current model does not support independent
execution occurrence endpoints.

## 8. Layout Data

Layout coordinates are supplied externally.

All coordinates use SVG user units.

The origin is the top-left corner.

X increases to the right.
Y increases downward.

```json
{
    "canvas": {
        "width": 800,
        "height": 500
    },
    "lifelines": {
        "L1": {
            "x": 160,
            "y": 24,
            "width": 110,
            "height": 36,
            "endY": 470
        }
    },
    "messages": {
        "M1": {
            "fromX": 160,
            "toX": 455,
            "y": 125
        }
    },
    "fragments": {},
    "operands": {},
    "references": {},
    "activations": {}
}
```

Lifeline x represents its horizontal center.

Message coordinates represent drawing endpoints.

Optional message layout fields:

- labelX
- side

CREATE messages require targetHeaderWidth.

FOUND and LOST messages require both drawing
endpoint coordinates.

## 9. Proposed Additional Layout Fields

The following fields are proposed and have not
yet been integrated with the renderer.

### Fragment

```json
{
    "x": 80,
    "y": 180,
    "width": 600,
    "height": 250
}
```

### Operand

```json
{
    "y": 210,
    "height": 100
}
```

### Reference

```json
{
    "x": 80,
    "y": 200,
    "width": 500,
    "height": 80
}
```

### Activation

```json
{
    "x": 449,
    "y": 125,
    "width": 12,
    "height": 235
}
```

## 10. Validation Rules

- Message and fragment IDs must be unique.
- Interaction reference IDs must not conflict
  with message or fragment IDs.
- Lifeline references must exist.
- Element references must exist.
- Each element occurrence must appear once.
- Circular fragment references are prohibited.
- ALT and PAR require at least two operands.
- Activation message references must exist.
- Operand IDs must be unique.

## 11. Team Responsibilities

### Part A

- Tokenizer
- Parser
- AST
- Diagram Model
- Metadata Integration
- JSON Export
- Interface Integration
- Model Validation

### Part B

- Message arrows
- Message types
- Self messages
- Creation and destruction graphics

### Part C

- Lifelines
- Activations
- Basic SVG graphics
- Browser presentation

### Part D

- Combined fragments
- Guards
- Nested frames
- Interaction references
- Diagram frames

## 12. Current Limitations

- No automatic layout generation.
- No interactive diagram editing.
- Metadata is currently constructed in Java.
- Activation metadata is not automatically
  populated by the builder.
- Full UML semantic validation is pending.
- STRICT, SEQ, CHAIN and GROUP semantics
  are retained in sourceAST.
- Full layout validation is pending.
- Final shared interface requires team approval.

## 13. Integration Status

Completed:

- Process Algebra parsing
- AST generation
- Diagram Model generation
- Metadata registry
- JSON export
- Model validation
- Basic JavaScript message adapter
- Browser message rendering test

Pending:

- Final external layout format
- Part C renderer integration
- Part D renderer integration
- Full system testing