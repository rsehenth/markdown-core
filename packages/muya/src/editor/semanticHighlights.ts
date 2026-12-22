import type Content from '../block/base/content';
import type CodeBlock from '../block/commonMark/codeBlock';
import type CodeBlockContent from '../block/content/codeBlockContent';
import type { Muya } from '../muya';
import type { SemanticContext, SemanticKind } from '../utils/semanticStatus';
import { CLASS_NAMES } from '../config';
import { isLogLanguage } from '../utils/logChunks';
import { findStatuses, mayContainStatus } from '../utils/semanticStatus';

// Struck text no longer states a status; hidden markers are not visible text.
const IGNORED_TEXT = `.${CLASS_NAMES.MU_HIDE}, del`;
// Bounds one painting pass. Large logs paint chunk by chunk, so they stay below it.
const MAX_STATUSES_PER_PASS = 2000;

interface IPaintedRange {
    kind: SemanticKind;
    range: StaticRange;
}

function contextOf(content: Content): SemanticContext | null {
    const { parent } = content;
    switch (content.blockName) {
        case 'table.cell.content':
            // The first row holds column titles such as "Error" or "Status".
            return content.closestBlock('table.row')?.prev ? 'cell' : null;
        case 'paragraph.content':
            return (parent?.parent?.blockName ?? '').endsWith('list-item') ? 'list' : 'paragraph';
        case 'codeblock.content': {
            const owner = parent?.parent;
            return owner?.blockName === 'code-block'
                && isLogLanguage((owner as CodeBlock).displayLanguage)
                ? 'log'
                : null;
        }
        default:
            return null;
    }
}

function highlightFor(kind: SemanticKind): Highlight {
    const name = `mu-semantic-${kind}`;
    let highlight = CSS.highlights.get(name);
    if (!highlight) {
        highlight = new Highlight();
        CSS.highlights.set(name, highlight);
    }
    return highlight;
}

/**
 * Colours status tokens in reading mode through the CSS Custom Highlight API.
 * The document DOM, selection, clipboard and Markdown are never touched.
 */
export class SemanticHighlights {
    // Keyed by the painted element: a block's content, or one chunk of a large log.
    private _painted = new Map<HTMLElement, IPaintedRange[]>();
    private _supported = typeof Highlight !== 'undefined' && typeof CSS !== 'undefined' && 'highlights' in CSS;

    constructor(private _muya: Muya) {}

    /** Call after a block's DOM is rendered; its previous ranges are stale by then. */
    refresh(content: Content): void {
        if (!this._supported || !content.domNode)
            return;
        const { highlightDeferred, revealedChunks } = content as CodeBlockContent;
        this._muya.visibilityGate.cancel(content.domNode);
        this.clear(content.domNode);
        if (revealedChunks) {
            for (const chunk of revealedChunks)
                this.paintChunk(content, chunk);
            return;
        }
        const context = this._isActive && mayContainStatus(content.text) ? contextOf(content) : null;
        if (!context)
            return;
        if (context !== 'log') {
            this._muya.visibilityGate.whenVisible(content.domNode, () => this._paint(content.domNode!, context));
            return;
        }
        // A deferred code block refreshes again when its own gate reveals it.
        if (!highlightDeferred)
            this._paint(content.domNode, context);
    }

    /** Repaints one chunk of a large log; the other chunks keep their ranges. */
    paintChunk(content: Content, chunk: HTMLElement): void {
        this.clear(chunk);
        const context = this._supported && this._isActive && contextOf(content);
        if (context)
            this._paint(chunk, context);
    }

    reset(): void {
        for (const root of [...this._painted.keys()])
            this.clear(root);
    }

    /** Drops the ranges of an element whose text nodes are being replaced or removed. */
    clear(root: HTMLElement): void {
        for (const { kind, range } of this._painted.get(root) ?? [])
            highlightFor(kind).delete(range);
        this._painted.delete(root);
    }

    private get _isActive(): boolean {
        const { isReadOnly, options } = this._muya;
        return isReadOnly && !!options.semanticHighlighting;
    }

    private _paint(root: HTMLElement, context: SemanticContext): void {
        const nodes: { node: Text; start: number }[] = [];
        let text = '';
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
            const node = walker.currentNode as Text;
            if (node.parentElement?.closest(IGNORED_TEXT))
                continue;
            nodes.push({ node, start: text.length });
            text += node.data;
        }

        const painted: IPaintedRange[] = [];
        let index = 0;
        // Statuses and nodes are both in document order, so one forward pass maps them.
        const locate = (offset: number, isEnd: boolean) => {
            while (index + 1 < nodes.length && nodes[index + 1].start + (isEnd ? 1 : 0) <= offset)
                index++;
            return { node: nodes[index].node, offset: offset - nodes[index].start };
        };
        for (const { start, end, kind } of findStatuses(text, context, MAX_STATUSES_PER_PASS)) {
            const from = locate(start, false);
            const to = locate(end, true);
            const range = new StaticRange({
                startContainer: from.node,
                startOffset: from.offset,
                endContainer: to.node,
                endOffset: to.offset,
            });
            highlightFor(kind).add(range);
            painted.push({ kind, range });
        }
        if (painted.length)
            this._painted.set(root, painted);
    }
}
