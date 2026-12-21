// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Muya } from '../../../../muya';

const bootedHosts: HTMLElement[] = [];

beforeEach(() => {
    window.MUYA_VERSION = 'test';
});

afterEach(() => {
    while (bootedHosts.length) {
        const host = bootedHosts.pop()!;
        host.remove();
    }
});

function bootMuya(markdown: string, options: Record<string, unknown> = {}): Muya {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const muya = new Muya(host, { markdown, ...options } as ConstructorParameters<typeof Muya>[1]);
    muya.init();
    bootedHosts.push(muya.domNode);
    return muya;
}

interface ICodeBlock {
    lang: string;
    detectedLanguage: string | null;
    domNode: HTMLElement;
    firstContentInDescendant: () => { blockName: string; updateLanguage?: (lang: string) => void; text: string };
    lastContentInDescendant: () => { text: string };
}

function codeBlockOf(muya: Muya): ICodeBlock {
    let target: ICodeBlock | null = null;
    const visit = (block: {
        constructor: { blockName?: string };
        children?: { forEach: (cb: (b: unknown) => void) => void };
    }) => {
        if (block.constructor.blockName === 'code-block')
            target ??= block as unknown as ICodeBlock;
        block.children?.forEach(b => visit(b as typeof block));
    };
    visit(muya.editor.scrollPage as unknown as Parameters<typeof visit>[0]);
    if (!target)
        throw new Error('code-block not found');
    return target;
}

const UNLABELED_JSON = '```\n{\n  "name": "markdown-core",\n  "private": true\n}\n```\n';

describe('automatic code-block language detection', () => {
    it('detects an unlabeled JSON block without touching the Markdown', async () => {
        const muya = bootMuya(UNLABELED_JSON, { codeBlockLanguageDetection: true });
        const before = muya.getMarkdown();
        const pre = muya.domNode.querySelector<HTMLElement>('pre.mu-code-block')!;

        await vi.waitFor(() => {
            expect(pre.dataset.detectedLanguage).toBe('json');
        }, { timeout: 4000 });

        const label = pre.querySelector<HTMLElement>('.mu-code-language-auto')!;
        expect(label.textContent).toContain('JSON');
        expect(label.textContent).toContain('Auto');
        expect(pre.classList.contains('mu-auto-language')).toBe(true);
        expect(codeBlockOf(muya).lang).toBe('');
        expect(muya.getMarkdown()).toBe(before);
        await vi.waitFor(() => {
            expect(pre.querySelectorAll('.mu-codeblock-content .token').length).toBeGreaterThan(0);
        }, { timeout: 4000 });
    });

    it('gives an explicitly declared language priority over detection', async () => {
        const muya = bootMuya('```js\n{\n  "name": "markdown-core"\n}\n```\n', {
            codeBlockLanguageDetection: true,
        });
        const pre = muya.domNode.querySelector<HTMLElement>('pre.mu-code-block')!;
        await new Promise(resolve => setTimeout(resolve, 80));
        expect(pre.dataset.detectedLanguage).toBeUndefined();
        expect(pre.querySelector('.mu-code-language-auto')).toBeNull();
        expect(codeBlockOf(muya).lang).toBe('js');
        expect(pre.querySelectorAll('.mu-codeblock-content .token').length).toBeGreaterThan(0);
    });

    it('treats ambiguous blocks as plain text', async () => {
        const muya = bootMuya('```\nkey: value\n```\n', { codeBlockLanguageDetection: true });
        const pre = muya.domNode.querySelector<HTMLElement>('pre.mu-code-block')!;
        await new Promise(resolve => setTimeout(resolve, 120));
        expect(pre.dataset.detectedLanguage).toBeUndefined();
        expect(pre.querySelector('.mu-code-language-auto')).toBeNull();
        expect(pre.classList.contains('mu-has-code-header')).toBe(false);
        expect(pre.querySelectorAll('.mu-codeblock-content .token').length).toBe(0);
    });

    it('leaves empty blocks as plain text without a header', async () => {
        const muya = bootMuya('```\n\n```\n', { codeBlockLanguageDetection: true });
        const pre = muya.domNode.querySelector<HTMLElement>('pre.mu-code-block')!;
        await new Promise(resolve => setTimeout(resolve, 80));
        expect(pre.dataset.detectedLanguage).toBeUndefined();
        expect(pre.querySelector('.mu-code-language-label')).toBeNull();
        expect(pre.classList.contains('mu-has-code-header')).toBe(false);
    });

    it('lets the user override the detected language through the language input', async () => {
        const muya = bootMuya(UNLABELED_JSON, { codeBlockLanguageDetection: true });
        const block = codeBlockOf(muya);
        const pre = block.domNode;
        await vi.waitFor(() => {
            expect(pre.dataset.detectedLanguage).toBe('json');
        }, { timeout: 4000 });

        const langInput = block.firstContentInDescendant();
        langInput.updateLanguage!('yaml');
        expect(block.lang).toBe('yaml');
        expect(block.detectedLanguage).toBeNull();
        expect(pre.dataset.detectedLanguage).toBeUndefined();
        expect(pre.querySelector('.mu-code-language-auto')).toBeNull();
        expect(pre.querySelector('.mu-code-language-label')).toBeNull();
        expect(pre.classList.contains('mu-has-code-header')).toBe(true);
        await vi.waitFor(() => {
            expect(muya.getMarkdown()).toContain('```yaml');
        }, { timeout: 2000 });

        langInput.updateLanguage!('');
        expect(block.lang).toBe('');
        await vi.waitFor(() => {
            expect(pre.dataset.detectedLanguage).toBe('json');
        }, { timeout: 4000 });
    });

    it('does not detect when the preference is disabled and reacts when re-enabled', async () => {
        const muya = bootMuya(UNLABELED_JSON, { codeBlockLanguageDetection: false });
        const pre = muya.domNode.querySelector<HTMLElement>('pre.mu-code-block')!;
        await new Promise(resolve => setTimeout(resolve, 120));
        expect(pre.dataset.detectedLanguage).toBeUndefined();
        expect(pre.querySelectorAll('.mu-codeblock-content .token').length).toBe(0);

        muya.setOptions({ codeBlockLanguageDetection: true });
        await vi.waitFor(() => {
            expect(pre.dataset.detectedLanguage).toBe('json');
        }, { timeout: 4000 });

        muya.setOptions({ codeBlockLanguageDetection: false });
        await vi.waitFor(() => {
            expect(pre.dataset.detectedLanguage).toBeUndefined();
            expect(pre.querySelectorAll('.mu-codeblock-content .token').length).toBe(0);
        }, { timeout: 4000 });
    });

    it('detects in read-only documents without changing the Markdown', async () => {
        const muya = bootMuya(UNLABELED_JSON, { codeBlockLanguageDetection: true, readOnly: true });
        const before = muya.getMarkdown();
        await vi.waitFor(() => {
            expect(muya.domNode.querySelector<HTMLElement>('pre.mu-code-block')!.dataset.detectedLanguage).toBe('json');
        }, { timeout: 4000 });
        expect(muya.getMarkdown()).toBe(before);
    });

    it('keeps the code text intact, including CRLF content', async () => {
        const muya = bootMuya('```\n{\r\n  "a": 1\r\n}\r\n```\n', { codeBlockLanguageDetection: true });
        const block = codeBlockOf(muya);
        await vi.waitFor(() => {
            expect(block.detectedLanguage).toBe('json');
        }, { timeout: 4000 });
        expect(block.lastContentInDescendant().text).toContain('{\r\n  "a": 1\r\n}');
    });

    it('switches between text gutters and wrapped span gutters live', async () => {
        const muya = bootMuya('```js\nconst a = 1\nconst b = 2\n```\n', {
            codeBlockLineNumbers: true,
            wrapCodeBlocks: false,
            codeBlockLanguageDetection: false,
        });
        const wrapper = muya.domNode.querySelector<HTMLElement>('.mu-line-numbers-rows')!;
        expect(wrapper.querySelector('.mu-line-numbers-text')!.textContent).toBe('1\n2');
        expect(wrapper.classList.contains('mu-line-numbers-span-mode')).toBe(false);

        muya.setOptions({ wrapCodeBlocks: true });
        expect(wrapper.classList.contains('mu-line-numbers-span-mode')).toBe(true);
        expect(wrapper.childElementCount).toBe(2);
        expect(wrapper.querySelectorAll('span').length).toBe(2);

        muya.setOptions({ wrapCodeBlocks: false });
        expect(wrapper.classList.contains('mu-line-numbers-span-mode')).toBe(false);
        expect(wrapper.childElementCount).toBe(1);
        expect(wrapper.querySelector('.mu-line-numbers-text')!.textContent).toBe('1\n2');
    });
});
