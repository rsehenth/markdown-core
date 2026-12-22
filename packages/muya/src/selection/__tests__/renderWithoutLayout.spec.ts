// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { bootMuya, useMuyaHarness } from '../../__tests__/muyaHarness';

// Reading the caret rectangle right after a cell rewrites its DOM makes the
// browser lay out the whole table again, so doing it per block is quadratic.
describe('rendering blocks with a caret in the document', () => {
    useMuyaHarness();
    afterEach(() => vi.restoreAllMocks());

    it('repaints table cells without reading layout', () => {
        const muya = bootMuya('intro\n\n| a | b |\n| --- | --- |\n| **c** | d |\n| e | f |\n');
        muya.editor.scrollPage!.firstContentInDescendant()!.setCursor(1, 1);
        expect(muya.getSelection()).not.toBeNull();
        const reads = [
            vi.spyOn(Range.prototype, 'getClientRects'),
            vi.spyOn(Range.prototype, 'getBoundingClientRect'),
            vi.spyOn(Element.prototype, 'getClientRects'),
        ];
        let cells = 0;
        muya.editor.scrollPage!.breadthFirstTraverse((node) => {
            if (node.isContent() && node.blockName === 'table.cell.content') {
                node.update();
                cells++;
            }
        });
        expect(cells).toBe(6);
        expect(reads.map(read => read.mock.calls.length)).toEqual([0, 0, 0]);
    });
});
