// @vitest-environment happy-dom

import { describe, expect, it } from 'vitest';
import { isLogLanguage, splitLogChunks } from '../logChunks';
import prism, { loadLanguage } from '../prism';

const LINES = [
    '2026-12-22 10:00:01 [main] INFO module.a - started "quoted text" in 12ms',
    'Caught java.lang.IllegalStateException: broken',
    '    at com.example.Main.run(Main.java:12)',
    'Caused by: java.io.IOException: disk',
    '\tat com.example.Disk.read(Disk.java:7)',
    '\t... 3 more',
    '[WARN] visit https://example.com/a?b=1 from 10.0.0.1',
    '----- status: false -----',
    '',
];
const log = (count: number) => Array.from({ length: count }, (_, i) => LINES[i % LINES.length]).join('\n');

describe('large log chunks', () => {
    it('leaves logs under 1,000 lines whole', () => {
        expect(splitLogChunks(log(1000))).toBeNull();
        expect(splitLogChunks(log(1001))).not.toBeNull();
    });

    it('keeps every character, with and without a final newline', () => {
        for (const text of [log(1500), `${log(1500)}\n`])
            expect(splitLogChunks(text)!.join('')).toBe(text);
    });

    it('tokenizes to exactly what the whole log would', async () => {
        await loadLanguage('log');
        const highlight = (text: string) => prism.highlight(text, prism.languages.log, 'log');
        // Every offset puts a different line, including each stack frame, at the chunk limit.
        for (let shift = 0; shift < LINES.length; shift++) {
            const text = 'x\n'.repeat(shift) + log(1200);
            const chunks = splitLogChunks(text)!;
            expect(chunks.length).toBeGreaterThan(4);
            expect(chunks.map(highlight).join('')).toBe(highlight(text));
        }
    });

    it('covers only line-oriented languages', () => {
        expect(['', 'LOG', 'text'].every(isLogLanguage)).toBe(true);
        expect(['js', 'java', 'json'].some(isLogLanguage)).toBe(false);
    });
});
