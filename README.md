# UML-Sequence-Renderer

A browser-based UML Sequence Diagram Renderer that converts Process Algebra expressions into structured diagram models and renders UML sequence diagrams using SVG.

## 1. Project Overview

This project focuses on the static rendering of UML sequence diagrams based on Process Algebra expressions, interaction metadata, and externally provided layout coordinates.

The system separates syntax parsing, diagram model generation, layout information, and graphical rendering into independent modules.

The integrated web interface supports both basic diagram samples and full UML sequence diagram rendering using exported JSON model data and layout coordinates.

## 2. System Architecture

```text
Process Algebra Expression
          |
      Tokenizer
          |
        Parser
          |
Abstract Syntax Tree (AST)
          |
Diagram Model Builder <--- Interaction Metadata
          |
     Diagram Model
          |
      Validation
          |
      JSON Export
          |
 JavaScript Renderer <--- External Layout Data
          |
      SVG Diagram
          |
      Web Browser
```

### Browser Rendering Architecture

```text
             index.html
                 |
              main.js
                 |
       sequenceRenderer.js
                 |
     +-----------+-----------+
     |           |           |
layoutAdapter  Basic     fragmentAdapter
     |         Graphics      |
  Messages    Lifelines    Fragments
              Activations  References
              Participants Frames
     |           |           |
     +-----------+-----------+
                 |
          SVG Sequence Diagram
```

The Java parser and browser renderer currently operate as separate components connected through JSON files.

## 3. Technologies

- Java: Tokenization, parsing, AST construction, diagram model generation, validation, and JSON export.
- JavaScript: SVG rendering, data adapters, and system integration.
- HTML and CSS: Browser-based user interface and presentation.
- SVG: Coordinate-driven vector graphics.
- JSON: Data exchange between modules.
- Node.js: JavaScript testing.
- Git and GitHub: Version control and team collaboration.

## 4. Supported Features

### Process Algebra Processing

- Tokenization
- Recursive descent parsing
- Abstract Syntax Tree construction
- Nested expressions
- Guard conditions
- Interaction references
- Syntax error detection
- Diagram model generation
- Interaction metadata integration
- Model validation
- JSON export

### Message Rendering

- Synchronous messages
- Asynchronous messages
- Reply messages
- Create messages
- Delete messages
- Found messages
- Lost messages
- Self messages

### Basic Diagram Elements

- Participant headers
- Dashed lifelines
- Activation bars
- Nested activations
- SVG layer management
- Coordinate-driven rendering

### Combined Fragments

- alt
- par
- loop
- opt
- break
- critical
- neg
- assert
- ignore
- consider
- strict
- seq

Additional supported features include:

- Nested combined fragments
- Operand separators
- Guard labels
- Interaction references
- Sequence diagram frames
- Interaction gates

### Web Interface

- Basic diagram sample selection
- Nested activation samples
- Full sequence diagram rendering
- Switching between basic and full diagrams
- JSON model and layout loading
- SVG diagram preview
- Rendering result statistics
- Error reporting
- Scrollable diagram preview

## 5. Project Structure

```text
UML-Sequence-Renderer/
├── src/
│   ├── parser/
│   ├── sequenceRenderer.js
│   ├── layoutAdapter.js
│   └── fragmentAdapter.js
├── tests/
├── basicGraphics.js
├── basicGraphics.test.js
├── demo-arrows.html
├── demo-lifecycle.html
├── demo-fragments-test.html
├── demo-integration.html
├── index.html
├── main.js
├── style.css
├── layout-sample.json
├── layout-message-types.json
├── layout-activation-reference.json
├── layout-strict-seq.json
├── INTERFACE.md
├── MEMBER_C.md
├── PART-D.md
├── README.md
└── .gitignore
```

The structure above highlights the main project files and integration modules.

### Main Integration Files

| File | Responsibility |
|---|---|
| index.html | Main browser interface |
| main.js | JSON loading and full diagram rendering control |
| style.css | Web interface styling |
| basicGraphics.js | SVG primitives, participants, lifelines, and activations |
| sequenceRenderer.js | Central rendering integration |
| layoutAdapter.js | Message rendering integration |
| fragmentAdapter.js | Combined fragment and frame integration |
| INTERFACE.md | Data structures and interface specification |

## 6. How to Run

### Requirements

- Java Development Kit (JDK)
- Node.js
- Visual Studio Code
- Live Server extension
- Modern web browser

### Compile Java Source Files

From the project root directory:

```bash
cd src/parser
javac -encoding UTF-8 *.java
```

### Run Java Tests

From the `src/parser` directory:

```bash
java Main
java ParserTest
java ExpressionTest
java FragmentTest
java AdvancedParserTest
java DiagramModelBuilderTest
java JsonExporterTest
```

The JSON exporter test generates diagram model JSON data for browser integration testing.

### Run the JavaScript Basic Graphics Tests

From the project root directory:

```bash
node --test basicGraphics.test.js
```

### Open the Main Web Interface

1. Open the project folder in Visual Studio Code.
2. Open `index.html`.
3. Start Live Server.
4. Open the main web interface in the browser.

The main interface provides two rendering options.

#### Render Sample

Select one of the available basic samples:

- Client, server, and database
- Nested service activations

Click `Render sample` to display the selected sample.

#### Render Full Diagram

Click `Render full diagram` to render the integrated UML sequence diagram.

The full diagram renderer currently loads:

```text
src/parser/diagram-output.json
layout-sample.json
```

Ensure that the exported diagram model JSON file exists and matches the corresponding layout data before rendering.

The browser displays the generated SVG diagram and reports the number of rendered lifelines, messages, activations, fragments, and interaction references.

Live Process Algebra input is currently reserved for future parser integration.

### Open the Integration Demo

1. Open `demo-integration.html` in Visual Studio Code.
2. Start Live Server.
3. View the generated sequence diagram in the browser.
4. Check the rendering status.

The integration demo loads diagram model JSON and layout JSON files and renders the corresponding SVG diagram.

## 7. Browser Test Pages

| Test Page | Purpose |
|---|---|
| index.html | Main web interface and full renderer integration |
| demo-arrows.html | Message arrow rendering |
| demo-lifecycle.html | Object lifecycle rendering |
| demo-fragments-test.html | Fragment integration |
| demo-integration.html | Complete sequence diagram integration |
| tests/test-fragments.html | Nested combined fragments |
| tests/test-frames.html | Diagram and reference frames |
| tests/test-advanced.html | Advanced combined fragments |
| tests/test-gates.html | Interaction gate positions |
| tests/test-validation.html | Input validation |
| tests/test-demo.html | Part D integration demonstration |
| tests/test-review.html | Part D regression testing |

These pages allow individual rendering modules and integrated features to be tested independently.

## 8. Testing Results

### Recorded Automated Test Results

| Test | Passed | Failed |
|---|---:|---:|
| Tokenizer | 25 | 0 |
| Advanced Parser | 36 | 0 |
| Diagram Model Builder | 45 | 0 |
| JSON Exporter | 35 | 0 |
| Basic Graphics | 7 | 0 |
| Interaction Gates | 4 | 0 |
| Part D Validation | 12 | 0 |
| Part D Regression | 34 | 0 |
| Total Recorded Tests | 198 | 0 |

Browser integration demonstrations have also been performed for message rendering, object lifecycle rendering, nested fragments, interaction references, strict sequencing, and weak sequencing.

### Main Web Interface Integration Tests

| Test | Result |
|---|---|
| Basic sample rendering | PASS |
| Nested activation rendering | PASS |
| Full sequence diagram rendering | PASS |
| Rendering mode switching | PASS |
| JSON model and layout loading | PASS |
| JavaScript module loading | PASS |
| Browser console check | PASS |
| Part C post-integration regression | 7/7 passed |
| Part D post-integration regression | 34/34 passed |
| Integration demo regression | PASS |

The main web interface has been successfully integrated with the complete sequence diagram renderer using exported JSON model data and sample layout coordinates.

These results represent recorded development and integration tests rather than a final system acceptance report.

## 9. Team Responsibilities

| Member | Responsibility |
|---|---|
| A | Process Algebra parsing, AST construction, diagram model generation, metadata integration, JSON export, and system integration |
| B | Message arrows and object lifecycle rendering |
| C | Basic SVG graphics, participants, lifelines, activations, and browser presentation |
| D | Combined fragments, guards, interaction references, diagram frames, and interaction gates |

The rendering modules are developed independently and connected through shared data structures and integration interfaces.

## 10. Interface Specification

See [INTERFACE.md](INTERFACE.md) for the complete interface specification.

The interface documentation describes:

- Diagram model structure
- Interaction metadata
- Message data
- Lifeline data
- Activation data
- Combined fragment data
- Interaction reference data
- Layout coordinates
- Rendering interfaces
- Integration requirements
- Current integration status

The renderer consumes diagram model data and externally supplied layout coordinates.

The separation between semantic model data and graphical layout data allows the rendering module to operate independently of automatic layout algorithms.

## 11. Current Status

### Completed

- Process Algebra tokenization
- Recursive descent parsing
- Abstract Syntax Tree generation
- Diagram model generation
- Interaction metadata integration
- Model validation
- JSON export
- Message rendering
- Object lifecycle rendering
- Basic SVG graphics
- Participant and lifeline rendering
- Activation and nested activation rendering
- Combined fragment rendering
- Nested combined fragment rendering
- Interaction reference rendering
- Sequence diagram frame rendering
- Interaction gate rendering
- Part A, B, C, and D integration
- Sample layout integration
- Browser integration demonstrations
- Main web interface integration
- Full sequence diagram rendering through index.html
- JSON loading through main.js
- Basic and full diagram rendering mode switching
- JavaScript module loading consolidation
- Post-integration regression testing
- Browser console error checks

### Remaining Work

- Confirm the final external layout format.
- Integrate with the external layout module.
- Verify compatibility with externally supplied layout data.
- Connect live Process Algebra input to the Java parser, if required.
- Complete final full-system regression testing with external layout data.
- Complete team review and interface confirmation.
- Complete final acceptance testing.

The current version provides an integrated static UML sequence diagram rendering system using exported diagram models and sample layout coordinates.

## 12. Project Scope and Limitations

The renderer focuses on static UML sequence diagram visualization.

### Within Scope

- Process Algebra processing
- Diagram model construction
- Interaction metadata processing
- JSON-based data exchange
- Coordinate-driven SVG rendering
- UML sequence diagram graphical elements
- Combined fragments and nested structures
- Browser-based diagram presentation
- Rendering module integration
- Validation and error reporting

### Outside Scope

- Automatic diagram layout
- Interactive diagram editing
- Drag-and-drop positioning
- ITG generation
- State machine diagram rendering
- Activity diagram rendering

### Current Limitations

- Layout coordinates must be supplied externally.
- The current integration uses sample layout data.
- The final external layout interface has not yet been confirmed.
- The Java parser currently operates separately from the browser interface.
- Live Process Algebra input is not yet connected to the Java parser.
- Final system acceptance testing remains pending.

Automatic layout calculation is outside the scope of the rendering module.

## 13. License

License information has not yet been specified.