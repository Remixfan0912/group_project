
import {
    drawFragment,
    drawNestedFragment
} from "../src/fragments.js";

import {
    drawDiagramFrame,
    drawReference,
    getGatePosition
} from "../src/frames.js";

const svg = document.getElementById("diagram");
const SVG_NS = "http://www.w3.org/2000/svg";

// Temporary SVG helper for testing
function createElement(tag, attributes = {}) {
    const element = document.createElementNS(
        SVG_NS, tag
    );

    for (const [key, value] of Object.entries(attributes)) {
        element.setAttribute(key, value);
    }

    return element;
}

// Temporary lifeline renderer
function drawTestLifeline(name, x) {

    const head = createElement("rect", {
        x: x - 60,
        y: 70,
        width: 120,
        height: 40,
        fill: "white",
        stroke: "black"
    });

    svg.appendChild(head);

    const label = createElement("text", {
        x,
        y: 95,
        "text-anchor": "middle",
        "font-size": 14
    });

    label.textContent = name;
    svg.appendChild(label);

    const line = createElement("line", {
        x1: x,
        y1: 110,
        x2: x,
        y2: 810,
        stroke: "black",
        "stroke-dasharray": "6 4"
    });

    svg.appendChild(line);
}

// Temporary message renderer
function drawTestMessage(
    x1, x2, y, name, reply = false
) {

    const direction = x2 >= x1 ? 1 : -1;

    const line = createElement("line", {
        x1,
        y1: y,
        x2,
        y2: y,
        stroke: "black",
        "stroke-dasharray": reply ? "6 4" : "none"
    });

    svg.appendChild(line);

    const arrow = createElement("path", {
        d: `
            M ${x2 - direction * 10} ${y - 5}
            L ${x2} ${y}
            L ${x2 - direction * 10} ${y + 5}
            ${reply ? "" : "Z"}
        `,
        fill: reply ? "none" : "black",
        stroke: "black"
    });

    svg.appendChild(arrow);

    const label = createElement("text", {
        x: (x1 + x2) / 2,
        y: y - 10,
        "text-anchor": "middle",
        "font-size": 13
    });

    label.textContent = name;
    svg.appendChild(label);
}

// 1. Draw the outer sequence diagram frame
drawDiagramFrame(svg, "Login System", {
    x: 20,
    y: 20,
    width: 760,
    height: 810
});

// 2. Draw temporary lifelines
drawTestLifeline("Client", 130);
drawTestLifeline("Server", 400);
drawTestLifeline("Database", 670);

// 3. Draw the initial message
drawTestMessage(130, 400, 160, "login()");

// 4. Define the nested fragment structure
const fragment = {
    id: "f1",
    type: "fragment",
    operator: "alt",

    operands: [
        {
            guard: "valid",

            children: [
                {
                    id: "f2",
                    type: "fragment",
                    operator: "loop",
                    operatorLabel: "loop(1,3)",

                    operands: [
                        { guard: "retry" }
                    ]
                }
            ]
        },

        {
            guard: "else"
        }
    ]
};

// 5. Define external layout coordinates
const layouts = {

    f1: {
        x: 40,
        y: 200,
        width: 720,
        height: 580,

        dividers: [530],

        guards: [
            { x: 55, y: 250 },
            { x: 55, y: 560 }
        ]
    },

    f2: {
        x: 65,
        y: 275,
        width: 670,
        height: 230,

        guards: [
            { x: 80, y: 325 }
        ]
    }
};

// 6. Draw nested fragments
drawNestedFragment(
    svg,
    fragment,
    layouts
);

// 7. Draw interaction reference
const referenceGeometry = {
    x: 330,
    y: 350,
    width: 390,
    height: 110
};

drawReference(svg, {
    label: "Authentication"
}, referenceGeometry);

// 8. Calculate the gate position
const gate = getGatePosition(
    referenceGeometry,
    {
        side: "left",
        offset: 0.5
    }
);

// 9. Connect a test message to the gate
drawTestMessage(
    130,
    gate.x,
    gate.y,
    "authenticate()"
);

// 10. Draw messages in the else operand
drawTestMessage(
    400, 670, 610, "saveError()"
);

drawTestMessage(
    670, 400, 670, "result", true
);

drawTestMessage(
    400, 130, 730, "loginFailed()", true
);
