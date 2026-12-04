# Process algebra to UML sequence diagram

## Purpose
This browser application renders the sequence-diagram subset of the supplied process algebra as a static, black-on-white SVG diagram. It separates parsing, the abstract syntax tree (AST), diagram geometry and SVG rendering. It is not an editor, an ITG generator, or a behavioral simulator.

## Run and submit
1. Extract the ZIP, keeping all files together. Open `index.html` in Chrome, Edge or Firefox. Alternatively open the self-contained `sequence-renderer.html` at the top of the package. No runtime installation or network access is required.
2. Select any of the three examples. The first is an authenticated orders API with database retry. The second models an export worker lifecycle to demonstrate message types. The third is a software-operation notation fixture for combined fragments (not one executable business workflow).
3. Edit the algebra and JSON metadata as needed, then select Render diagram. Export SVG saves the vector diagram. The PNG files are full-size browser screenshots of the exported SVGs, rendered independently of the scrollable application preview.
4. Submit the ZIP, or submit the source files (index.html, renderer.js, examples.js), README.md, test-results.txt and the three SVGs if individual files are required. Add student names/course details according to your actual submission instructions.

## Technical demonstration: authenticated orders API
The main diagram models a read-only `GET /api/orders` endpoint. A WebClient sends a bearer JWT to an API Gateway, which asks the Auth Service for a validation result and authenticated subject. Invalid credentials return `401 Unauthorized` without calling the controller or database. Valid credentials cause the gateway to invoke the OrderController. The controller initializes the attempt counter and issues a parameterized PostgreSQL query scoped to the authenticated subject (`$1`). The selected fields are `id,status`.

The bounded `loop(1,3)` models at least one and at most three query attempts. `updateRetryState(result)` is an abstract self-call that increments `attempt`, records `queryOk`, and sets `retryable` only for transient database failures. The loop terminates on success, a nonretryable result, or the attempt limit. The example assumes failure outcomes in this scenario are database availability failures; it is not a universal mapping of SQL errors to HTTP status codes. A nested `alt` returns `200 OK` with the orders or `503 Service Unavailable` when no query succeeds. `>>` explicitly places response selection after the retry loop. The return payload labels are symbolic JSON-like schemas rather than literal JSON documents. No real network requests, credentials or SQL execution occur in this renderer. Execution bars highlight supplied processing intervals, not a full inference of request lifetimes.

The second example illustrates a synchronous export API that creates a temporary worker, invokes it asynchronously, receives a completion signal, destroys the worker and returns `201 Created`. Found/lost messages illustrate external input and telemetry whose other endpoints are outside the modeled interaction. The third example is intentionally a notation test fixture, using `listJobs`, `fetchJobs`, and `JobsLoaded` as example operations; negative and asserted fragments are not interpreted or executed.

The supplied main algebra is:
```text
 i1 . i2 . i3 . (
   (i4 . i5 . (
     (loop(1,3)[attempt < 3 && retryable]: i6 . i7 . i8 . C)
     >> ((i9 . i10 . C) alt [queryOk, else] (i11 . i12 . C))
   )) alt [tokenValid, else] (i13 . C)
 )
```
The complete interaction mapping and coordinates are in `examples.js`. Open the application and choose Authenticated orders API to inspect or export it. The metadata is still provisional; no automatic lifeline arrangement was added.

## Input interface (provisional, to coordinate with other groups)
Example expression: `i1 . ((i2 . C) alt [valid, else] (i3 . C))`

Example metadata:
```json
{
  "title": "Validation",
  "participants": [
    {"id":"a","label":"client : Client","x":160},
    {"id":"b","label":"api : Server","x":475}
  ],
  "interactions": {
    "i1":{"from":"a","to":"b","type":"sync","label":"validate()"},
    "i2":{"from":"b","to":"a","type":"reply","label":"success"},
    "i3":{"from":"b","to":"a","type":"reply","label":"error"}
  }
}
```
The algebra supplies interaction identifiers, grouping, and ordering relationships; the metadata supplies actual participants, labels and message sorts. Participant `x` positions are supplied, not optimized. The renderer stacks rows and frames vertically with fixed spacing; it does not move lifelines for aesthetic optimization. Long labels or overlapping participant headers can require different supplied coordinates. Preview retains natural SVG size and scrolls instead of shrinking labels on a narrow screen.

Message `type` values: `sync` (solid filled arrowhead), `async` and `signal` (solid open arrowhead), `reply` (dashed open arrowhead), `create` (dashed open arrow to a newly created header), `delete` (solid filled arrow to destruction X), `found` (null sender; filled circle at origin), `lost` (null receiver; filled circle at destination). `from` equal to `to` produces a self-message. Found/lost messages optionally accept `side: "left"` or `side: "right"`; defaults are found-left and lost-right. Creation and destruction rows determine the drawn lifeline extent; this implementation supports a single lifetime per participant. A combined call-and-return from a GIT adapter should be supplied as separate message occurrences.

Optional metadata:
- `activations`: array of `{participant,start,end,depth}`; start/end are 1-based displayed message indices, inclusive, depth is a nonnegative integer. Activation bars are not inferred from calls. Nested self-call activations start at the receiving end of the self-message.
- `references`: object keyed by reference name, e.g. `{"Audit":{"participants":["a","b"],"label":"Audit interaction"}}`. Participant IDs specify the ref span.
- `fragmentSpans`: optional array in AST preorder of rendered combined fragments; an element `{x,right}` overrides the default frame bounds. Null entries use defaults. Supply correct nested bounds and covered lifelines when scope matters (especially critical). The renderer rejects frames that exclude their messages or contain a child frame extending outside them. The default frames span all participants with small nesting insets.
- `notes`: array of `{x,y,text}` (newlines allowed). Draws folded-corner notes at supplied coordinates.
- `constraints`: array of `{x,y,text}`. Draws brace-delimited text over a white background at supplied coordinates to prevent lifeline strokes running through the letters.

## Grammar coverage
- `i . s` and `i strict s`: ordered interaction followed by continuation. The normal dot form uses the plain message-row presentation shown in the assignment. Explicit `strict` prefixes generate strict combined fragments when there are multiple drawable operands. Set top-level `strictDots: true` to make dot sequencing explicit with strict frames too; otherwise vertical placement alone does not assert global UML strict ordering across disjoint lifelines.
- `i seq i ... . s`: weak-sequencing frame with message operands.
- `s >> s ...`: strict combined fragment; `s alt s ...`: alternatives; `s par s ...`: parallel fragment. Use parentheses when mixing different chain operators. Optional `alt [cond, cond]` applies guards to the first two operands. Later operands have implicit guards unless the grammar is extended.
- `(opt[cond]: expr)`, `(break[cond]: expr)`, `(assert[cond]: expr)`, `(neg: expr)`, `(critical: expr)`, `(ignore[i,...]: expr)`, `(consider[i,...]: expr)`, `(loop: expr)`, `(loop(max): expr)`, `(loop(min,max)[cond]: expr)` and the other optional loop combinations. `*` is accepted as an unbounded maximum. The supplied grammar calls the single argument a maximum, whereas standard UML single-bound notation means an exact count; the renderer therefore writes `loop(0,max)` for a single maximum (provisional default minimum zero; confirm with the instructor). Conditions are displayed, not evaluated. Filter lists resolve interaction IDs to supplied `operation` names or message labels; missing definitions are rejected.
- `ref A`: interaction-use frame, not recursive unfolding.
- `0`, `◉`, `C`, `©`: no independent standard message glyph; stop drawing that syntactic operand. This does not equate their behavioral semantics or implement continuation resolution.
- Parenthesized expressions are accepted. State-machine and activity-diagram constructs are deliberately excluded. `SDattrib`, `cond`, `i`, `A`, `min`, and `max` are not completely defined in the supplied grammar. This implementation uses identifier tokens for `i` and `A`, opaque nonempty guard strings, and numeric loop bounds. No undefined SD attribute syntax is invented.

## Design and testing
`parse()` recursively constructs an AST. `render()` walks the tree, collects message occurrences and fragment bounds, validates basic metadata, and emits SVG primitives (paths, rectangles, text, filled circles). All text is inserted using textContent, rather than interpolated into markup. Drawing uses a white background and black strokes/text with consistent line widths. The SVG is a static drawing, with no draggable controls or semantic editing.

Test procedure: run `node --check renderer.js` and `node --check examples.js`; run `python test_renderer.py` with Python Playwright, Pillow and Chromium installed (the test script uses `/usr/bin/chromium`; adjust the executable path on another machine). The browser harness inlines the exact source scripts because the test environment blocks local-file navigation. It exercises three sample renders, valid and invalid expressions, selected SVG features and the export button. See test-results.txt. Three exported screenshots are included for inspection. Passing these tests is not a proof of full UML conformance or zero defects for all possible inputs.

## Scope and limitations
The renderer displays supplied ordering/grouping; it does not compute weak-sequencing traces, check guards, resolve process continuations, simulate `par`, validate formal behavioral consistency, or generate an ITG. Metadata is a proposed adapter contract rather than the teacher's finalized GIT schema. Advanced UML notation not represented in the supplied grammar/metadata (e.g. gates, arbitrary occurrence specifications, general ordering arrows, time/duration constraints as specialized glyphs, continuation symbols with names) is outside this version. The renderer does not automatically prevent every possible overlap or validate every UML semantic rule; note positions and frame spans must be provided sensibly. Cross-group integration and local-machine file opening should be verified by the students. Source comments and the examples explain how to extend the implementation.

## Notation references
- OMG UML 2.5.1: https://www.omg.org/spec/UML/2.5.1
- UML sequence diagram notation reference: https://www.uml-diagrams.org/sequence-diagrams-reference.html
- IBM, Messages in UML diagrams: https://www.ibm.com/docs/en/dma?topic=diagrams-messages-in-uml
