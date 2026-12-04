import { renderFrames } from './fragmentAdapter.js';
import '../basicGraphics.js';
import { renderMessages } from './layoutAdapter.js';

export function renderSequenceDiagram(svg, model, layout) {

    const graphics = window.BasicGraphics;

    function requireLayout(category, id) {
        const position = layout[category]?.[id];

        if (!position) {
            throw new Error(
                `Missing ${category} layout: ${id}`
            );
        }

        return position;
    }

    const participants = model.lifelines.map(lifeline => {

        const p = requireLayout('lifelines', lifeline.id);

        return {
            label: lifeline.displayName,
            x: p.x,
            y: p.y,
            width: p.width,
            height: p.height
        };
    });

    const lifelines = model.lifelines.map(lifeline => {

        const p = requireLayout('lifelines', lifeline.id);

        return {
            x: p.x,
            startY: p.y + p.height,
            endY: p.endY
        };
    });

    const activations = (model.activations ?? []).map(activation => {

        const p = requireLayout('activations', activation.id);

        return {
            x: p.x + p.width / 2,
            startY: p.y,
            endY: p.y + p.height,
            width: p.width
        };
    });

    const layers = graphics.renderDiagram(svg, {
        width: layout.canvas.width,
        height: layout.canvas.height,
        participants,
        lifelines,
        activations
    });

    const messageGroups = renderMessages(svg, model, layout);

    for (const group of messageGroups) {
        layers.messages.appendChild(group);
    }

        const frames = renderFrames(svg, model, layout);

    return {
        layers,
        messageCount: messageGroups.length,
        lifelineCount: lifelines.length,
        activationCount: activations.length,
        fragmentCount: frames.fragmentCount,
        referenceCount: frames.referenceCount
    };
}
