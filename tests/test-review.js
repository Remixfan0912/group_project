
import {
    drawFragment,
    drawNestedFragment
} from "../src/fragments.js";

import {
    drawReference,
    drawDiagramFrame,
    getGatePosition
} from "../src/frames.js";

import {
    validateGeometry,
    validateFragment,
    validateReference,
    validateDiagramFrame
} from "../src/validation.js";

const svg = document.querySelector("#diagram");
const results = document.querySelector("#results");

let passed = 0;
let failed = 0;

// Assertion helper
function assert(condition) {

    if (!condition) {
        throw new Error("Assertion failed");
    }
}

// Check expected exceptions
function throws(fn, message) {

    try {
        fn();
    } catch (error) {
        assert(error.message.includes(message));
        return;
    }

    throw new Error("Expected an exception");
}

// General test function
function test(name, fn) {

    try {

        svg.replaceChildren();

        fn();

        passed++;

        results.textContent += `PASS: ${name}\n`;

    } catch (error) {

        failed++;

        results.textContent +=
            `FAIL: ${name}: ${error.message}\n`;
    }
}

const g = {
    x: 30,
    y: 30,
    width: 340,
    height: 180
};

// Test all 12 combined fragment operators
const operators = [
    "alt", "par", "loop", "opt",
    "break", "critical", "neg", "assert",
    "ignore", "consider", "strict", "seq"
];

for (const operator of operators) {

    test(`Render ${operator}`, () => {

        const multi = [
            "alt", "par", "strict", "seq"
        ].includes(operator);

        const list = [
            "ignore", "consider"
        ].includes(operator);

        const fragment = {
            operator,
            operands: multi ? [{}, {}] : [{}]
        };

        if (list) {
            fragment.messages = ["heartbeat", "log"];
        }

        const group = drawFragment(svg, fragment, {
            ...g,
            dividers: multi ? [120] : [],
            messageList: { x: 45, y: 80 }
        });

        assert(
            group.querySelector("rect") &&
            group.querySelector("path")
        );

        assert(
            group.querySelectorAll("line").length ===
            (multi ? 1 : 0)
        );

        if (list) {
            assert(
                group.textContent.includes(
                    "{heartbeat, log}"
                )
            );
        }
    });
}

// Test guard rendering
test("Guard rendering", () => {

    const group = drawFragment(svg, {
        operator: "opt",
        operands: [{ guard: "valid" }]
    }, {
        ...g,
        guards: [{ x: 45, y: 80 }]
    });

    assert(group.textContent.includes("[valid]"));
});

// Test nested message list
test("Nested ignore appears once", () => {

    const fragment = {
        id: "a",
        operator: "loop",
        operands: [{
            children: [{
                id: "b",
                type: "fragment",
                operator: "ignore",
                messages: ["log"],
                operands: [{}]
            }]
        }]
    };

    const group = drawNestedFragment(svg, fragment, {
        a: g,
        b: {
            x: 50,
            y: 65,
            width: 280,
            height: 120,
            messageList: { x: 65, y: 110 }
        }
    });

    assert(group.querySelectorAll("g").length === 1);

    assert(
        group.textContent.split("{log}").length === 2
    );
});

// Test circular references
test("Cycle rejected and SVG cleaned", () => {

    const fragment = {
        id: "a",
        type: "fragment",
        operator: "loop",
        operands: []
    };

    fragment.operands.push({
        children: [fragment]
    });

    throws(
        () => drawNestedFragment(svg, fragment, { a: g }),
        "Circular"
    );

    assert(!svg.children.length);
});

// Test missing layout
test("Missing layout rejected", () => {

    throws(
        () => drawNestedFragment(svg, {
            id: "a",
            operator: "loop"
        }, {}),
        "Missing layout"
    );
});

// Test reference frame
test("Reference frame", () => {

    const group = drawReference(svg, {
        label: "Authentication"
    }, g);

    assert(
        group.textContent.includes("Authentication")
    );
});

// Test sequence diagram frame
test("Diagram frame", () => {

    const group = drawDiagramFrame(
        svg,
        "Login System",
        g
    );

    assert(
        group.textContent.includes("sd Login System")
    );
});

// Test all gate sides
const gateTests = [
    ["left", 30, 120],
    ["right", 370, 120],
    ["top", 200, 30],
    ["bottom", 200, 210]
];

for (const [side, x, y] of gateTests) {

    test(`Gate ${side}`, () => {

        const position = getGatePosition(g, {
            side,
            offset: 0.5
        });

        assert(
            position.x === x &&
            position.y === y
        );
    });
}

// Test invalid gate geometry
test("Invalid gate geometry", () => {

    throws(
        () => getGatePosition({
            ...g,
            width: -1
        }, {
            side: "left",
            offset: 0.5
        }),
        "Width"
    );
});

// Test invalid gate offset
test("Invalid gate offset", () => {

    throws(
        () => getGatePosition(g, {
            side: "left",
            offset: 2
        }),
        "offset"
    );
});

// Test invalid gate side
test("Invalid gate side", () => {

    throws(
        () => getGatePosition(g, {
            side: "wrong",
            offset: 0.5
        }),
        "side"
    );
});

// Test invalid operator
test("Invalid operator", () => {

    throws(
        () => validateFragment({
            operator: "unknown"
        }, g),
        "Unsupported"
    );
});

// Test invalid geometry
test("Invalid geometry", () => {

    throws(
        () => validateGeometry({
            ...g,
            height: 0
        }),
        "Height"
    );
});

// Test invalid divider
test("Invalid divider", () => {

    throws(
        () => validateFragment({
            operator: "alt",
            operands: [{}, {}]
        }, {
            ...g,
            dividers: [999]
        }),
        "divider"
    );
});

// Test missing guard coordinates
test("Missing guard coordinates", () => {

    throws(
        () => validateFragment({
            operator: "opt",
            operands: [{ guard: "valid" }]
        }, g),
        "position"
    );
});

// Test missing message list
test("Missing message list", () => {

    throws(
        () => validateFragment({
            operator: "ignore"
        }, g),
        "message list"
    );
});

// Test invalid operand count
test("Invalid single operator operands", () => {

    throws(
        () => validateFragment({
            operator: "loop",
            operands: [{}, {}]
        }, {
            ...g,
            dividers: [120]
        }),
        "one operand"
    );
});

// Test empty reference label
test("Empty reference", () => {

    throws(
        () => validateReference({
            label: ""
        }, g),
        "label"
    );
});

// Test empty diagram title
test("Empty title", () => {

    throws(
        () => validateDiagramFrame("", g),
        "title"
    );
});

// Test tab overflow
test("Tab overflow rejected", () => {

    throws(
        () => drawFragment(svg, {
            operator: "opt"
        }, {
            ...g,
            width: 10
        }),
        "does not fit"
    );

    assert(!svg.children.length);
});

// Display test summary
results.textContent += "\n--------------------\n";
results.textContent += `Passed: ${passed}\n`;
results.textContent += `Failed: ${failed}\n`;
results.textContent += `Total: ${passed + failed}\n`;

// Draw final visual demonstration
svg.replaceChildren();

drawDiagramFrame(svg, "Review demo", {
    x: 10,
    y: 10,
    width: 780,
    height: 480
});

drawFragment(svg, {
    operator: "ignore",
    messages: ["heartbeat", "log"],
    operands: [{}]
}, {
    x: 30,
    y: 60,
    width: 350,
    height: 180,
    messageList: { x: 45, y: 110 }
});

drawFragment(svg, {
    operator: "consider",
    messages: ["request", "response"],
    operands: [{}]
}, {
    x: 410,
    y: 60,
    width: 350,
    height: 180,
    messageList: { x: 425, y: 110 }
});

drawReference(svg, {
    label: "Authentication"
}, {
    x: 30,
    y: 280,
    width: 730,
    height: 150
});
