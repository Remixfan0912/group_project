
import { drawFragment } from "../src/fragments.js";

const svg = document.getElementById("diagram");

// Test 1: break
drawFragment(svg, {
    operator: "break",
    operands: [
        { guard: "error" }
    ]
}, {
    x: 30,
    y: 30,
    width: 340,
    height: 180,
    guards: [
        { x: 45, y: 80 }
    ]
});

// Test 2: critical
drawFragment(svg, {
    operator: "critical",
    operands: [{}]
}, {
    x: 410,
    y: 30,
    width: 340,
    height: 180
});

// Test 3: neg
drawFragment(svg, {
    operator: "neg",
    operands: [{}]
}, {
    x: 30,
    y: 240,
    width: 340,
    height: 180
});

// Test 4: assert
drawFragment(svg, {
    operator: "assert",
    operands: [
        { guard: "valid" }
    ]
}, {
    x: 410,
    y: 240,
    width: 340,
    height: 180,
    guards: [
        { x: 425, y: 290 }
    ]
});

// Test 5: ignore
drawFragment(svg, {
    operator: "ignore",
    messages: ["heartbeat", "log"],
    operands: [{}]
}, {
    x: 30,
    y: 450,
    width: 340,
    height: 180,
    messageList: {
        x: 45,
        y: 500
    }
});

// Test 6: consider
drawFragment(svg, {
    operator: "consider",
    messages: ["request", "response"],
    operands: [{}]
}, {
    x: 410,
    y: 450,
    width: 340,
    height: 180,
    messageList: {
        x: 425,
        y: 500
    }
});

// Test 7: strict
drawFragment(svg, {
    operator: "strict",
    operands: [{}, {}]
}, {
    x: 30,
    y: 660,
    width: 340,
    height: 180,
    dividers: [750]
});

// Test 8: seq
drawFragment(svg, {
    operator: "seq",
    operands: [{}, {}]
}, {
    x: 410,
    y: 660,
    width: 340,
    height: 180,
    dividers: [750]
});
