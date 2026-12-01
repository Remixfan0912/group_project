
# Part D - Combined Fragments and Interaction Frames

## Overview

Part D implements SVG rendering for UML sequence diagram
combined fragments and interaction frames using JavaScript.

All layout coordinates are provided externally.
Automatic layout is not included.

## Implemented Features

- 12 combined fragment operators:
  alt, par, loop, opt, break, critical,
  neg, assert, ignore, consider, strict, seq
- Nested combined fragments
- Operand separators
- Guard conditions
- Interaction references (ref)
- Sequence diagram frames (sd)
- Gate position calculation
- Input validation
- Circular reference detection
- Duplicate fragment ID detection

## Source Files

- src/fragments.js
- src/frames.js
- src/validation.js

## Public API

| Function | Description |
|---|---|
| drawFragment(svg, fragment, geometry) | Draw a combined fragment |
| drawNestedFragment(svg, fragment, layouts) | Draw nested fragments |
| drawReference(svg, reference, geometry) | Draw a reference frame |
| drawDiagramFrame(svg, title, geometry) | Draw the outer diagram frame |
| getGatePosition(geometry, gate) | Calculate gate coordinates |

## Testing

Open the following files using VS Code Live Server:

- tests/test-fragments.html
- tests/test-frames.html
- tests/test-advanced.html
- tests/test-validation.html
- tests/test-gates.html
- tests/test-demo.html
- tests/test-review.html

## Test Results

- Regression tests passed: 34
- Regression tests failed: 0
- Regression test success rate: 100%
- Test pages verified: 7/7

## Integration Notes

- All coordinates are externally supplied.
- Nested fragments use absolute SVG coordinates.
- Combined fragment backgrounds are transparent.
- Interaction reference backgrounds are white.
- Gate coordinates can be used by the message renderer.
- Demo lifelines and messages are for testing only.

## Known Limitations

- Shared SVG helper integration is pending.
- Full UML semantic validation is not included.
- Gate names and message matching require team integration.
- Final shared data interfaces require team agreement.

## Development Status

Independent implementation: Completed.
Local regression testing: Passed.
Team integration: Pending.
