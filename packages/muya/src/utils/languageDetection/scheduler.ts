import type { Nullable } from '../../types';
import type { ILanguageDetectionResult } from './index';
import { hasDomLayout } from '../layoutSupport';
import { detectLanguage } from './index';

export interface IDetectableCodeBlock {
    domNode: Nullable<HTMLElement>;
    isDetectionEligible: () => boolean;
    getDetectionText: () => string;
    applyDetectedLanguage: (result: ILanguageDetectionResult) => void;
}

interface IDetectionEntry {
    block: IDetectableCodeBlock;
    element: HTMLElement;
    visible: boolean;
    pendingText: string | null;
    timer: number | null;
    lastDetectedText: string | null;
}

const TYPING_DEBOUNCE_MS = 250;
const IDLE_TIMEOUT_MS = 200;
const MAX_TASKS_PER_SLICE = 8;

// Local, bounded scheduling: only visible blocks are analyzed, typing is
// debounced, and work runs in idle slices with one shared observer.
export class CodeLanguageDetectionScheduler {
    private _entries = new Map<IDetectableCodeBlock, IDetectionEntry>();
    private _byElement = new Map<Element, IDetectionEntry>();
    private _queue: IDetectionEntry[] = [];
    private _observer: IntersectionObserver | null = null;
    private _idleHandle: number | null = null;
    private _idleRequest: ((callback: IdleRequestCallback, options?: IdleRequestOptions) => number) | null = null;
    private _idleCancel: ((handle: number) => void) | null = null;

    constructor() {
        if (typeof IntersectionObserver !== 'undefined' && hasDomLayout()) {
            this._observer = new IntersectionObserver(
                entries => this._onIntersect(entries),
                { rootMargin: '200px 0px', scrollMargin: '200px 0px' },
            );
        }
        if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
            this._idleRequest = window.requestIdleCallback.bind(window);
            this._idleCancel = window.cancelIdleCallback.bind(window);
        }
    }

    watch(block: IDetectableCodeBlock, delay = 0): void {
        const element = block.domNode;
        if (!element)
            return;
        let entry = this._entries.get(block);
        if (!entry) {
            entry = {
                block,
                element,
                visible: !this._observer,
                pendingText: null,
                timer: null,
                lastDetectedText: null,
            };
            this._entries.set(block, entry);
            this._byElement.set(element, entry);
            if (this._observer)
                this._observer.observe(element);
        }
        else if (entry.element !== element) {
            this._observer?.unobserve(entry.element);
            this._byElement.delete(entry.element);
            entry.element = element;
            this._byElement.set(element, entry);
            this._observer?.observe(element);
        }
        this.schedule(block, delay);
    }

    unwatch(block: IDetectableCodeBlock): void {
        const entry = this._entries.get(block);
        if (!entry)
            return;
        if (entry.timer !== null)
            window.clearTimeout(entry.timer);
        this._observer?.unobserve(entry.element);
        this._byElement.delete(entry.element);
        this._entries.delete(block);
    }

    schedule(block: IDetectableCodeBlock, delay = 0): void {
        const entry = this._entries.get(block);
        if (!entry) {
            this.watch(block, delay);
            return;
        }
        if (entry.timer !== null) {
            window.clearTimeout(entry.timer);
            entry.timer = null;
        }
        entry.pendingText = null;
        if (!block.isDetectionEligible())
            return;

        const arm = () => {
            if (!this._entries.has(block) || !block.isDetectionEligible())
                return;
            const text = block.getDetectionText();
            entry.pendingText = text;
            if (text === entry.lastDetectedText)
                return;
            entry.timer = window.setTimeout(() => {
                entry.timer = null;
                if (this._entries.has(block) && entry.visible && block.isDetectionEligible())
                    this._enqueue(entry);
            }, delay);
        };

        if (entry.visible || !this._observer) {
            entry.visible = true;
            arm();
        }
        else {
            // Offscreen: remember that the block may need analysis when it scrolls in.
            entry.pendingText = block.getDetectionText();
        }
    }

    reset(): void {
        for (const entry of this._entries.values()) {
            if (entry.timer !== null)
                window.clearTimeout(entry.timer);
            this._observer?.unobserve(entry.element);
        }
        this._entries.clear();
        this._byElement.clear();
        this._queue.length = 0;
        this._cancelIdle();
    }

    destroy(): void {
        this.reset();
        this._observer?.disconnect();
        this._observer = null;
    }

    private _onIntersect(entries: IntersectionObserverEntry[]): void {
        for (const intersection of entries) {
            const targetEntry = this._byElement.get(intersection.target);
            if (!targetEntry)
                continue;
            if (intersection.isIntersecting) {
                targetEntry.visible = true;
                if (targetEntry.pendingText !== null) {
                    const delay = targetEntry.timer === null ? 0 : TYPING_DEBOUNCE_MS;
                    this.schedule(targetEntry.block, delay);
                }
                else if (targetEntry.lastDetectedText === null) {
                    this.schedule(targetEntry.block, 0);
                }
            }
            else {
                targetEntry.visible = false;
                if (targetEntry.timer !== null) {
                    window.clearTimeout(targetEntry.timer);
                    targetEntry.timer = null;
                }
            }
        }
    }

    private _enqueue(entry: IDetectionEntry): void {
        if (!this._queue.includes(entry))
            this._queue.push(entry);
        this._processQueue();
    }

    private _processQueue(): void {
        if (this._queue.length === 0 || this._idleHandle !== null)
            return;
        const run = (deadline?: IdleDeadline) => {
            this._idleHandle = null;
            let processed = 0;
            while (this._queue.length > 0 && processed < MAX_TASKS_PER_SLICE) {
                if (deadline && !deadline.didTimeout && deadline.timeRemaining() < 1)
                    break;
                const entry = this._queue.shift()!;
                processed++;
                this._processEntry(entry);
            }
            if (this._queue.length > 0)
                this._processQueue();
        };
        if (this._idleRequest) {
            this._idleHandle = this._idleRequest(run, { timeout: IDLE_TIMEOUT_MS });
        }
        else {
            this._idleHandle = window.setTimeout(run, 0);
        }
    }

    private _cancelIdle(): void {
        if (this._idleHandle === null)
            return;
        if (this._idleRequest)
            this._idleCancel?.(this._idleHandle);
        else
            window.clearTimeout(this._idleHandle);
        this._idleHandle = null;
    }

    private _processEntry(entry: IDetectionEntry): void {
        const { block, element } = entry;
        if (!this._entries.has(block) || !block.isDetectionEligible())
            return;
        if (!element.isConnected)
            return;
        const text = entry.pendingText ?? block.getDetectionText();
        entry.pendingText = null;
        if (text === entry.lastDetectedText)
            return;
        entry.lastDetectedText = text;
        block.applyDetectedLanguage(detectLanguage(text));
    }
}
