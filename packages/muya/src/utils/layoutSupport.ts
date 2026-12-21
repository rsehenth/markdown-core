let cachedLayouthSupport: boolean | undefined;

// happy-dom/jsdom expose the observer constructors without running layout;
// a one-time probe tells us whether visibility and measurement can be trusted.
export function hasDomLayout(): boolean {
    if (cachedLayouthSupport !== undefined)
        return cachedLayouthSupport;
    if (typeof document === 'undefined' || !document.documentElement) {
        cachedLayouthSupport = false;
        return false;
    }
    const probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;top:-9999px;left:-9999px;width:1px;height:1px;visibility:hidden;pointer-events:none;';
    (document.body ?? document.documentElement).appendChild(probe);
    const rect = probe.getBoundingClientRect();
    probe.remove();
    cachedLayouthSupport = rect.width > 0 || rect.height > 0;
    return cachedLayouthSupport;
}
