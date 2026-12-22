// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Muya } from '../../muya';

const KINDS = ['success', 'warning', 'error', 'info'];
const muyas: Muya[] = [];
let registry: Map<string, Set<StaticRange>>;

beforeEach(() => {
    window.MUYA_VERSION = 'test';
    registry = new Map();
    // happy-dom has no Custom Highlight API; keep only what the painter uses.
    vi.stubGlobal('Highlight', class extends Set<StaticRange> {});
    vi.stubGlobal('CSS', { highlights: registry });
    vi.stubGlobal('StaticRange', class {
        constructor(init: StaticRangeInit) {
            Object.assign(this, init);
        }
    });
});

afterEach(() => {
    while (muyas.length)
        muyas.pop()!.destroy();
    vi.unstubAllGlobals();
});

function bootMuya(markdown: string, options: Record<string, unknown> = {}): Muya {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const muya = new Muya(host, {
        markdown,
        readOnly: true,
        semanticHighlighting: true,
        ...options,
    } as ConstructorParameters<typeof Muya>[1]);
    muya.init();
    muyas.push(muya);
    return muya;
}

function painted(): string[] {
    return KINDS.flatMap(kind => [...(registry.get(`mu-semantic-${kind}`) ?? [])].map((range) => {
        expect(range.startContainer).toBe(range.endContainer);
        return `${kind}:${range.startContainer.textContent!.slice(range.startOffset, range.endOffset)}`;
    }));
}

const REPORT = [
    '**Status:** PASS',
    '',
    '| Check | Error |',
    '| --- | --- |',
    '| Lint | **WARN** |',
    '| Old | ~~FAIL~~ |',
    '',
    '- **ERROR** refused',
    '',
].join('\n');

describe('reading-mode semantic highlights', () => {
    it('paints statuses without changing the DOM, the Markdown or the copied text', () => {
        const plain = bootMuya(REPORT, { semanticHighlighting: false });
        expect(painted()).toEqual([]);
        const muya = bootMuya(REPORT);
        expect(painted()).toEqual(['success:PASS', 'warning:WARN', 'error:ERROR']);
        expect(muya.domNode.innerHTML).toBe(plain.domNode.innerHTML);
        expect(muya.getMarkdown()).toBe(plain.getMarkdown());
    });

    it('follows the reading mode, the preference and the open document', () => {
        const muya = bootMuya(REPORT, { readOnly: false });
        expect(painted()).toEqual([]);
        muya.setReadOnly(true);
        expect(painted()).toHaveLength(3);
        muya.setOptions({ semanticHighlighting: false });
        expect(painted()).toEqual([]);
        muya.setOptions({ semanticHighlighting: true });
        expect(painted()).toHaveLength(3);
        muya.setContent('- INFO: second document\n');
        expect(painted()).toEqual(['info:INFO']);
        muya.setReadOnly(false);
        expect(painted()).toEqual([]);
    });

    it('colours plain and log blocks but leaves programming languages to Prism', () => {
        bootMuya('```log\nERROR refused\n```\n\n```text\nWARN slow\n```\n\n```js\nERROR: label\n```\n', {
            codeBlockLanguageDetection: false,
        });
        expect(painted()).toEqual(['warning:WARN', 'error:ERROR']);
    });

    it('colours every level of a log longer than one painting pass', () => {
        const muya = bootMuya(`\`\`\`text\n${'ERROR refused\n'.repeat(2500)}\`\`\`\n`);
        expect(painted()).toHaveLength(2500);
        muya.search('refused');
        expect(painted()).toHaveLength(2500);
        muya.setReadOnly(false);
        expect(painted()).toEqual([]);
    });

    it('repaints a block once when search re-renders it', () => {
        const muya = bootMuya('- PASS: login\n');
        muya.search('login');
        expect(painted()).toEqual(['success:PASS']);
    });
});
