import { hasDomLayout } from './layoutSupport';

// Look one viewport ahead so blocks are usually highlighted before they scroll in.
const LOOK_AHEAD = '800px 0px';

// One shared observer for every element whose rendering depends on being near the
// viewport. Without real layout (tests, no IntersectionObserver) callbacks run
// immediately, so behaviour matches the ungated path.
export class VisibilityGate {
    private _callbacks = new Map<Element, (visible: boolean) => void>();
    private _observer: IntersectionObserver | null = null;

    constructor() {
        if (typeof IntersectionObserver !== 'undefined' && hasDomLayout()) {
            this._observer = new IntersectionObserver(
                entries => this._onIntersect(entries),
                // rootMargin only grows the window; hosts that scroll the editor itself need scrollMargin.
                { rootMargin: LOOK_AHEAD, scrollMargin: LOOK_AHEAD },
            );
        }
    }

    get enabled(): boolean {
        return this._observer !== null;
    }

    /** Runs once, the first time the element nears the viewport. */
    whenVisible(element: Element, callback: () => void): void {
        this.track(element, (visible) => {
            if (!visible)
                return;
            this.cancel(element);
            callback();
        });
    }

    /** Runs whenever the element nears or leaves the viewport, starting with its current state. */
    track(element: Element, callback: (visible: boolean) => void): void {
        if (!this._observer) {
            callback(true);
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
        for (const entry of entries)
            this._callbacks.get(entry.target)?.(entry.isIntersecting);
    }
}
