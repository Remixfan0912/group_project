
import {
    drawReference,
    drawDiagramFrame
} from "../src/frames.js";

import {
    drawFragment
} from "../src/fragments.js";

const svg = document.getElementById("diagram");

// Test the outer sequence diagram frame
drawDiagramFrame(svg, "Login System", {
    x: 20,
    y: 20,
    width: 760,
    height: 460
});

// Test the alternative fragment
drawFragment(svg, {
    operator: "alt",

    operands: [
        { guard: "success" },
        { guard: "failure" }
    ]

}, {
    x: 50,
    y: 65,
    width: 700,
    height: 390,

    dividers: [300],

    guards: [
        { x: 65, y: 115 },
        { x: 65, y: 330 }
    ]
});

// Test interaction reference
drawReference(svg, {
    label: "Authentication"
}, {
    x: 100,
    y: 150,
    width: 600,
    height: 110
});

// Test another interaction reference
drawReference(svg, {
    label: "Error Handling"
}, {
    x: 100,
    y: 350,
    width: 600,
    height: 80
});
