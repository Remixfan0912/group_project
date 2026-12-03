import { drawNestedFragment } from './fragments.js';
import { drawReference, drawDiagramFrame } from './frames.js';

export function renderFrames(svg, model, layout) {

    const fragments = model.fragments ?? [];
    const fragmentMap = new Map(
        fragments.map(f => [f.id, f])
    );

    const active = new Set();
    const seen = new Set();

    function convertFragment(id) {

        if (active.has(id) || seen.has(id)) {
            throw new Error(`Invalid fragment reference: ${id}`);
        }

        const fragment = fragmentMap.get(id);

        if (!fragment) {
            throw new Error(`Unknown fragment: ${id}`);
        }

        active.add(id);
        seen.add(id);

        const operator = fragment.type.toLowerCase();
        const attributes = fragment.attributes ?? {};

        let operatorLabel = operator;

        if (operator === 'loop' && attributes.max != null) {

            operatorLabel = attributes.min != null
                ? `loop(${attributes.min},${attributes.max})`
                : `loop(${attributes.max})`;
        }

        const result = {
            id: fragment.id,
            type: 'fragment',
            operator,
            operatorLabel,

            operands: fragment.operands.map(operand => ({
                guard: operand.guard || null,

                children: operand.elementIds
                    .filter(id => fragmentMap.has(id))
                    .map(convertFragment)
            }))
        };

        if (operator === 'ignore' || operator === 'consider') {
            result.messages = layout.fragments?.[id]?.messages ?? [];
        }

        active.delete(id);

        return result;
    }

    if (layout.diagramFrame) {
        drawDiagramFrame(
            svg,
            model.name,
            layout.diagramFrame
        );
    }

    for (const id of model.rootElementIds) {

        if (fragmentMap.has(id)) {

            drawNestedFragment(
                svg,
                convertFragment(id),
                layout.fragments
            );
        }
    }

    if (seen.size !== fragments.length) {
        throw new Error('Unreachable fragment detected');
    }

    for (const reference of model.references ?? []) {

        drawReference(
            svg,
            { label: reference.name },
            layout.references?.[reference.id]
        );
    }

    return {
        fragmentCount: seen.size,
        referenceCount: (model.references ?? []).length
    };
}