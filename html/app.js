const app = document.getElementById('app');
const markerGrid = document.getElementById('markerGrid');
const codeOutput = document.getElementById('codeOutput');
const selectedTypeLabel = document.getElementById('selectedTypeLabel');
const statusText = document.getElementById('statusText');
const closeButton = document.getElementById('closeButton');
const copyButton = document.getElementById('copyButton');

let resourceName = 'if_creatormarker';
let state = {};
let suppressSync = false;

const inputFields = [
    'x', 'y', 'z',
    'scaleX', 'scaleY', 'scaleZ',
    'hex', 'alpha'
];
const toggleFields = ['bobUpAndDown', 'faceCamera', 'rotate'];

function nui(action, payload = {}) {
    return fetch(`https://${resourceName}/${action}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json; charset=UTF-8'
        },
        body: JSON.stringify(payload)
    }).then((response) => response.json());
}

function setStatus(message, error = false) {
    statusText.textContent = message;
    statusText.style.color = error ? '#ff7b72' : '#95a3b5';
}

function normalizeHex(value) {
    if (typeof value !== 'string') return '#00C8FF';
    const cleaned = value.startsWith('#') ? value : `#${value}`;
    return /^#[0-9A-Fa-f]{6}$/.test(cleaned) ? cleaned.toUpperCase() : '#00C8FF';
}

function renderMarkerOptions() {
    const fragment = document.createDocumentFragment();

    for (let index = 0; index <= 43; index += 1) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'marker-option';
        button.dataset.type = String(index);
        button.innerHTML = `<img src="images/${index}.png" alt="Marker ${index}"><span>#${index}</span>`;
        fragment.appendChild(button);
    }

    markerGrid.innerHTML = '';
    markerGrid.appendChild(fragment);
}

function renderState(nextState, code) {
    suppressSync = true;
    state = { ...nextState };

    inputFields.forEach((id) => {
        const element = document.getElementById(id);
        if (!element) return;

        element.value = state[id] ?? '';
    });

    codeOutput.value = typeof code === 'string' ? code : '';
    updateVisualState();
    suppressSync = false;
}

function updateVisualState() {
    selectedTypeLabel.textContent = `#${state.type}`;

    document.querySelectorAll('.marker-option').forEach((button) => {
        button.classList.toggle('active', Number(button.dataset.type) === Number(state.type));
    });

    toggleFields.forEach((id) => {
        const button = document.querySelector(`[data-toggle-target="${id}"]`);
        if (!button) return;

        const isActive = Boolean(state[id]);
        const valueNode = button.querySelector('.toggle-chip__value');

        button.classList.toggle('is-active', isActive);
        button.setAttribute('aria-pressed', String(isActive));

        if (valueNode) {
            valueNode.textContent = isActive ? 'True' : 'False';
        }
    });
}

function collectState() {
    const payload = {
        type: state.type
    };

    inputFields.forEach((id) => {
        const element = document.getElementById(id);
        if (!element) return;

        if (element.dataset.type === 'number') {
            payload[id] = element.value === '' ? 0 : Number(element.value);
        } else {
            payload[id] = element.value;
        }
    });

    toggleFields.forEach((id) => {
        payload[id] = Boolean(state[id]);
    });

    payload.hex = normalizeHex(payload.hex);

    return payload;
}

async function syncState() {
    if (suppressSync) return;

    try {
        const payload = collectState();
        const response = await nui('updateMarker', payload);
        state = { ...state, ...payload };
        updateVisualState();
        codeOutput.value = typeof response.code === 'string' ? response.code : codeOutput.value;
        setStatus('Marker updated live.');
    } catch (error) {
        setStatus('Failed to update the marker.', true);
    }
}

async function closeEditor() {
    try {
        await nui('closeEditor');
    } finally {
        app.classList.add('hidden');
    }
}

function selectCodeOutput() {
    codeOutput.removeAttribute('readonly');
    codeOutput.focus();
    codeOutput.select();
    codeOutput.setSelectionRange(0, codeOutput.value.length);
    codeOutput.setAttribute('readonly', 'readonly');
}

function legacyCopyText(text) {
    const helper = document.createElement('textarea');
    helper.value = text;
    helper.setAttribute('readonly', 'readonly');
    helper.style.position = 'fixed';
    helper.style.opacity = '0';
    helper.style.pointerEvents = 'none';
    helper.style.left = '-9999px';
    helper.style.top = '0';
    document.body.appendChild(helper);

    helper.focus();
    helper.select();
    helper.setSelectionRange(0, helper.value.length);

    let copied = false;

    try {
        copied = document.execCommand('copy');
    } catch (_) {
        copied = false;
    }

    document.body.removeChild(helper);
    return copied;
}

function copyCode() {
    const code = codeOutput.value;

    if (!code) {
        setStatus('There is no code to copy yet.', true);
        return;
    }

    codeOutput.value = code;
    selectCodeOutput();

    if (legacyCopyText(code)) {
        setStatus('Code copied.');
        return;
    }

    if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(code)
            .then(() => {
                setStatus('Code copied.');
            })
            .catch(() => {
                selectCodeOutput();
                setStatus('Clipboard is blocked. The code was selected for manual copy.');
            });
        return;
    }

    setStatus('Clipboard is blocked. The code was selected for manual copy.');
}

window.addEventListener('message', (event) => {
    const { action, state: nextState, code, resource } = event.data || {};

    if (resource) {
        resourceName = resource;
    }

    if (action === 'openEditor') {
        app.classList.remove('hidden');
        renderState(nextState || {}, code || '');
        setStatus('Panel opened.');
    }

    if (action === 'syncState') {
        renderState(nextState || {}, code || '');
    }

    if (action === 'closeEditor') {
        app.classList.add('hidden');
    }
});

window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
        closeEditor();
    }
});

function bindRealtimeEvents() {
    inputFields.forEach((id) => {
        const element = document.getElementById(id);
        if (!element) return;

        const handler = () => {
            if (element.dataset.type === 'number') {
                state[id] = element.value === '' ? 0 : Number(element.value);
            } else {
                state[id] = element.value;
            }

            if (id === 'hex') {
                state.hex = normalizeHex(state.hex);
                element.value = state.hex;
            }

            updateVisualState();
            syncState();
        };

        element.addEventListener('input', handler);
        element.addEventListener('change', handler);
    });

    toggleFields.forEach((id) => {
        const button = document.querySelector(`[data-toggle-target="${id}"]`);
        if (!button) return;

        button.addEventListener('click', () => {
            state[id] = !Boolean(state[id]);
            updateVisualState();
            syncState();
        });
    });
}

markerGrid.addEventListener('click', (event) => {
    const button = event.target.closest('.marker-option');
    if (!button) return;

    state.type = Number(button.dataset.type);
    updateVisualState();
    syncState();
});

closeButton.addEventListener('click', closeEditor);
copyButton.addEventListener('click', copyCode);

renderMarkerOptions();
bindRealtimeEvents();
