import type Content from '../block/base/content';
import type CodeBlock from '../block/commonMark/codeBlock';
import type { Muya } from '../muya';
import type { SemanticContext, SemanticKind } from '../utils/semanticStatus';
import { CLASS_NAMES } from '../config';
import { findStatuses, mayContainStatus } from '../utils/semanticStatus';

const PLAIN_TEXT_LANGUAGES = new Set(['', 'text', 'txt', 'plain', 'plaintext', 'log', 'logs', 'output']);
// Struck text no longer states a status; hidden markers are not visible text.
const IGNORED_TEXT = `.${CLASS_NAMES.MU_HIDE}, del`;
// shortcut: only the first 2,000 levels of one log block are coloured, window by
// viewport if larger logs need full coverage.
const MAX_STATUSES_PER_BLOCK = 2000;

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
                && PLAIN_TEXT_LANGUAGES.has((owner as CodeBlock).displayLanguage.toLowerCase())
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
    private _painted = new Map<Content, IPaintedRange[]>();
    private _supported = typeof Highlight !== 'undefined' && typeof CSS !== 'undefined' && 'highlights' in CSS;

    constructor(private _muya: Muya) {}

    /** Call after a block's DOM is rendered; its previous ranges are stale by then. */
    refresh(content: Content): void {
        if (!this._supported || !content.domNode)
            return;
        this._clear(content);
        const { isReadOnly, options, visibilityGate } = this._muya;
        if (!isReadOnly || !options.semanticHighlighting || !mayContainStatus(content.text))
            return;
        const context = contextOf(content);
        if (!context)
            return;
        if (context !== 'log')
            visibilityGate.whenVisible(content.domNode, () => this._paint(content, context));
        // A deferred code block refreshes again when its own gate reveals it.
        else if (!(content as Content & { highlightDeferred?: boolean }).highlightDeferred)
            this._paint(content, context);
    }

    reset(): void {
        for (const content of [...this._painted.keys()])
            this._clear(content);
    }

    private _clear(content: Content): void {
        this._muya.visibilityGate.cancel(content.domNode!);
        for (const { kind, range } of this._painted.get(content) ?? [])
            highlightFor(kind).delete(range);
        this._painted.delete(content);
    }

    private _paint(content: Content, context: SemanticContext): void {
        const nodes: { node: Text; start: number }[] = [];
        let text = '';
        const walker = document.createTreeWalker(content.domNode!, NodeFilter.SHOW_TEXT);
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
        for (const { start, end, kind } of findStatuses(text, context, MAX_STATUSES_PER_BLOCK)) {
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
            this._painted.set(content, painted);
    }
}
