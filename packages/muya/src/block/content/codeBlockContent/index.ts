import type { IHighlight } from '../../../inline/model/types';
import type { Muya } from '../../../muya';
import type { IRenderCursor } from '../../../selection/types';
import type {
    CodeContentState,
    ICodeBlockState,
    IDiagramState,
    IFrontmatterState,
} from '../../../state/types';
import type CodeBlock from '../../commonMark/codeBlock';
import type Code from '../../commonMark/codeBlock/code';
import type HTMLPreview from '../../commonMark/html/htmlPreview';
import { CLASS_NAMES, HTML_TAGS, VOID_HTML_TAGS } from '../../../config';
import { hasSelectionEndpoint } from '../../../selection/dom';
import { ChangeSource } from '../../../types';
import { adjustOffset, escapeHTML, firstGraphemeLength, firstWordOfInfo, lastGraphemeLength, lineBounds } from '../../../utils';
import { computeLineCount, LINE_NUMBERS_SPAN_MODE_CLASS, syncLineNumbersSpans, syncLineNumbersText } from '../../../utils/codeBlockLineNumbers';
import { getHighlightHtml, MARKER_HASH } from '../../../utils/highlightHTML';
import { isLogLanguage, splitLogChunks } from '../../../utils/logChunks';
import prism, { loadedLanguages, transformAliasToOrigin, walkTokens } from '../../../utils/prism/index';
import { tabText } from '../../../utils/tab';
import Content from '../../base/content';
import { ScrollPage } from '../../scrollPage';

function checkAutoIndent(text: string, offset: number) {
    const pairStr = text.substring(offset - 1, offset + 1);

    return /^(?:\{\}|\[\]|\(\)|><)$/.test(pairStr);
}

function getIndentSpace(text: string, offset: number) {
    const [lineStart, lineEnd] = lineBounds(text, offset);
    const match = /^(\s*)\S/.exec(text.slice(lineStart, lineEnd));

    return match ? match[1] : '';
}

// Assigning identical innerHTML replaces caret text nodes and can freeze WebKit input.
// Keep unchanged nodes alive.
function replaceIfChanged(domNode: HTMLElement, html: string) {
    if (domNode.innerHTML !== html)
        domNode.innerHTML = html;
}

function parseSelector(str = '') {
    const REG_EXP = /(#|\.)([^#.]+)/;
    let tag = '';
    let id = '';
    let className = '';
    let isVoid = false;
    let cap;

    for (const tagName of HTML_TAGS) {
        if (
            str.startsWith(tagName)
            && (!str[tagName.length] || /#|\./.test(str[tagName.length]))
        ) {
            tag = tagName;
            if ((VOID_HTML_TAGS as readonly string[]).includes(tagName))
                isVoid = true;

            str = str.substring(tagName.length);
        }
    }

    if (tag !== '') {
        cap = REG_EXP.exec(str);
        while (cap && str.length) {
            if (cap[1] === '#')
                id = cap[2];
            else
                className = cap[2];

            str = str.substring(cap[0].length);
            cap = REG_EXP.exec(str);
        }
    }

    return { tag, id, className, isVoid };
}

interface ILogChunk {
    element: HTMLElement;
    start: number;
    text: string;
    // The final chunk also carries the break that makes a trailing newline reachable.
    suffix: string;
}

function highlightsWithin(highlights: IHighlight[], start: number, end: number): IHighlight[] {
    return highlights
        .filter(highlight => highlight.start < end && highlight.end > start)
        .map(highlight => ({
            ...highlight,
            start: Math.max(highlight.start, start) - start,
            end: Math.min(highlight.end, end) - start,
        }));
}

const LANG_HASH = {
    'html-block': 'html',
    'math-block': 'latex',
};

function hasStateMeta(
    state: CodeContentState,
): state is ICodeBlockState | IDiagramState | IFrontmatterState {
    return /code-block|diagram|frontmatter/.test(state.name);
}

class CodeBlockContent extends Content {
    private _initialLang: string;
    // True until the owning code block first nears the viewport; renders plain text meanwhile.
    public highlightDeferred = false;
    public override parent: Code | null = null;

    static override blockName = 'codeblock.content';

    static create(muya: Muya, state: CodeContentState) {
        const content = new CodeBlockContent(muya, state);

        return content;
    }

    private get _codeBlock(): CodeBlock | null {
        const owner = this.parent?.parent;
        return owner?.blockName === 'code-block' ? owner as CodeBlock : null;
    }

    // Info strings can include attributes; highlighting uses only their first word.
    // An explicit language always wins over the automatic detection.
    private get _lang() {
        const { _codeContainer: codeContainer } = this;
        const explicit = firstWordOfInfo(codeContainer ? codeContainer.lang : this._initialLang);
        if (explicit)
            return explicit;

        return this._codeBlock?.detectedLanguage ?? '';
    }

    private get _codeContainer() {
        return this.parent?.parent;
    }

    get outContainer() {
        const { _codeContainer: codeContainer } = this;

        return /code-block|frontmatter/.test(codeContainer!.blockName)
            ? codeContainer
            : codeContainer!.parent;
    }

    // Seeded at creation to avoid racing the preview’s initial async render.
    private _lastPreviewText: string;

    constructor(muya: Muya, state: CodeContentState) {
        super(muya, state.text);
        this._lastPreviewText = state.text;
        if (hasStateMeta(state))
            this._initialLang = state.meta.lang;
        else
            this._initialLang = LANG_HASH[state.name];

        this.classList = [...this.classList, 'mu-codeblock-content'];
        this.attributes.frontMatter = muya.i18n.t('Input Front Matter...');
        this.attributes.math = muya.i18n.t('Input Mathematical Formula...');
        this.highlightDeferred = state.name === 'code-block' && !!muya.visibilityGate?.enabled;
        this.createDomNode();
    }

    override getReadingSpans() {
        const owner = this.outContainer?.blockName;
        const visible = owner === 'code-block' || owner === 'frontmatter' || (owner === 'html-block' && this.muya.options.disableHtml);
        return visible ? [{ start: 0, end: this.text.length, text: this.text }] : [];
    }

    override getAnchor() {
        return this.outContainer;
    }

    private _updatePreviewIfHave(text: string) {
        // update() runs during the initial create pass before this block is
        // attached, when outContainer cannot resolve its parent chain.
        if (!this._codeContainer)
            return;
        // Repeated renders can race async diagram creation and leave its SVG unmounted.
        if (text === this._lastPreviewText)
            return;
        this._lastPreviewText = text;
        if (this.outContainer?.attachments?.length)
            (this.outContainer?.attachments?.head as HTMLPreview).update(text);
    }

    // A large log renders as line-aligned chunks, and only those near the viewport
    // hold token DOM: 10,000 lines would otherwise keep about 240,000 nodes.
    private _chunks: ILogChunk[] = [];
    private _revealed = new Set<number>();
    private _chunkHighlights: IHighlight[] = [];

    get revealedChunks(): HTMLElement[] | null {
        return this._chunks.length
            ? this._chunks.filter((_, index) => this._revealed.has(index)).map(({ element }) => element)
            : null;
    }

    private _renderChunks(parts: string[], highlights: IHighlight[], suffix: string): void {
        const domNode = this.domNode!;
        const { visibilityGate } = this.muya;
        // Native edits can merge or drop chunk elements.
        const reusable = this._chunks.length === parts.length
            && domNode.childNodes.length === parts.length
            && this._chunks.every(({ element }, index) => element === domNode.childNodes[index]);
        const elements = reusable
            ? this._chunks.map(({ element }) => element)
            : parts.map(() => document.createElement('span'));
        if (!reusable) {
            this._cancelChunks();
            domNode.replaceChildren(...elements);
        }

        let start = 0;
        this._chunkHighlights = highlights;
        this._chunks = parts.map((text, index) => {
            const chunk = {
                element: elements[index],
                start,
                text,
                suffix: index === parts.length - 1 ? suffix : '',
            };
            start += text.length;
            return chunk;
        });
        this._chunks.forEach((chunk, index) => {
            this._renderChunk(chunk, this._revealed.has(index));
            if (!reusable)
                visibilityGate.track(chunk.element, visible => this._setChunkRevealed(index, visible));
        });
    }

    private _renderChunk({ element, start, text, suffix }: ILogChunk, tokenize: boolean): void {
        this._renderCode(element, text, highlightsWithin(this._chunkHighlights, start, start + text.length), suffix, tokenize);
    }

    private _setChunkRevealed(index: number, revealed: boolean): void {
        const chunk = this._chunks[index];
        if (!chunk || revealed === this._revealed.has(index))
            return;
        const { element } = chunk;
        // Rendering replaces the text nodes a selection may end in.
        const holdsSelection = hasSelectionEndpoint(element);
        if (!revealed && holdsSelection)
            return;
        const state = holdsSelection ? this.muya.getSelectionState() : null;
        if (revealed)
            this._revealed.add(index);
        else
            this._revealed.delete(index);
        this._renderChunk(chunk, revealed);
        if (revealed)
            this.muya.semanticHighlights?.paintChunk(this, element);
        else
            this.muya.semanticHighlights?.clear(element);
        if (state)
            this.muya.setSelection(state);
    }

    private _cancelChunks(): void {
        for (const { element } of this._chunks) {
            this.muya.visibilityGate.cancel(element);
            this.muya.semanticHighlights.clear(element);
        }
        this._chunks = [];
    }

    /** Stops observing chunks when the block leaves the document. */
    releaseChunks(): void {
        this._cancelChunks();
        this._revealed.clear();
        this._chunkHighlights = [];
    }

    /** Without `highlights`, the block keeps the search highlights it currently shows. */
    override update(_cursor?: IRenderCursor, highlights: IHighlight[] = this.muya.editor.searchModule?.renderedHighlights(this) ?? []) {
        const { text } = this;
        const parentCode = this.parent as Code | null;
        if (parentCode?.copyButton && parentCode.parent?.blockName === 'code-block')
            parentCode.copyButton.hidden = !text;
        // A final newline lays out no line of its own, so the caret after it has
        // nowhere to sit (#5114). Appended after highlighting: Prism's
        // keep-markup drops empty elements. Wrapped: Chromium puts the caret
        // just before the <br>, and (content, childIndex) would read back as
        // text offset childIndex where (wrapper, 0) reads back as the text
        // length.
        const trailingBreak = text.endsWith('\n')
            ? `<span class="${CLASS_NAMES.MU_TRAILING_BREAK}"><br></span>`
            : '';

        const chunks = this._codeBlock && isLogLanguage(this._lang) ? splitLogChunks(text) : null;
        if (chunks) {
            this._renderChunks(chunks, highlights, trailingBreak);
        }
        else {
            this.releaseChunks();
            this._renderCode(this.domNode!, text, highlights, trailingBreak, !this.highlightDeferred);
        }
        this.muya.semanticHighlights?.refresh(this);

        this._updateLineNumbers(text);
        this._notifyCodeBlockContentChanged(text);
        // Re-render the math/diagram/html preview too; undo/redo reaches this
        // block only through update(), not inputHandler (#1632).
        this._updatePreviewIfHave(text);
    }

    private _renderCode(domNode: HTMLElement, text: string, highlights: IHighlight[], suffix: string, tokenize: boolean): void {
        const fullLengthLang = transformAliasToOrigin([this._lang])[0];
        const code = escapeHTML(getHighlightHtml(text, highlights, true))
            .replace(new RegExp(MARKER_HASH['<'], 'g'), '<')
            .replace(new RegExp(MARKER_HASH['>'], 'g'), '>')
            .replace(new RegExp(MARKER_HASH['"'], 'g'), '"')
            .replace(new RegExp(MARKER_HASH['\''], 'g'), '\'');

        if (
            tokenize
            && fullLengthLang
            && /\S/.test(code)
            && loadedLanguages.has(fullLengthLang)
        ) {
            const wrapper = document.createElement('div');
            wrapper.classList.add(`language-${fullLengthLang}`);
            wrapper.innerHTML = code;
            prism.highlightElement(wrapper, false, function (this: HTMLElement) {
                replaceIfChanged(domNode, this.innerHTML + suffix);
            });
        }
        else {
            replaceIfChanged(domNode, code + suffix);
        }
    }

    private _lastLineCount = -1;
    private _lineNumberMode: 'text' | 'spans' | null = null;

    private _notifyCodeBlockContentChanged(text: string, immediate = false) {
        const codeBlock = this.parent?.parent;
        if (codeBlock?.blockName === 'code-block') {
            const target = codeBlock as typeof codeBlock & {
                onContentChanged?: (text: string, immediate?: boolean) => void;
            };
            target.onContentChanged?.(text, immediate);
        }
    }

    public refreshLineNumbers(): void {
        this._updateLineNumbers(this.text, true);
    }

    private _updateLineNumbers(text: string, forceMode = false) {
        if (!this.muya.options.codeBlockLineNumbers)
            return;
        const wrapper = this.parent?.lineNumbersWrapper;
        if (wrapper == null)
            return;
        const wrap = !!this.muya.options.wrapCodeBlocks;
        const mode = wrap ? 'spans' : 'text';
        if (forceMode || this._lineNumberMode !== mode) {
            wrapper.textContent = '';
            wrapper.classList.toggle(LINE_NUMBERS_SPAN_MODE_CLASS, wrap);
            this._lineNumberMode = mode;
            this._lastLineCount = -1;
        }
        const count = computeLineCount(text);
        if (count !== this._lastLineCount) {
            if (mode === 'text')
                syncLineNumbersText(wrapper, count);
            else
                syncLineNumbersSpans(wrapper, count);
            this._lastLineCount = count;
        }
        if (mode === 'spans')
            this.muya.lineNumberLayout.schedule(this.domNode!, wrapper);
    }

    override inputHandler(event: Event): void {
        if (this.isComposed)
            return;

        const textContent = this.domNode!.textContent!;
        const { start, end } = this.getCursor()!;
        const { text } = this.autoPair(
            event,
            textContent,
            start,
            end,
            false,
            false,
            'codeblock.content',
        );
        this.text = text;
        this._notifyCodeBlockContentChanged(text);

        this._updatePreviewIfHave(text);

        this.setCursor(start!.offset, end!.offset, true);
    }

    override enterHandler(event: KeyboardEvent): void {
        event.preventDefault();

        if (event.shiftKey) {
            let cursorBlock;
            const nextContentBlock = this.nextContentInContext();
            if (nextContentBlock) {
                cursorBlock = nextContentBlock;
            }
            else {
                const newNodeState = {
                    name: 'paragraph',
                    text: '',
                };
                const newNode = ScrollPage.loadBlock(newNodeState.name).create(
                    this.muya,
                    newNodeState,
                );
                this.scrollPage?.append(newNode, ChangeSource.User);
                cursorBlock = newNode.firstChild;
            }
            const offset = adjustOffset(0, cursorBlock, event);
            cursorBlock.setCursor(offset, offset, true);

            return;
        }

        const indentation = tabText(this.muya.options.tabSize);
        const { start } = this.getCursor()!;
        const { text } = this;
        const autoIndent = checkAutoIndent(text, start.offset);
        const indent = getIndentSpace(text, start.offset);

        this.text
            = `${text.substring(0, start.offset)
            }\n${
                autoIndent ? `${indent + indentation}\n` : ''
            }${indent
            }${text.substring(start.offset)}`;

        let offset = start.offset + 1 + indent.length;

        if (autoIndent)
            offset += indentation.length;

        this.setCursor(offset, offset, true);
    }

    override tabHandler(event: KeyboardEvent): void {
        event.preventDefault();
        const { start, end } = this.getCursor()!;
        if (event.shiftKey || start.offset !== end.offset) {
            this.insertTab(event.shiftKey);
            return;
        }
        const { _lang: lang, text } = this;
        const isMarkupCodeContent = /markup|html|xml|svg|mathml/.test(lang);

        if (isMarkupCodeContent) {
            const lastWordBeforeCursor
                = text.substring(0, start.offset).split(/\s+/).pop() ?? '';
            const { tag, isVoid, id, className }
                = parseSelector(lastWordBeforeCursor);

            if (tag) {
                const preText = text.substring(
                    0,
                    start.offset - lastWordBeforeCursor.length,
                );
                const postText = text.substring(end.offset);
                let html = `<${tag}`;
                let startOffset = 0;
                let endOffset = 0;

                switch (tag) {
                    case 'img':
                        html += ' alt="" src=""';
                        startOffset = endOffset = html.length - 1;
                        break;

                    case 'input':
                        html += ' type="text"';
                        startOffset = html.length - 5;
                        endOffset = html.length - 1;
                        break;

                    case 'a':
                        html += ' href=""';
                        startOffset = endOffset = html.length - 1;
                        break;

                    case 'link':
                        html += ' rel="stylesheet" href=""';
                        startOffset = endOffset = html.length - 1;
                        break;
                }

                if (id)
                    html += ` id="${id}"`;

                if (className)
                    html += ` class="${className}"`;

                html += '>';

                if (startOffset === 0 && endOffset === 0)
                    startOffset = endOffset = html.length;

                if (!isVoid)
                    html += `</${tag}>`;

                this.text = preText + html + postText;
                this.setCursor(
                    startOffset + preText.length,
                    endOffset + preText.length,
                    true,
                );
            }
            else {
                this.insertTab();
            }
        }
        else {
            this.insertTab();
        }
    }

    override backspaceHandler(event: KeyboardEvent): void {
        const { start, end } = this.getCursor()!;
        if (start.offset === end.offset && start.offset === 0) {
            event.preventDefault();
            const { text, muya } = this;
            const state = {
                name: 'paragraph',
                text,
            };
            const newNode = ScrollPage.loadBlock(state.name).create(muya, state);
            this.outContainer!.replaceWith(newNode);
            const cursorBlock = newNode.lastContentInDescendant();

            return cursorBlock.setCursor(0, 0, true);
        }

        // Ctrl/Alt/Cmd+Backspace deletes a word or line: leave it to the browser (#5239).
        if (event.ctrlKey || event.altKey || event.metaKey)
            return;

        // Firefox needs manual deletion at a newline boundary.
        if (
            start.offset === end.offset
            && this.text[start.offset - 1] === '\n'
        ) {
            event.preventDefault();
            const { text } = this;
            this.text = text.substring(0, start.offset - 1) + text.substring(start.offset);
            this._updatePreviewIfHave(this.text);
            return this.setCursor(--start.offset, --end.offset, true);
        }
        // Firefox can misplace the caret at highlighted token boundaries; delete and restore it manually.
        if (start.offset === end.offset) {
            const { _lang: lang, text } = this;
            const fullLengthLang = transformAliasToOrigin([lang])[0];
            if (fullLengthLang && /\S/.test(text) && loadedLanguages.has(fullLengthLang)) {
                const tokens = prism.tokenize(text, prism.languages[fullLengthLang]);
                let offset = start.offset;
                let code = '';
                // Remove a whole character (grapheme cluster), not one UTF-16
                // code unit: half of an emoji's surrogate pair left in the text
                // crashes the next edit with "Invalid offset - splits unicode
                // bytes" (#4926).
                let removedLength = 0;

                walkTokens(tokens, (token) => {
                    if (typeof token.content === 'string') {
                        if (token.type === 'temp-text' && offset === firstGraphemeLength(token.content)) {
                            removedLength = offset;
                            token.content = token.content.substring(removedLength);
                        }
                        else if (token.type !== 'temp-text' && offset === token.length) {
                            removedLength = lastGraphemeLength(token.content);
                            token.content = token.content.substring(0, token.length - removedLength);
                        }
                    }
                    code += token.content;
                    offset -= token.length;
                });

                if (removedLength > 0) {
                    event.preventDefault();
                    this.text = code;
                    this._updatePreviewIfHave(this.text);
                    return this.setCursor(start.offset - removedLength, end.offset - removedLength, true);
                }
            }
        }
    }

    override keyupHandler(): void {
        if (this.isComposed)
            return;

        const { anchor, focus } = this.getCursor()!;
        const { anchor: oldAnchor, focus: oldFocus } = this.selection;

        if (
            anchor.offset !== oldAnchor?.offset
            || focus.offset !== oldFocus?.offset
        ) {
            this.setCursor(anchor.offset, focus.offset);
        }
    }
}

export default CodeBlockContent;
