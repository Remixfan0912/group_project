
import {
    validateGeometry,
    validateReference,
    validateDiagramFrame
} from "./validation.js";

const SVG_NS = "http://www.w3.org/2000/svg";

// Create SVG elements
function createElement(tag, attributes = {}) {

    const element = document.createElementNS(
        SVG_NS, tag
    );

    for (const [key, value] of Object.entries(attributes)) {
        element.setAttribute(key, value);
    }

    return element;
}

// Draw a UML interaction reference
export function drawReference(svg, reference, geometry) {

    validateReference(reference, geometry);

    if (geometry.width < 48 || geometry.height < 25) {
        throw new Error("Reference frame is too small");
    }

    const { x, y, width, height } = geometry;

    // Create SVG group
    const group = createElement("g", {
        class: "interaction-reference"
    });

    svg.appendChild(group);

    // Draw reference frame
    const frame = createElement("rect", {
        x,
        y,
        width,
        height,
        fill: "white",
        stroke: "black",
        "stroke-width": 1.2
    });

    group.appendChild(frame);

    // Draw ref tab
    const tab = createElement("path", {
        d: `
            M ${x} ${y}
            H ${x + 48}
            V ${y + 15}
            L ${x + 38} ${y + 25}
            H ${x}
            Z
        `,
        fill: "white",
        stroke: "black",
        "stroke-width": 1.2
    });

    group.appendChild(tab);

    // Draw ref keyword
    const keyword = createElement("text", {
        x: x + 8,
        y: y + 17,
        fill: "black",
        "font-size": 14,
        "font-weight": "bold"
    });

    keyword.textContent = "ref";

    group.appendChild(keyword);

    // Draw reference name
    const label = createElement("text", {
        x: x + width / 2,
        y: y + height / 2,
        fill: "black",
        "font-size": 14,
        "text-anchor": "middle",
        "dominant-baseline": "middle"
    });

    label.textContent = reference.label;

    group.appendChild(label);

    return group;
}

// Draw the outer sequence diagram frame
export function drawDiagramFrame(svg, title, geometry) {

    validateDiagramFrame(title, geometry);

    const { x, y, width, height } = geometry;

    const group = createElement("g", {
        class: "sequence-diagram-frame"
    });

    svg.appendChild(group);

    // Draw outer frame
    const frame = createElement("rect", {
        x,
        y,
        width,
        height,
        fill: "none",
        stroke: "black",
        "stroke-width": 1.2
    });

    group.appendChild(frame);

    // Create title
    const label = createElement("text", {
        x: x + 8,
        y: y + 17,
        fill: "black",
        "font-size": 14,
        "font-weight": "bold"
    });

    label.textContent = `sd ${title}`;

    group.appendChild(label);

    // Measure title width
    const tabWidth = geometry.tabWidth ??
        Math.max(60, label.getBBox().width + 26);

    // Validate title tab dimensions
    if (
        !Number.isFinite(tabWidth) ||
        tabWidth < label.getBBox().width + 18 ||
        tabWidth > width ||
        height < 25
    ) {
        group.remove();

        throw new Error(
            "Title tab does not fit the frame"
        );
    }

    // Draw title tab
    const tab = createElement("path", {
        d: `
            M ${x} ${y}
            H ${x + tabWidth}
            V ${y + 15}
            L ${x + tabWidth - 10} ${y + 25}
            H ${x}
            Z
        `,
        fill: "white",
        stroke: "black",
        "stroke-width": 1.2
    });

    group.insertBefore(tab, label);

    return group;
}

// Calculate a gate connection point
export function getGatePosition(geometry, gate) {

    validateGeometry(geometry);

    const { x, y, width, height } = geometry;

    if (
        !gate ||
        !Number.isFinite(gate.offset) ||
        gate.offset < 0 ||
        gate.offset > 1
    ) {
        throw new Error("Invalid gate offset");
    }

    switch (gate.side) {

        case "left":
            return {
                x: x,
                y: y + height * gate.offset
            };

        case "right":
            return {
                x: x + width,
                y: y + height * gate.offset
            };

        case "top":
            return {
                x: x + width * gate.offset,
                y: y
            };

        case "bottom":
            return {
                x: x + width * gate.offset,
                y: y + height
            };

        default:
            throw new Error(
                `Invalid gate side: ${gate.side}`
            );
    }
}
