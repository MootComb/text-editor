// DOM Elements
const elements = {};

// Element ids mapping
const ELEMENT_IDS = [
    'inputText', 'resultText', 'addPrefix', 'addSuffix',
    'replaceBtn', 'splitBtn', 'sortBtn', 'removeBtn',
    'replaceMenu', 'splitMenu', 'sortMenu', 'removeMenu',
    'listBtn', 'commaBtn', 'phpBtn', 'jsBtn', 'jsonBtn',
    'clearInputBtn', 'copyResultBtn', 'applyResultBtn',
    'undoBtn', 'redoBtn', 'inputHeader', 'resultHeader',
    'charCount', 'lineCount', 'wordCount'
];

// Initialize DOM elements and validate presence
function initElements() {
    let missing = false;
    ELEMENT_IDS.forEach(function (id) {
        const el = document.getElementById(id);
        if (!el) {
            console.error('Element #' + id + ' not found');
            missing = true;
        }
        elements[id] = el;
    });
    if (missing) {
        throw new Error('Required DOM elements are missing');
    }
}

// Application state
const state = {
    currentFormat: 'list',
    isProcessing: false,
    undoStack: [],
    redoStack: [],
    MAX_HISTORY: 50,
    lastSavedInput: null,
    lastSavedFormat: null,
    saveScheduled: false
};

// Safe localStorage read
function safeGetStorage(key) {
    try {
        return localStorage.getItem(key);
    } catch (e) {
        return null;
    }
}

// Safe localStorage write
function safeSetStorage(key, value) {
    try {
        localStorage.setItem(key, value);
    } catch (e) {
        // Storage unavailable or quota exceeded
    }
}

// Update text statistics
function updateTextStats() {
    const text = elements.inputText.value;
    const charCount = text.length;
    const lines = text.split('\n');
    const lineCount = text === '' ? 0 : lines.length;
    const trimmed = text.trim();
    const wordCount = trimmed === '' ? 0 : trimmed.split(/\s+/).length;
    elements.charCount.textContent = charCount.toLocaleString();
    elements.lineCount.textContent = lineCount.toLocaleString();
    elements.wordCount.textContent = wordCount.toLocaleString();
}

// Instant text processing
function processTextInstant() {
    const text = elements.inputText.value;
    const prefix = elements.addPrefix.value;
    const suffix = elements.addSuffix.value;
    let result;
    if (!prefix && !suffix) {
        result = text;
    } else {
        const lines = text.split('\n');
        result = lines.map(function (line) {
            return line.trim() ? prefix + line + suffix : line;
        }).join('\n');
    }
    result = applyFormat(result);
    elements.resultText.textContent = result;
    updateTextStats();
    scheduleSave();
}

// Apply selected output format
function applyFormat(text) {
    if (!text) return '';
    switch (state.currentFormat) {
        case 'list':
            return text;
        case 'comma':
            return text.split('\n')
                .filter(function (line) { return line.trim(); })
                .join(', ');
        case 'php': {
            const phpLines = text.split('\n').filter(function (line) { return line.trim(); });
            if (!phpLines.length) return '';
            return '<?php\n$array = array(\n' +
                phpLines.map(function (line) {
                    return '    "' + line.replace(/"/g, '\\"') + '"';
                }).join(',\n') +
                '\n);\n?>';
        }
        case 'js': {
            const jsLines = text.split('\n').filter(function (line) { return line.trim(); });
            if (!jsLines.length) return '';
            return 'const array = [\n' +
                jsLines.map(function (line) {
                    return '    "' + line.replace(/"/g, '\\"') + '"';
                }).join(',\n') +
                '\n];';
        }
        case 'json': {
            const jsonLines = text.split('\n').filter(function (line) { return line.trim(); });
            return JSON.stringify(jsonLines, null, 2);
        }
        default:
            return text;
    }
}

// Persist current state to localStorage
function saveState() {
    state.saveScheduled = false;
    const input = elements.inputText.value;
    const format = state.currentFormat;
    if (input === state.lastSavedInput && format === state.lastSavedFormat) {
        return;
    }
    state.lastSavedInput = input;
    state.lastSavedFormat = format;
    try {
        const data = {
            input: input,
            result: elements.resultText.textContent,
            prefix: elements.addPrefix.value,
            suffix: elements.addSuffix.value,
            format: format,
            timestamp: Date.now()
        };
        safeSetStorage('textEditorState', JSON.stringify(data));
        safeSetStorage('textEditorFormat', format);
    } catch (e) {
        // Serialization failed
    }
}

// Schedule a save on the next microtask (no delay, coalesces burst calls)
function scheduleSave() {
    if (state.saveScheduled) return;
    state.saveScheduled = true;
    queueMicrotask(saveState);
}

// Load state from localStorage
function loadState() {
    try {
        const raw = safeGetStorage('textEditorState');
        if (!raw) return false;
        const data = JSON.parse(raw);
        if (!data) return false;
        elements.inputText.value = data.input || '';
        elements.resultText.textContent = data.result || '';
        elements.addPrefix.value = data.prefix || '';
        elements.addSuffix.value = data.suffix || '';
        state.currentFormat = data.format || 'list';
        return true;
    } catch (e) {
        return false;
    }
}

// Push a value to the undo stack
function saveToHistory(text) {
    const last = state.undoStack[state.undoStack.length - 1];
    if (last === text) return;
    state.undoStack.push(text);
    if (state.undoStack.length > state.MAX_HISTORY) {
        state.undoStack.shift();
    }
    state.redoStack.length = 0;
    updateUndoRedoButtons();
}

// Undo last change
function undo() {
    if (!state.undoStack.length) return;
    const current = elements.inputText.value;
    state.redoStack.push(current);
    const previous = state.undoStack.pop();
    elements.inputText.value = previous;
    processTextInstant();
    updateUndoRedoButtons();
}

// Redo last undone change
function redo() {
    if (!state.redoStack.length) return;
    const current = elements.inputText.value;
    state.undoStack.push(current);
    const next = state.redoStack.pop();
    elements.inputText.value = next;
    processTextInstant();
    updateUndoRedoButtons();
}

// Update undo and redo button state
function updateUndoRedoButtons() {
    if (elements.undoBtn) {
        elements.undoBtn.classList.toggle('enabled', state.undoStack.length > 0);
    }
    if (elements.redoBtn) {
        elements.redoBtn.classList.toggle('enabled', state.redoStack.length > 0);
    }
}

// Toggle a dropdown menu
function toggleMenu(menu) {
    if (!menu) return;
    const isOpen = menu.classList.contains('show');
    closeAllMenus();
    if (!isOpen) menu.classList.add('show');
}

// Close every open dropdown menu
function closeAllMenus() {
    const open = document.querySelectorAll('.dropdown-menu.show');
    for (let i = 0; i < open.length; i++) {
        open[i].classList.remove('show');
    }
}

// Run a text action by type
function doAction(action, type) {
    saveToHistory(elements.inputText.value);
    let lines = elements.inputText.value.split('\n');
    switch (type) {
        case 'replace':
            lines = applyReplace(lines, action);
            break;
        case 'split':
            lines = applySplit(lines, action);
            break;
        case 'sort':
            lines = applySort(lines, action);
            break;
        case 'remove':
            lines = applyRemove(lines, action);
            break;
    }
    elements.inputText.value = lines.join('\n');
    processTextInstant();
}

// Replace transformations
function applyReplace(lines, action) {
    const text = lines.join('\n');
    let result;
    switch (action) {
        case 'uppercase':
            result = text.toUpperCase();
            break;
        case 'lowercase':
            result = text.toLowerCase();
            break;
        case 'capitalizeFirst':
            result = text.charAt(0).toUpperCase() + text.slice(1);
            break;
        case 'capitalizeWords':
            result = text.replace(/\b\w/g, function (c) { return c.toUpperCase(); });
            break;
        case 'invertCase':
            result = text.split('').map(function (char) {
                const upper = char.toUpperCase();
                const lower = char.toLowerCase();
                if (upper === lower) return char;
                return char === upper ? lower : upper;
            }).join('');
            break;
        case 'singleToDouble':
            result = text.replace(/'/g, '"');
            break;
        case 'doubleToSingle':
            result = text.replace(/"/g, "'");
            break;
        case 'singleToGuillemets':
            result = text.replace(/'([^']*)'/g, '«$1»');
            break;
        case 'doubleToGuillemets':
            result = text.replace(/"([^"]*)"/g, '«$1»');
            break;
        case 'ampToAmp':
            result = text.replace(/&amp;/g, '&');
            break;
        default:
            result = text;
    }
    return result.split('\n');
}

// Split transformations
function applySplit(lines, action) {
    const text = lines.join('\n');
    const separators = { splitComma: ',', splitDot: '.', splitSpace: ' ', splitTab: '\t' };
    const sep = separators[action];
    if (!sep) return lines;
    return text.split(sep).filter(function (line) { return line.trim(); });
}

// Sort transformations
function applySort(lines, action) {
    const filtered = lines.filter(function (l) { return l.trim(); });
    switch (action) {
        case 'sortAZ':
            filtered.sort(function (a, b) { return a.localeCompare(b); });
            break;
        case 'sortZA':
            filtered.sort(function (a, b) { return b.localeCompare(a); });
            break;
        case 'sortLengthAsc':
            filtered.sort(function (a, b) { return a.length - b.length; });
            break;
        case 'sortLengthDesc':
            filtered.sort(function (a, b) { return b.length - a.length; });
            break;
        case 'shuffle': {
            for (let i = filtered.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                const tmp = filtered[i];
                filtered[i] = filtered[j];
                filtered[j] = tmp;
            }
            break;
        }
    }
    return filtered;
}

// Remove transformations
function applyRemove(lines, action) {
    switch (action) {
        case 'removeDuplicates': {
            const seen = new Set();
            const out = [];
            for (let i = 0; i < lines.length; i++) {
                const key = lines[i].trim();
                if (!seen.has(key)) {
                    seen.add(key);
                    out.push(lines[i]);
                }
            }
            return out;
        }
        case 'removeEmpty':
            return lines.filter(function (l) { return l.trim(); });
        case 'noDefis':
            return lines.map(function (l) { return l.replace(/-/g, ''); });
        case 'removeNumbers':
            return lines.map(function (l) { return l.replace(/\d/g, ''); });
        case 'removeWordsEn':
            return lines.map(function (l) { return l.replace(/[a-zA-Z]/g, ''); });
        case 'removeWordsRu':
            return lines.map(function (l) { return l.replace(/[а-яА-ЯёЁ]/g, ''); });
        case 'removeWordsAll':
            return lines.map(function (l) { return l.replace(/[a-zA-Zа-яА-ЯёЁ]/g, ''); });
        case 'removeCharAll':
            return lines.map(function (l) { return l.replace(/[^\p{L}\p{N}_\s]/gu, ''); });
        case 'removeChar1':
            return lines.map(function (l) { return l.replace(/'/g, ''); });
        case 'removeChar2':
            return lines.map(function (l) { return l.replace(/"/g, ''); });
        case 'removeChar3':
            return lines.map(function (l) { return l.replace(/,/g, ''); });
        case 'removeChar4':
            return lines.map(function (l) { return l.replace(/\./g, ''); });
        case 'removeChar5':
            return lines.map(function (l) { return l.replace(/;/g, ''); });
        case 'removeSpaceClear':
            return lines.map(function (l) { return l.replace(/\s+/g, ' ').trim(); });
        case 'removeSpaceLtrim':
            return lines.map(function (l) { return l.replace(/^\s+/, ''); });
        case 'removeSpaceRtrim':
            return lines.map(function (l) { return l.replace(/\s+$/, ''); });
        case 'removeSpaceTrim':
            return lines.map(function (l) { return l.trim(); });
        case 'removeSpaceDuble':
            return lines.map(function (l) { return l.replace(/  +/g, ' '); });
        case 'removeSpaceAll':
            return lines.map(function (l) { return l.replace(/\s/g, ''); });
        case 'removeTagAll':
            return lines.map(function (l) { return l.replace(/<[^>]*>/g, ''); });
        case 'removeTagDiv':
            return lines.map(function (l) { return l.replace(/<\/?div[^>]*>/g, ''); });
        case 'removeTagP':
            return lines.map(function (l) { return l.replace(/<\/?p[^>]*>/g, ''); });
        case 'removeTagUl':
            return lines.map(function (l) { return l.replace(/<\/?ul[^>]*>/g, ''); });
        case 'removeTagLi':
            return lines.map(function (l) { return l.replace(/<\/?li[^>]*>/g, ''); });
        case 'removeTagTr':
            return lines.map(function (l) { return l.replace(/<\/?tr[^>]*>/g, ''); });
        case 'removeTagTd':
            return lines.map(function (l) { return l.replace(/<\/?td[^>]*>/g, ''); });
        case 'removeTagSpan':
            return lines.map(function (l) { return l.replace(/<\/?span[^>]*>/g, ''); });
        case 'removeTagI':
            return lines.map(function (l) { return l.replace(/<\/?i[^>]*>/g, ''); });
        case 'removeTagFont':
            return lines.map(function (l) { return l.replace(/<\/?font[^>]*>/g, ''); });
        case 'removeTagB':
            return lines.map(function (l) { return l.replace(/<\/?b[^>]*>/g, ''); });
        case 'removeTagStrong':
            return lines.map(function (l) { return l.replace(/<\/?strong[^>]*>/g, ''); });
        case 'removeTagEm':
            return lines.map(function (l) { return l.replace(/<\/?em[^>]*>/g, ''); });
        case 'removeTagA':
            return lines.map(function (l) { return l.replace(/<\/?a[^>]*>/g, ''); });
        case 'removeStartMarks':
            return lines.map(function (l) { return l.replace(/^[^\p{L}\p{N}\s]+/u, ''); });
        case 'removeEndMarks':
            return lines.map(function (l) { return l.replace(/[^\p{L}\p{N}\s]+$/u, ''); });
        case 'removeStartTab':
            return lines.map(function (l) { return l.replace(/^\t+/, ''); });
        case 'removeEndTab':
            return lines.map(function (l) { return l.replace(/\t+$/, ''); });
        case 'removeBeforeSpace':
            return lines.map(function (l) { return l.replace(/^\S+\s*/, ''); });
        case 'removeBeforeTab':
            return lines.map(function (l) { return l.replace(/^[^\t]*\t/, ''); });
        case 'removeAfterSpace':
            return lines.map(function (l) { return l.replace(/\s+\S*$/, ''); });
        case 'removeAfterTab':
            return lines.map(function (l) { return l.replace(/\t[^\t]*$/, ''); });
        default:
            return lines;
    }
}

// Set output format
function setOutputFormat(format) {
    state.currentFormat = format;
    safeSetStorage('textEditorFormat', format);
    const all = document.querySelectorAll('.format-btn');
    for (let i = 0; i < all.length; i++) {
        all[i].classList.remove('active');
    }
    const btnMap = {
        list: elements.listBtn,
        comma: elements.commaBtn,
        php: elements.phpBtn,
        js: elements.jsBtn,
        json: elements.jsonBtn
    };
    if (btnMap[format]) btnMap[format].classList.add('active');
    processTextInstant();
}

// Register a single menu button and its actions
function setupMenu(menuId, type) {
    const menu = document.getElementById(menuId);
    if (!menu) return;
    const items = menu.querySelectorAll('.dropdown-item[data-action]');
    for (let i = 0; i < items.length; i++) {
        const item = items[i];
        item.onclick = function (e) {
            e.stopPropagation();
            doAction(item.dataset.action, type);
            closeAllMenus();
        };
    }
}

// Bind all event handlers
function setupEvents() {
    elements.inputText.addEventListener('input', function () {
        saveToHistory(elements.inputText.value);
        processTextInstant();
    });
    elements.addPrefix.addEventListener('input', processTextInstant);
    elements.addSuffix.addEventListener('input', processTextInstant);

    elements.replaceBtn.onclick = function () { toggleMenu(elements.replaceMenu); };
    elements.splitBtn.onclick = function () { toggleMenu(elements.splitMenu); };
    elements.sortBtn.onclick = function () { toggleMenu(elements.sortMenu); };
    elements.removeBtn.onclick = function () { toggleMenu(elements.removeMenu); };

    document.addEventListener('click', function (e) {
        if (!e.target.closest('.tool-group')) closeAllMenus();
    });

    elements.listBtn.onclick = function () { setOutputFormat('list'); };
    elements.commaBtn.onclick = function () { setOutputFormat('comma'); };
    elements.phpBtn.onclick = function () { setOutputFormat('php'); };
    elements.jsBtn.onclick = function () { setOutputFormat('js'); };
    elements.jsonBtn.onclick = function () { setOutputFormat('json'); };

    elements.clearInputBtn.onclick = function () {
        saveToHistory(elements.inputText.value);
        elements.inputText.value = '';
        processTextInstant();
    };

    elements.copyResultBtn.onclick = async function () {
        const text = elements.resultText.textContent;
        try {
            if (navigator.clipboard && window.isSecureContext) {
                await navigator.clipboard.writeText(text);
            } else {
                const ta = document.createElement('textarea');
                ta.value = text;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                document.execCommand('copy');
                document.body.removeChild(ta);
            }
            elements.copyResultBtn.classList.add('copied');
            setTimeout(function () {
                elements.copyResultBtn.classList.remove('copied');
            }, 2000);
        } catch (e) {
            console.error('Copy failed:', e);
        }
    };

    elements.applyResultBtn.onclick = function () {
        const result = elements.resultText.textContent;
        saveToHistory(elements.inputText.value);
        elements.inputText.value = result;
        processTextInstant();
    };

    elements.undoBtn.onclick = undo;
    elements.redoBtn.onclick = redo;

    document.addEventListener('keydown', function (e) {
        const ctrl = e.ctrlKey || e.metaKey;
        if (!ctrl) return;
        if (e.code === 'KeyZ' && !e.shiftKey) {
            e.preventDefault();
            undo();
        } else if (e.code === 'KeyY' || (e.code === 'KeyZ' && e.shiftKey)) {
            e.preventDefault();
            redo();
        }
    });

    window.addEventListener('beforeunload', saveState);
}

// Boot the application
function init() {
    initElements();
    state.currentFormat = safeGetStorage('textEditorFormat') || 'list';
    const restored = loadState();
    setupEvents();
    setOutputFormat(state.currentFormat);
    if (restored) {
        updateUndoRedoButtons();
    }
    updateTextStats();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
