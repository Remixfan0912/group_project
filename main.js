import { renderSequenceDiagram } from './src/sequenceRenderer.js';

const svg = document.getElementById('diagram');
const status = document.getElementById('status');
const renderFullButton = document.getElementById('render-full');

async function loadJson(path) {
    const response = await fetch(path, {
        cache: 'no-store'
    });

    if (!response.ok) {
        throw new Error(`Cannot load ${path}`);
    }

    return response.json();
}

async function renderFullDiagram() {
    renderFullButton.disabled = true;
    status.textContent = 'Loading diagram...';
    status.removeAttribute('data-error');

    try {
        const model = await loadJson(
            './src/parser/diagram-output.json'
        );

        const layout = await loadJson(
            './layout-sample.json'
        );

        const result = renderSequenceDiagram(
            svg, model, layout
        );

        status.textContent =
            `PASS: ${result.lifelineCount} lifelines, ` +
            `${result.messageCount} messages, ` +
            `${result.activationCount} activations, ` +
            `${result.fragmentCount} fragments, ` +
            `${result.referenceCount} references rendered`;

    } catch (error) {
        status.textContent = `FAIL: ${error.message}`;
        status.setAttribute('data-error', '');
        console.error(error);
    } finally {
        renderFullButton.disabled = false;
    }
}

renderFullButton.addEventListener('click', renderFullDiagram);