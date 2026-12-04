
import { validateFragment } from "./validation.js";

const SVG_NS = "http://www.w3.org/2000/svg";

function createElement(tag, attributes) {
    const element = document.createElementNS(
        SVG_NS, tag
    );

    for (const [key, value] of Object.entries(attributes)) {
        element.setAttribute(key, value);
    }

    return element;
}

export function drawFragment(svg, fragment, geometry) {

    validateFragment(fragment, geometry);

    const { x, y, width, height } = geometry;

    // Create a group for this fragment
    const group = createElement("g", {
        class: "combined-fragment",
        "data-operator": fragment.operator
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

    // Prepare operator label
    const label = createElement("text", {
        x: x + 8,
        y: y + 17,
        fill: "black",
        "font-size": 14,
        "font-weight": "bold"
    });

    label.textContent =
        fragment.operatorLabel ?? fragment.operator;

    group.appendChild(label);

    // Measure operator label width
    const tabWidth = geometry.tabWidth ??
        Math.max(45, label.getBBox().width + 26);

    // Validate tab dimensions
    if (
        !Number.isFinite(tabWidth) ||
        tabWidth < label.getBBox().width + 18 ||
        tabWidth > width ||
        height < 25
    ) {
        group.remove();

        throw new Error(
            "Operator tab does not fit the frame"
        );
    }

    // Draw operator tab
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

    // Draw operand separators
    for (const dividerY of geometry.dividers ?? []) {

        const divider = createElement("line", {
            x1: x,
            y1: dividerY,
            x2: x + width,
            y2: dividerY,
            stroke: "black",
            "stroke-width": 1.2,
            "stroke-dasharray": "6 4"
        });

        group.appendChild(divider);
    }

    // Draw guard conditions
    (fragment.operands ?? []).forEach((operand, index) => {

        if (operand.guard == null) return;

        const position = geometry.guards?.[index];

        if (!position) {
            throw new Error("Missing guard position");
        }

        const guard = createElement("text", {
            x: position.x,
            y: position.y,
            fill: "black",
            "font-size": 13
        });

        guard.textContent = `[${operand.guard}]`;

        group.appendChild(guard);
    });

    // Draw message lists for ignore and consider
    if (
        fragment.operator === "ignore" ||
        fragment.operator === "consider"
    ) {
        const messages = fragment.messages ?? [];

        if (messages.length === 0) {
            throw new Error(
                "Missing message list for " +
                fragment.operator
            );
        }

        const position = geometry.messageList;

        if (!position) {
            throw new Error(
                "Missing message list position"
            );
        }

        const messageList = createElement("text", {
            x: position.x,
            y: position.y,
            fill: "black",
            "font-size": 13
        });

        messageList.textContent =
            "{" + messages.join(", ") + "}";

        group.appendChild(messageList);
    }

    return group;
}

// Draw nested fragments using absolute SVG coordinates
export function drawNestedFragment(svg, fragment, layouts) {

    const active = new Set();
    const seen = new Set();

    function visit(parent, node) {

        if (
            !node ||
            typeof node.id !== "string" ||
            !node.id.trim()
        ) {
            throw new Error("Missing fragment ID");
        }

        // Prevent circular references
        if (active.has(node.id)) {
            throw new Error(
                `Circular fragment reference: ${node.id}`
            );
        }

        // Prevent duplicate fragment IDs
        if (seen.has(node.id)) {
            throw new Error(
                `Duplicate fragment ID: ${node.id}`
            );
        }

        // Check layout availability
        if (
            !layouts ||
            !Object.hasOwn(layouts, node.id)
        ) {
            throw new Error(
                `Missing layout for fragment: ${node.id}`
            );
        }

        active.add(node.id);
        seen.add(node.id);

        const group = drawFragment(
            parent,
            node,
            layouts[node.id]
        );

        try {

            for (const operand of node.operands ?? []) {

                for (const child of operand.children ?? []) {

                    if (child?.type === "fragment") {

                        visit(group, child);
                    }
                }
            }

            return group;

        } catch (error) {

            // Remove incomplete nested fragments
            group.remove();

            throw error;

        } finally {

            active.delete(node.id);
        }
    }

    return visit(svg, fragment);
}
