
import {
    drawNestedFragment
} from "../src/fragments.js";

const svg = document.getElementById("diagram");

// Fragment structure
const fragment = {
    id: "f1",
    type: "fragment",
    operator: "loop",
    operatorLabel: "loop(1,3)",

    operands: [
        {
            guard: "retry",

            children: [
                {
                    id: "f2",
                    type: "fragment",
                    operator: "alt",

                    operands: [
                        {
                            guard: "success",

                            children: [
                                {
                                    id: "f3",
                                    type: "fragment",
                                    operator: "opt",

                                    operands: [
                                        {
                                            guard: "saved"
                                        }
                                    ]
                                }
                            ]
                        },

                        {
                            guard: "failure"
                        }
                    ]
                }
            ]
        }
    ]
};

// Layout data
const layouts = {

    // Outer loop fragment
    f1: {
        x: 30,
        y: 20,
        width: 720,
        height: 450,

        guards: [
            { x: 45, y: 70 }
        ]
    },

    // Middle alt fragment
    f2: {
        x: 60,
        y: 90,
        width: 660,
        height: 350,

        dividers: [290],

        guards: [
            { x: 75, y: 140 },
            { x: 75, y: 320 }
        ]
    },

    // Inner opt fragment
    f3: {
        x: 90,
        y: 160,
        width: 600,
        height: 110,

        guards: [
            { x: 105, y: 210 }
        ]
    }
};

// Draw all nested fragments
drawNestedFragment(svg, fragment, layouts);
