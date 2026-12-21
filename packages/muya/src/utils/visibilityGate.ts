import { hasDomLayout } from './layoutSupport';

// Look one viewport ahead so blocks are usually highlighted before they scroll in.
const ROOT_MARGIN = '800px 0px';

// One shared observer that runs a callback once, the first time an element
// nears the viewport. Without real layout (tests, no IntersectionObserver)
// callbacks run immediately, so behaviour matches the ungated path.
export class VisibilityGate {
    private _callbacks = new Map<Element, () => void>();
    private _observer: IntersectionObserver | null = null;

    constructor() {
        if (typeof IntersectionObserver !== 'undefined' && hasDomLayout()) {
            this._observer = new IntersectionObserver(
                entries => this._onIntersect(entries),
                { rootMargin: ROOT_MARGIN },
            );
        }
    }

    get enabled(): boolean {
        return this._observer !== null;
    }

    whenVisible(element: Element, callback: () => void): void {
        if (!this._observer) {
            callback();
            return;
        }
        this._callbacks.set(element, callback);
        this._observer.observe(element);
    }

    cancel(element: Element): void {
        if (this._callbacks.delete(element))
            this._observer?.unobserve(element);
    }

    reset(): void {
        for (const element of this._callbacks.keys())
            this._observer?.unobserve(element);
        this._callbacks.clear();
    }

    destroy(): void {
        this.reset();
        this._observer?.disconnect();
        this._observer = null;
    }

    private _onIntersect(entries: IntersectionObserverEntry[]): void {
        for (const entry of entries) {
            if (!entry.isIntersecting)
                continue;
            const callback = this._callbacks.get(entry.target);
            if (!callback)
                continue;
            this.cancel(entry.target);
            callback();
        }
    }
}
