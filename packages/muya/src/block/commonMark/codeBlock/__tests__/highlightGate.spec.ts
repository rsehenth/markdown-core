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

function intersectAll() {
    for (const { callback, targets } of observers) {
        const entries = [...targets].map(target => ({ target, isIntersecting: true }));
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

    it('stops observing removed blocks and on destroy', async () => {
        const muya = await boot('```js\nlet a = 1\n```\n\n```py\nb = 2\n```\n');
        const gateObserver = observers.find(o => o.targets.size === 2);
        expect(gateObserver).toBeDefined();
        muya.editor.scrollPage!.firstChild!.remove();
        expect(gateObserver!.targets.size).toBe(1);
        muya.destroy();
        expect(gateObserver!.targets.size).toBe(0);
    });
});
