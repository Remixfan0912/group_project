
import {
    drawReference,
    getGatePosition
} from "../src/frames.js";

const svg = document.getElementById("diagram");
const results = document.getElementById("results");

const geometry = {
    x: 200,
    y: 100,
    width: 400,
    height: 300
};

// Draw reference frame
drawReference(svg, {
    label: "Authentication"
}, geometry);

// Define test gates
const gates = [
    { side: "left", offset: 0.5 },
    { side: "right", offset: 0.5 },
    { side: "top", offset: 0.5 },
    { side: "bottom", offset: 0.5 }
];

const expected = [
    { x: 200, y: 250 },
    { x: 600, y: 250 },
    { x: 400, y: 100 },
    { x: 400, y: 400 }
];

const SVG_NS = "http://www.w3.org/2000/svg";

let passed = 0;

// Test every gate
gates.forEach((gate, index) => {

    const position = getGatePosition(
        geometry,
        gate
    );

    // Draw a temporary test marker
    const marker = document.createElementNS(
        SVG_NS,
        "circle"
    );

    marker.setAttribute("cx", position.x);
    marker.setAttribute("cy", position.y);
    marker.setAttribute("r", 5);
    marker.setAttribute("fill", "black");

    svg.appendChild(marker);

    // Check the calculated coordinates
    const success =
        position.x === expected[index].x &&
        position.y === expected[index].y;

    if (success) passed++;

    results.textContent +=
        `${success ? "PASS" : "FAIL"}: ` +
        `${gate.side} gate ` +
        `(${position.x}, ${position.y})\n`;
});

results.textContent +=
    `\nPassed: ${passed}/${gates.length}\n`;
