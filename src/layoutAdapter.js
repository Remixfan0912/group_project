import { drawMessage } from './messageArrows.js';

const TYPE_MAP = {
    SYNCHRONOUS: 'synchronous',
    ASYNCHRONOUS: 'asynchronous',
    REPLY: 'reply',
    CREATE: 'create',
    DELETE: 'destroy',
    FOUND: 'found',
    LOST: 'lost'
};

export function getMessageOptions(message, layout) {

    const position = layout.messages?.[message.id];

    if (!position) {
        throw new Error(
            `Missing layout for message: ${message.id}`
        );
    }

    let type = TYPE_MAP[message.type];

    if (!type) {
        throw new Error(
            `Unsupported message type: ${message.type}`
        );
    }

    if (message.selfMessage) {

        if (message.type !== 'SYNCHRONOUS') {
            throw new Error(
                'Non-synchronous self messages are not supported yet'
            );
        }

        type = 'self';
    }

    const { fromX, toX, y } = position;

    if (![fromX, toX, y].every(Number.isFinite)) {
        throw new Error(
            `Invalid coordinates for message: ${message.id}`
        );
    }

    const options = {
        type,
        fromX,
        toX,
        y,
        label: message.label ?? ''
    };

    if (position.labelX !== undefined) {
        options.labelX = position.labelX;
    }

    if (position.side !== undefined) {
        options.side = position.side;
    }

    if (type === 'create') {

        const width = position.targetHeaderWidth;

        if (!Number.isFinite(width) || width <= 0) {
            throw new Error(
                `Missing target header width: ${message.id}`
            );
        }

        options.targetHeaderWidth = width;
    }

    return options;
}

export function renderMessages(svg, model, layout) {

    const options = model.messages.map(
        message => getMessageOptions(message, layout)
    );

    return options.map(
        option => drawMessage(svg, option)
    );
}