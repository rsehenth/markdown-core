import { CLASS_NAMES } from '../config';
import { hasDomLayout } from './layoutSupport';

// A trailing newline counts as an empty visible row. Count without allocating
// a match array because large code blocks update on every keystroke.
const LF = 10;

export function computeLineCount(text: string): number {
    let count = 1;
    for (let i = 0; i < text.length; i++) {
        if (text.charCodeAt(i) === LF)
            count++;
    }
    return count;
}

export const LINE_NUMBERS_ROWS_CLASS = 'mu-line-numbers-rows';
export const LINE_NUMBERS_TEXT_CLASS = 'mu-line-numbers-text';
export const LINE_NUMBERS_SPAN_MODE_CLASS = 'mu-line-numbers-span-mode';

export function lineNumbersWrapperHTML(): string {
    return `<span class="${LINE_NUMBERS_ROWS_CLASS}" contenteditable="false" aria-hidden="true"></span>`;
}

const lineNumbersTextCache = new Map<number, string>();
const LINE_NUMBERS_TEXT_CACHE_LIMIT = 256;

export function lineNumbersText(count: number): string {
    if (count <= 2000) {
        const cached = lineNumbersTextCache.get(count);
        if (cached !== undefined)
            return cached;
    }
    const lines = Array.from({ length: count }, (_, index) => String(index + 1));
    const text = lines.join('\n');
    if (count <= 2000) {
        lineNumbersTextCache.set(count, text);
        if (lineNumbersTextCache.size > LINE_NUMBERS_TEXT_CACHE_LIMIT)
            lineNumbersTextCache.delete(lineNumbersTextCache.keys().next().value!);
    }
    return text;
}

// Non-wrapping blocks use one text node instead of one element per line.
export function syncLineNumbersText(wrapper: HTMLElement, count: number): void {
    const text = lineNumbersText(count);
    let span = wrapper.firstElementChild as HTMLElement | null;
    if (!span || wrapper.childElementCount !== 1 || !span.classList.contains(LINE_NUMBERS_TEXT_CLASS)) {
        wrapper.textContent = '';
        span = wrapper.ownerDocument.createElement('span');
        span.className = `${LINE_NUMBERS_TEXT_CLASS}`;
        wrapper.appendChild(span);
    }
    if (span.textContent !== text)
        span.textContent = text;
}

// Update only the span-count delta; unchanged line counts preserve existing nodes.
export function syncLineNumbersSpans(wrapper: HTMLElement, count: number): void {
    let current = wrapper.childElementCount;
    while (current < count) {
        wrapper.appendChild(wrapper.ownerDocument.createElement('span'));
        current++;
    }
    while (current > count) {
        wrapper.lastElementChild!.remove();
        current--;
    }
}

// Viewport tops of the logical lines in `codeEl`, in order. Lines at the end
// with nothing to measure are left out.
function measureLineTops(codeEl: HTMLElement): number[] {
    const text = codeEl.textContent ?? '';

    const lineStarts: number[] = [0];
    for (let i = 0; i < text.length; i++) {
        if (text.charCodeAt(i) === LF)
            lineStarts.push(i + 1);
    }

    const walker = document.createTreeWalker(codeEl, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const tops: number[] = [];

    let nodeStart = 0;
    let node = walker.nextNode() as Text | null;

    while (node !== null && tops.length < lineStarts.length) {
        const nodeEnd = nodeStart + node.data.length;

        // A line beginning at nodeEnd belongs to the next text node.
        while (tops.length < lineStarts.length && lineStarts[tops.length] < nodeEnd) {
            const offsetInNode = lineStarts[tops.length] - nodeStart;
            range.setStart(node, offsetInNode);
            // A caret position on an empty line has no client rect (#5294), so
            // an empty line is measured by its own newline.
            if (node.data.charCodeAt(offsetInNode) === LF)
                range.setEnd(node, offsetInNode + 1);
            else
                range.collapse(true);
            tops.push(range.getBoundingClientRect().top);
        }

        nodeStart = nodeEnd;
        node = walker.nextNode() as Text | null;
    }

    // The line after a final "\n" has no text of its own; CodeBlockContent
    // renders a trailing break there to give it a line box.
    const trailingBreak = codeEl.querySelector(`.${CLASS_NAMES.MU_TRAILING_BREAK}`);
    if (trailingBreak !== null && tops.length === lineStarts.length - 1)
        tops.push(trailingBreak.getBoundingClientRect().top);

    return tops;
}

interface ILineNumberLayout {
    tops: number[];
}

function computeLineNumberLayout(wrapper: HTMLElement, codeEl: HTMLElement): ILineNumberLayout {
    const spanCount = wrapper.childElementCount;
    if (spanCount === 0)
        return { tops: [] };

    const measured = measureLineTops(codeEl);
    const measuredCount = Math.min(measured.length, spanCount);
    const tops: number[] = [];
    // Anchor to the first text line, not the wrapper top, to cancel line-box leading.
    for (let i = 0; i < measuredCount; i++)
        tops.push(measured[i] - measured[0]);

    // Unmeasurable empty lines stack by line-height; the first stays at the gutter top.
    if (measuredCount < spanCount) {
        const lineH = Number.parseFloat(getComputedStyle(wrapper).lineHeight) || 24;
        for (let i = measuredCount; i < spanCount; i++) {
            const prevTop = i > 0 ? tops[i - 1] : 0;
            tops.push(i > 0 ? prevTop + lineH : 0);
        }
    }
    return { tops };
}

function applyLineNumberLayout(wrapper: HTMLElement, layout: ILineNumberLayout): void {
    const spans = wrapper.children;
    for (let i = 0; i < layout.tops.length && i < spans.length; i++)
        (spans[i] as HTMLElement).style.top = `${layout.tops[i]}px`;
}

// Align numbers to visual line tops in wrap mode. Call after layout, via requestAnimationFrame.
export function repositionLineNumberSpans(
    wrapper: HTMLElement,
    codeEl: HTMLElement,
): void {
    if (wrapper.childElementCount === 0)
        return;
    applyLineNumberLayout(wrapper, computeLineNumberLayout(wrapper, codeEl));
}

interface ILineNumberTarget {
    codeEl: HTMLElement;
    wrapper: HTMLElement;
}

// One observer per editor for wrapped blocks: offscreen blocks are neither
// measured nor observed for resizes, and all visible measurements batch in a
// single animation frame.
export class LineNumberLayoutManager {
    private _targets = new Map<HTMLElement, ILineNumberTarget>();
    private _visible = new Set<HTMLElement>();
    private _dirty = new Set<HTMLElement>();
    private _intersectionObserver: IntersectionObserver | null = null;
    private _resizeObserver: ResizeObserver | null = null;
    private _raf = 0;
    private _hasLayout = hasDomLayout();
    private _supportsIntersection = typeof IntersectionObserver !== 'undefined' && this._hasLayout;
    private _supportsResize = typeof ResizeObserver !== 'undefined' && this._hasLayout;

    constructor() {
        if (this._supportsIntersection) {
            this._intersectionObserver = new IntersectionObserver(
                entries => this._onIntersect(entries),
                { rootMargin: '200px 0px', scrollMargin: '200px 0px' },
            );
        }
        if (this._supportsResize) {
            this._resizeObserver = new ResizeObserver((entries) => {
                for (const entry of entries) {
                    const codeEl = entry.target as HTMLElement;
                    if (this._visible.has(codeEl))
                        this._dirty.add(codeEl);
                }
                this._scheduleFlush();
            });
        }
    }

    observe(codeEl: HTMLElement, wrapper: HTMLElement): void {
        const existing = this._targets.get(codeEl);
        if (existing) {
            existing.wrapper = wrapper;
            return;
        }
        this._targets.set(codeEl, { codeEl, wrapper });
        if (this._intersectionObserver) {
            this._intersectionObserver.observe(codeEl);
        }
        else {
            this._visible.add(codeEl);
            this._resizeObserver?.observe(codeEl);
        }
    }

    unobserve(codeEl: HTMLElement): void {
        this._targets.delete(codeEl);
        this._visible.delete(codeEl);
        this._dirty.delete(codeEl);
        this._intersectionObserver?.unobserve(codeEl);
        this._resizeObserver?.unobserve(codeEl);
    }

    schedule(codeEl: HTMLElement, wrapper: HTMLElement): void {
        const target = this._targets.get(codeEl);
        if (!target) {
            this.observe(codeEl, wrapper);
        }
        else if (target.wrapper !== wrapper) {
            target.wrapper = wrapper;
        }
        if (this._visible.has(codeEl)) {
            this._dirty.add(codeEl);
            this._scheduleFlush();
        }
    }

    reset(): void {
        for (const codeEl of this._targets.keys()) {
            this._intersectionObserver?.unobserve(codeEl);
            this._resizeObserver?.unobserve(codeEl);
        }
        this._targets.clear();
        this._visible.clear();
        this._dirty.clear();
        if (this._raf) {
            cancelAnimationFrame(this._raf);
            this._raf = 0;
        }
    }

    destroy(): void {
        this.reset();
        this._intersectionObserver?.disconnect();
        this._resizeObserver?.disconnect();
        this._intersectionObserver = null;
        this._resizeObserver = null;
    }

    private _onIntersect(entries: IntersectionObserverEntry[]): void {
        for (const entry of entries) {
            const codeEl = entry.target as HTMLElement;
            if (entry.isIntersecting) {
                this._visible.add(codeEl);
                this._resizeObserver?.observe(codeEl);
                this._dirty.add(codeEl);
            }
            else {
                this._visible.delete(codeEl);
                this._dirty.delete(codeEl);
                this._resizeObserver?.unobserve(codeEl);
            }
        }
        this._scheduleFlush();
    }

    private _scheduleFlush(): void {
        if (this._raf || this._dirty.size === 0)
            return;
        this._raf = requestAnimationFrame(() => {
            this._raf = 0;
            this._flush();
        });
    }

    private _flush(): void {
        if (this._dirty.size === 0)
            return;
        const entries: { wrapper: HTMLElement; layout: ILineNumberLayout }[] = [];
        for (const codeEl of this._dirty) {
            const target = this._targets.get(codeEl);
            const wrapper = target?.wrapper;
            if (!target || !wrapper || !codeEl.isConnected || !wrapper.isConnected)
                continue;
            entries.push({ wrapper, layout: computeLineNumberLayout(wrapper, codeEl) });
        }
        this._dirty.clear();
        for (const { wrapper, layout } of entries)
            applyLineNumberLayout(wrapper, layout);
    }
}
