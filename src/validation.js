
// Supported UML combined fragment operators
const SUPPORTED_OPERATORS = [
    "alt",
    "par",
    "loop",
    "opt",
    "break",
    "critical",
    "neg",
    "assert",
    "ignore",
    "consider",
    "strict",
    "seq"
];

// Validate frame geometry
export function validateGeometry(geometry) {

    if (!geometry || typeof geometry !== "object") {
        throw new Error("Missing geometry data");
    }

    const { x, y, width, height } = geometry;

    // Validate coordinates and dimensions
    for (const [key, value] of Object.entries({
        x, y, width, height
    })) {
        if (!Number.isFinite(value)) {
            throw new Error(`Invalid geometry: ${key}`);
        }
    }

    if (width <= 0) {
        throw new Error("Width must be greater than zero");
    }

    if (height <= 0) {
        throw new Error("Height must be greater than zero");
    }
}

// Validate text positions
export function validatePosition(position, geometry) {

    if (
        !position ||
        !Number.isFinite(position.x) ||
        !Number.isFinite(position.y)
    ) {
        throw new Error("Invalid text position");
    }

    const { x, y, width, height } = geometry;

    if (
        position.x < x ||
        position.x > x + width ||
        position.y < y ||
        position.y > y + height
    ) {
        throw new Error(
            "Text position is outside the frame"
        );
    }
}

// Validate combined fragment data
export function validateFragment(fragment, geometry) {

    validateGeometry(geometry);

    if (
        !fragment ||
        typeof fragment.operator !== "string"
    ) {
        throw new Error("Missing fragment operator");
    }

    // Validate supported operator
    if (!SUPPORTED_OPERATORS.includes(fragment.operator)) {

        throw new Error(
            `Unsupported operator: ${fragment.operator}`
        );
    }

    // Validate custom operator label
    if (
        fragment.operatorLabel != null &&
        (
            typeof fragment.operatorLabel !== "string" ||
            !fragment.operatorLabel.trim()
        )
    ) {
        throw new Error("Invalid operator label");
    }

    const operands = fragment.operands ?? [];
    const dividers = geometry.dividers ?? [];

    if (!Array.isArray(operands)) {
        throw new Error("Operands must be an array");
    }

    if (!Array.isArray(dividers)) {
        throw new Error("Dividers must be an array");
    }

    // Validate single-operand operators
    if (
        !["alt", "par", "strict", "seq"].includes(
            fragment.operator
        ) &&
        operands.length > 1
    ) {
        throw new Error(
            "Operator accepts only one operand"
        );
    }

    // Validate separator positions
    let previousY = geometry.y;

    for (const dividerY of dividers) {

        if (
            !Number.isFinite(dividerY) ||
            dividerY <= previousY ||
            dividerY >= geometry.y + geometry.height
        ) {
            throw new Error("Invalid divider position");
        }

        previousY = dividerY;
    }

    // Validate separator count
    if (
        dividers.length !==
        Math.max(0, operands.length - 1)
    ) {
        throw new Error("Incorrect number of dividers");
    }

    // Validate operands and guard conditions
    operands.forEach((operand, index) => {

        if (!operand || typeof operand !== "object") {
            throw new Error("Invalid operand");
        }

        if (
            operand.children != null &&
            !Array.isArray(operand.children)
        ) {
            throw new Error(
                "Operand children must be an array"
            );
        }

        if (operand.guard != null) {

            if (typeof operand.guard !== "string") {
                throw new Error("Invalid guard condition");
            }

            validatePosition(
                geometry.guards?.[index],
                geometry
            );
        }
    });

    // Validate message lists
    if (
        fragment.operator === "ignore" ||
        fragment.operator === "consider"
    ) {
        if (
            !Array.isArray(fragment.messages) ||
            fragment.messages.length === 0 ||
            !fragment.messages.every(
                message =>
                    typeof message === "string" &&
                    message.trim() !== ""
            )
        ) {
            throw new Error("Invalid message list");
        }

        validatePosition(
            geometry.messageList,
            geometry
        );
    }
}

// Validate interaction reference
export function validateReference(reference, geometry) {

    validateGeometry(geometry);

    if (
        !reference ||
        typeof reference.label !== "string" ||
        reference.label.trim() === ""
    ) {
        throw new Error("Missing reference label");
    }
}

// Validate sequence diagram frame
export function validateDiagramFrame(title, geometry) {

    validateGeometry(geometry);

    if (
        typeof title !== "string" ||
        title.trim() === ""
    ) {
        throw new Error("Missing diagram title");
    }
}
