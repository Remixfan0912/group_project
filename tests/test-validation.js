
import {
    validateGeometry,
    validateFragment,
    validateReference,
    validateDiagramFrame
} from "../src/validation.js";

const results = document.getElementById("results");

let passed = 0;
let failed = 0;

// General test function
function test(name, callback, shouldThrow = false) {

    let errorOccurred = false;

    try {
        callback();
    } catch (error) {
        errorOccurred = true;
    }

    const success = errorOccurred === shouldThrow;

    if (success) {
        results.textContent += `PASS: ${name}\n`;
        passed++;
    } else {
        results.textContent += `FAIL: ${name}\n`;
        failed++;
    }
}

const geometry = {
    x: 50,
    y: 50,
    width: 500,
    height: 300
};

// Test 1
test("Valid geometry", () => {
    validateGeometry(geometry);
});

// Test 2
test("Negative width", () => {
    validateGeometry({
        ...geometry,
        width: -500
    });
}, true);

// Test 3
test("Zero height", () => {
    validateGeometry({
        ...geometry,
        height: 0
    });
}, true);

// Test 4
test("Invalid coordinate", () => {
    validateGeometry({
        ...geometry,
        x: undefined
    });
}, true);

// Test 5
test("Valid alt fragment", () => {
    validateFragment({
        operator: "alt",
        operands: [{}, {}]
    }, {
        ...geometry,
        dividers: [200]
    });
});

// Test 6
test("Divider outside frame", () => {
    validateFragment({
        operator: "alt",
        operands: [{}, {}]
    }, {
        ...geometry,
        dividers: [999]
    });
}, true);

// Test 7
test("Missing guard position", () => {
    validateFragment({
        operator: "opt",
        operands: [
            { guard: "valid" }
        ]
    }, geometry);
}, true);

// Test 8
test("Missing message list", () => {
    validateFragment({
        operator: "ignore"
    }, geometry);
}, true);

// Test 9
test("Valid reference", () => {
    validateReference({
        label: "Authentication"
    }, geometry);
});

// Test 10
test("Empty reference label", () => {
    validateReference({
        label: ""
    }, geometry);
}, true);

// Test 11
test("Valid diagram title", () => {
    validateDiagramFrame(
        "Login System",
        geometry
    );
});

// Test 12
test("Empty diagram title", () => {
    validateDiagramFrame("", geometry);
}, true);

results.textContent += "\n--------------------\n";
results.textContent += `Passed: ${passed}\n`;
results.textContent += `Failed: ${failed}\n`;
results.textContent += `Total: ${passed + failed}\n`;
