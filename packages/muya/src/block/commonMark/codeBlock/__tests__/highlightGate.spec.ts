// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// happy-dom has no layout, so the gate would run every callback immediately.
// Pretend layout exists and drive intersections by hand.
vi.mock('../../../../utils/layoutSupport', () => ({ hasDomLayout: () => true }));

type TCallback = (entries: Array<{ target: Element; isIntersecting: boolean }>) => void;
const observers: Array<{ callback: TCallback; targets: Set<Element> }> = [];

class FakeIntersectionObserver {
    private _entry: { callback: TCallback; targets: Set<Element> };
    constructor(callback: TCallback) {
        this._entry = { callback, targets: new Set() };
        observers.push(this._entry);
    }

    observe(target: Element) {
        this._entry.targets.add(target);
    }

    unobserve(target: Element) {
        this._entry.targets.delete(target);
    }

    disconnect() {
        this._entry.targets.clear();
    }
}

function intersectAll(only: (target: Element) => boolean = () => true, isIntersecting = true) {
    for (const { callback, targets } of observers) {
        const entries = [...targets].filter(only).map(target => ({ target, isIntersecting }));
        if (entries.length)
            callback(entries);
    }
}

async function settle(): Promise<void> {
    for (let i = 0; i < 5; i++)
        await Promise.resolve();
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    for (let i = 0; i < 5; i++)
        await Promise.resolve();
}

const hosts: HTMLElement[] = [];

beforeEach(() => {
    observers.length = 0;
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    window.MUYA_VERSION = 'test';
});

afterEach(() => {
    while (hosts.length)
        hosts.pop()!.remove();
    vi.unstubAllGlobals();
});

async function boot(markdown: string) {
    const { Muya } = await import('../../../../muya');
    const host = document.createElement('div');
    document.body.appendChild(host);
    const muya = new Muya(host, { markdown } as ConstructorParameters<typeof Muya>[1]);
    muya.init();
    hosts.push(muya.domNode);
    return muya;
}

const tokens = (root: HTMLElement) => root.querySelectorAll('.mu-codeblock-content span.token').length;

describe('offscreen code block highlighting', () => {
    it('renders plain text until the block nears the viewport, then highlights once', async () => {
        const markdown = '```js\nconst answer = 42\n```\n';
        const muya = await boot(markdown);
        await settle();
        expect(muya.visibilityGate.enabled).toBe(true);
        expect(tokens(muya.domNode)).toBe(0);
        expect(muya.domNode.querySelector('.mu-codeblock-content')!.textContent).toBe('const answer = 42');

        intersectAll();
        await vi.waitFor(() => expect(tokens(muya.domNode)).toBeGreaterThan(0));
        // Highlighting is presentation only: the Markdown source is unchanged.
        expect(muya.getMarkdown()).toBe(markdown);
    });

    it('keeps search matches when a found block is revealed', async () => {
        const muya = await boot('```js\nconst answer = 42\n```\n');
        const marks = () => muya.domNode.querySelectorAll('.mu-highlight, .mu-selection').length;
        muya.search('answer');
        expect(marks()).toBe(1);
        intersectAll();
        await vi.waitFor(() => expect(tokens(muya.domNode)).toBeGreaterThan(0));
        expect(marks()).toBe(1);
        muya.search('');
        expect(marks()).toBe(0);
    });

    it('keeps a selection that ends in a block when it is revealed', async () => {
        const muya = await boot('intro\n\n```js\nconst answer = 42\n```\n');
        const { scrollPage, selection } = muya.editor;
        const first = scrollPage!.firstContentInDescendant()!;
        const code = scrollPage!.lastContentInDescendant()!;
        selection.setSelection({
            kind: 'text',
            anchor: { path: first.path, offset: 1 },
            focus: { path: code.path, offset: 5 },
        } as Parameters<typeof selection.setSelection>[0]);
        const before = muya.getSelectionState();
        intersectAll();
        await vi.waitFor(() => expect(tokens(muya.domNode)).toBeGreaterThan(0));
        expect(code.domNode!.contains(document.getSelection()!.focusNode)).toBe(true);
        expect(muya.getSelectionState()).toEqual(before);
    });

    it('stops observing removed blocks and on destroy', async () => {
        const muya = await boot('```js\nlet a = 1\n```\n\n```py\nb = 2\n```\n');
        const gateObserver = observers.find(o => o.targets.size === 2);
        expect(gateObserver).toBeDefined();
        muya.editor.scrollPage!.firstChild!.remove();
        expect(gateObserver!.targets.size).toBe(1);
        muya.destroy();
        expect(gateObserver!.targets.size).toBe(0);
    });

    describe('large logs', () => {
        const lines = Array.from({ length: 1200 }, (_, i) => `2026-12-22 10:00:00 INFO line ${i}`);
        const markdown = `\`\`\`log\n${lines.join('\n')}\n\`\`\`\n`;
        const chunksOf = (muya: { domNode: HTMLElement }) =>
            [...muya.domNode.querySelector('.mu-codeblock-content')!.children] as HTMLElement[];

        async function bootLog() {
            const muya = await boot(markdown);
            // The block nears the viewport first; its chunks are observed from then on.
            intersectAll(target => target.tagName === 'PRE');
            await vi.waitFor(() => expect(chunksOf(muya).length).toBe(6));
            return muya;
        }

        it('tokenizes only the chunks near the viewport', async () => {
            const muya = await bootLog();
            expect(tokens(muya.domNode)).toBe(0);
            const target = chunksOf(muya)[3];
            intersectAll(element => element === target);
            expect(chunksOf(muya).map(chunk => chunk.querySelector('.token') !== null))
                .toEqual([false, false, false, true, false, false]);
            expect(muya.domNode.querySelector('.mu-codeblock-content')!.textContent).toBe(lines.join('\n'));
            expect(muya.getMarkdown()).toBe(markdown);
        });

        it('keeps a selection inside a chunk while it is tokenized', async () => {
            const muya = await bootLog();
            const offset = lines.slice(0, 700).join('\n').length;
            muya.editor.scrollPage!.lastContentInDescendant()!.setCursor(offset - 3, offset);
            const before = muya.getSelectionState();
            const target = chunksOf(muya)[3];
            expect(target.contains(document.getSelection()!.anchorNode)).toBe(true);
            intersectAll(element => element === target);
            expect(target.querySelector('.token')).not.toBeNull();
            expect(muya.getSelectionState()).toEqual(before);
            expect(document.getSelection()!.toString()).toBe('699');
        });

        it('returns chunks to plain text when they leave', async () => {
            const muya = await bootLog();
            intersectAll(element => element.tagName === 'SPAN');
            const tokenCount = tokens(muya.domNode);
            const target = chunksOf(muya)[1];
            intersectAll(element => element === target, false);
            expect(target.children.length).toBe(0);
            expect(tokens(muya.domNode)).toBeLessThan(tokenCount);
            expect(muya.domNode.querySelector('.mu-codeblock-content')!.textContent).toBe(lines.join('\n'));
        });

        it('re-renders only the edited chunk and keeps revealed tokens', async () => {
            const muya = await bootLog();
            const [first, second] = chunksOf(muya);
            intersectAll(element => element === first || element === second);
            const [firstToken, secondToken] = [first, second].map(chunk => chunk.querySelector('.token'));
            const content = muya.editor.scrollPage!.firstChild!.isParent()
                && muya.editor.scrollPage!.lastContentInDescendant()!;
            if (!content)
                throw new Error('Expected log content');
            content.text = content.text.replace('line 0', 'line zero');
            content.update();
            expect(chunksOf(muya)[0].textContent).toContain('line zero');
            expect(chunksOf(muya)[0].querySelector('.token')).not.toBe(firstToken);
            expect(chunksOf(muya)[1].querySelector('.token')).toBe(secondToken);
        });

        it('shows search matches in chunks that are still plain and redraws them after a mode change', async () => {
            const muya = await bootLog();
            const marks = () => muya.domNode.querySelectorAll('.mu-highlight, .mu-selection').length;
            muya.search('line 1100');
            expect(marks()).toBe(1);
            muya.setReadOnly(true);
            expect(marks()).toBe(1);
            muya.search('');
            expect(marks()).toBe(0);
        });

        it('stops observing the chunks of a removed log', async () => {
            const muya = await bootLog();
            const watched = () => observers.reduce((sum, { targets }) =>
                sum + [...targets].filter(target => target.tagName === 'SPAN').length, 0);
            expect(watched()).toBe(6);
            muya.editor.scrollPage!.firstChild!.remove();
            expect(watched()).toBe(0);
        });
    });
});
