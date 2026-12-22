import type { Muya } from '../../../muya';
import type { ICodeBlockState } from '../../../state/types';
import type Content from '../../base/content';
import type { TBlockPath } from '../../types';
import diff from 'fast-diff';
import { hasSelectionEndpoint } from '../../../selection/dom';
import { ChangeSource } from '../../../types';
import { diffToTextOp, firstWordOfInfo } from '../../../utils';
import { operateClassName } from '../../../utils/dom';
import { labelForLanguage } from '../../../utils/languageDetection';
import logger from '../../../utils/logger';
import { loadedLanguages, loadLanguage, transformAliasToOrigin } from '../../../utils/prism';
import Parent from '../../base/parent';
import { ScrollPage } from '../../scrollPage';

const debug = logger('codeblock:');

// Must match CodeBlockContent.update() so grammar-change detection agrees with rendering.
function renderedGrammarFor(infoString: string): string {
    const language = firstWordOfInfo(infoString);
    if (!language)
        return '';
    const resolved = transformAliasToOrigin([language])[0];

    return resolved && loadedLanguages.has(resolved) ? resolved : '';
}

class CodeBlock extends Parent {
    public meta: ICodeBlockState['meta'];
    static override blockName = 'code-block';

    // The grammar the content was last rendered with, so a language change that
    // does not change the rendering skips the rebuild.
    private _renderedGrammar: string | undefined;
    private _detectedLanguage: string | null = null;
    private _languageLabel: HTMLElement | null = null;
    private _lastContentTextForDetection: string | null = null;

    static create(muya: Muya, state: ICodeBlockState) {
        const codeBlock = new CodeBlock(muya, state);
        const { lang } = state.meta;

        const langInput = ScrollPage.loadBlock('language-input').create(
            muya,
            state,
        );
        const code = ScrollPage.loadBlock('code').create(muya, state);

        codeBlock.append(langInput);
        codeBlock.append(code);
        const copyButton = (code as { copyButton?: HTMLButtonElement | null }).copyButton;
        if (copyButton)
            codeBlock.domNode!.appendChild(copyButton);

        // Keep the gutter outside the code element’s clipping overflow.
        const lnWrapper = (code as { lineNumbersWrapper?: HTMLElement | null }).lineNumbersWrapper;
        if (lnWrapper) {
            codeBlock.domNode!.appendChild(lnWrapper);
            // Seed the gutter from the initial text; no second Prism pass is needed.
            const content = code.lastContentInDescendant() as (Content & { refreshLineNumbers?: () => void }) | null;
            content?.refreshLineNumbers?.();
        }

        codeBlock._updateLanguageHeader();
        codeBlock.onContentChanged(codeBlock.getDetectionText(), true);

        // Offscreen blocks stay plain text until they near the viewport: Prism token
        // DOM is the largest per-block cost in code-heavy documents.
        if (muya.visibilityGate?.enabled) {
            muya.visibilityGate.whenVisible(codeBlock.domNode!, () => codeBlock._revealHighlight());
        }
        else if (lang) {
            requestAnimationFrame(() => {
                codeBlock._renderLanguage();
            });
        }

        return codeBlock;
    }

    get detectedLanguage(): string | null {
        return this._detectedLanguage;
    }

    get displayLanguage(): string {
        const explicit = firstWordOfInfo(this.meta.lang ?? '');
        return explicit || this._detectedLanguage || '';
    }

    getDetectionText(): string {
        return this.lastContentInDescendant()?.text ?? '';
    }

    isDetectionEligible(): boolean {
        return !this.meta.lang
            && !!this.muya.options.codeBlockLanguageDetection
            && this.getDetectionText().length > 0;
    }

    onContentChanged(text: string, immediate = false): void {
        if (this.meta.lang)
            return;
        if (this._lastContentTextForDetection === text)
            return;
        this._lastContentTextForDetection = text;
        if (this.muya.options.codeBlockLanguageDetection)
            this.muya.codeLanguageDetection.schedule(this, immediate ? 0 : 250);
    }

    scheduleDetection(delay = 0): void {
        if (this.muya.options.codeBlockLanguageDetection && !this.meta.lang)
            this.muya.codeLanguageDetection.schedule(this, delay);
    }

    applyDetectedLanguage(detection: { language: string | null }): void {
        if (this.meta.lang)
            return;
        if (detection.language === this._detectedLanguage)
            return;
        this._detectedLanguage = detection.language;
        this._updateLanguageHeader();
        this._renderLanguage();
    }

    setDetectionEnabled(enabled: boolean): void {
        if (!enabled) {
            this.muya.codeLanguageDetection?.unwatch(this);
            if (this._detectedLanguage !== null) {
                this._detectedLanguage = null;
                this._updateLanguageHeader();
                this._renderLanguage();
            }
            else {
                this._updateLanguageHeader();
            }
            return;
        }
        this._updateLanguageHeader();
        if (!this.meta.lang)
            this.scheduleDetection(0);
    }

    private _ensureLanguageLabel(): HTMLElement {
        if (this._languageLabel)
            return this._languageLabel;
        const label = document.createElement('span');
        label.className = 'mu-code-language-label mu-code-language-auto';
        label.setAttribute('contenteditable', 'false');
        label.setAttribute('role', 'button');
        label.setAttribute('tabindex', '0');
        label.addEventListener('mousedown', event => event.preventDefault());
        label.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            this._activateLanguageInput();
        });
        label.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                event.stopPropagation();
                this._activateLanguageInput();
            }
        });
        this.domNode!.appendChild(label);
        this._languageLabel = label;
        return label;
    }

    private _activateLanguageInput() {
        const input = this.firstContentInDescendant();
        if (!input || input.blockName !== 'language-input')
            return;
        const offset = input.text.length;
        input.setCursor(offset, offset, true);
    }

    private _updateLanguageHeader() {
        const pre = this.domNode;
        if (!pre)
            return;
        const isFenced = this.meta.type === 'fenced';
        const explicit = firstWordOfInfo(this.meta.lang ?? '');
        const detected = this._detectedLanguage;
        const { i18n } = this.muya;

        pre.classList.toggle('mu-has-code-header', isFenced && (!!explicit || !!detected));
        if (explicit || !isFenced || !detected) {
            pre.classList.remove('mu-auto-language');
            delete pre.dataset.detectedLanguage;
            this._languageLabel?.remove();
            this._languageLabel = null;
            return;
        }

        pre.classList.add('mu-auto-language');
        pre.dataset.detectedLanguage = detected;
        const label = this._ensureLanguageLabel();
        const tip = i18n.t('Detected language. Click to set manually.');
        label.className = 'mu-code-language-label mu-code-language-auto';
        label.setAttribute('role', 'button');
        label.setAttribute('tabindex', '0');
        label.setAttribute('aria-label', `${labelForLanguage(detected)}. ${tip}`);
        label.title = tip;
        label.textContent = `${labelForLanguage(detected)} · ${i18n.t('Auto')}`;
    }

    get lang() {
        return this.meta.lang;
    }

    set lang(value) {
        if (!this.muya.canMutate)
            return;
        this.meta.lang = value;
        if (value) {
            this._detectedLanguage = null;
            this.muya.codeLanguageDetection?.unwatch(this);
        }
        else {
            this._lastContentTextForDetection = null;
        }

        if (this.meta.type !== 'fenced') {
            this.meta.type = 'fenced';
            const diffs = diff('indented', 'fenced');
            const { path } = this;
            path.push('meta', 'type');

            this.transactions.editOperation(path, diffToTextOp(diffs));

            // An indented block has no fence yet, so the promoted block
            // defaults to a backtick fence and the json state gains the key.
            this.meta.fenceChar = '`';
            this.transactions.insertValueOperation([...this.path, 'meta', 'fenceChar'], '`');

            operateClassName(this.domNode!, 'remove', 'mu-indented-code');
            operateClassName(this.domNode!, 'add', 'mu-fenced-code');
        }

        this._updateLanguageHeader();
        this._renderLanguage();
        if (!value)
            this.scheduleDetection(0);
    }

    private _revealHighlight() {
        const content = this.lastContentInDescendant() as (Content & { highlightDeferred?: boolean }) | null;
        if (content) {
            content.highlightDeferred = false;
            // Plain text is not rendered again below, so request its status colours here.
            this.muya.semanticHighlights?.refresh(content);
        }
        this._renderLanguage();
    }

    private _renderLanguage() {
        // Rerender only when the displayed grammar changes, including to plain text (#5515).
        // Load status cannot detect this; every unknown language prefix should not rebuild the DOM.
        const rerenderIfGrammarChanged = () => {
            const grammar = renderedGrammarFor(this.displayLanguage);
            if (grammar === this._renderedGrammar)
                return;
            this._rerenderForGrammar(grammar);
        };

        const language = this.displayLanguage;
        if (!language) {
            rerenderIfGrammarChanged();

            return;
        }

        const loadKey = transformAliasToOrigin([language])[0] ?? language;
        loadLanguage(loadKey)
            .then(rerenderIfGrammarChanged)
            .catch((err) => {
                debug.warn(err);
                rerenderIfGrammarChanged();
            });
    }

    private _rerenderForGrammar(grammar: string) {
        const content = this.lastContentInDescendant() as (Content & { highlightDeferred?: boolean }) | null;
        // Still offscreen: _revealHighlight() renders the final grammar once.
        if (content?.highlightDeferred)
            return;
        if (!content) {
            this._renderedGrammar = grammar;
            return;
        }
        // The caret, or one end of a longer selection, can be inside the block.
        const selectionState = this.muya.editor.activeContentBlock === content || hasSelectionEndpoint(content.domNode!)
            ? this.muya.getSelectionState()
            : null;
        this._renderedGrammar = grammar;
        content.update();
        if (selectionState)
            this.muya.setSelection(selectionState);
    }

    override remove(source: ChangeSource = ChangeSource.User) {
        this.muya.codeLanguageDetection?.unwatch(this);
        if (this.domNode)
            this.muya.visibilityGate?.cancel(this.domNode);
        const content = this.lastContentInDescendant() as (Content & { releaseChunks?: () => void }) | null;
        content?.releaseChunks?.();
        if (content?.domNode)
            this.muya.lineNumberLayout.unobserve(content.domNode);
        return super.remove(source);
    }

    override get path(): TBlockPath {
        const { path: pPath } = this.parent!;
        const offset = this.parent!.offset(this);

        return [...pPath, offset];
    }

    constructor(muya: Muya, { meta }: ICodeBlockState) {
        super(muya);
        this.tagName = 'pre';
        this.meta = meta;
        this.classList = ['mu-code-block', `mu-${meta.type}-code`];
        if (meta.fenceChar === '~')
            this.classList.push('mu-tilde-fence');
        if (muya.options.codeBlockLineNumbers)
            this.classList.push('mu-line-numbers');
        this.createDomNode();
        // A gated block first renders as plain text (see CodeBlockContent.highlightDeferred).
        this._renderedGrammar = muya.visibilityGate?.enabled ? '' : renderedGrammarFor(meta.lang ?? '');
    }

    queryBlock(path: TBlockPath) {
        if (path.length === 0) {
            return this;
        }
        else {
            if (path[0] === 'meta' || path[0] === 'type')
                return this;
            else if (path[0] === 'lang')
                return this.firstContentInDescendant();
            else
                return this.lastContentInDescendant();
        }
    }

    override getState(): ICodeBlockState {
        const state: ICodeBlockState = {
            name: 'code-block',
            meta: { ...this.meta },
            text: this.lastContentInDescendant()!.text,
        };

        return state;
    }
}

export default CodeBlock;
