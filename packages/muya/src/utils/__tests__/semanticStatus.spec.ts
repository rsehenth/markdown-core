import type { SemanticContext } from '../semanticStatus';
import { describe, expect, it } from 'vitest';
import { findStatuses, mayContainStatus } from '../semanticStatus';

function found(text: string, context: SemanticContext) {
    return findStatuses(text, context).map(({ start, end, kind }) => `${text.slice(start, end)}=${kind}`);
}

describe('semantic status classification', () => {
    it.each<[SemanticContext, string, string]>([
        ['cell', 'PASS', 'PASS=success'],
        ['cell', 'passed', 'passed=success'],
        ['cell', '✅ PASS (12 ms)', 'PASS=success'],
        ['cell', '⚠️ Warning', 'Warning=warning'],
        ['cell', 'Concluído', 'Concluído=success'],
        ['cell', 'CRÍTICO', 'CRÍTICO=error'],
        ['list', 'PASS: login', 'PASS=success'],
        ['list', '[Fail] login', 'Fail=error'],
        ['list', 'Error: refused', 'Error=error'],
        ['list', 'FAIL — timeout', 'FAIL=error'],
        ['list', 'ATENÇÃO: prazo', 'ATENÇÃO=warning'],
        ['list', 'Build: PASS', 'PASS=success'],
        ['list', 'Login → FAIL', 'FAIL=error'],
        ['paragraph', 'WARNING: disk almost full', 'WARNING=warning'],
        ['paragraph', 'Status: passed', 'passed=success'],
        ['paragraph', 'Resultado: REPROVADO — 3 falhas', 'REPROVADO=error'],
        ['log', '2026-12-21 10:00:00,123 [main] ERROR com.app - failed', 'ERROR=error'],
        ['log', '2026-12-21 10:00:00 - app.db - WARNING - INFO text', 'WARNING=warning'],
        ['log', '[10:00:00] info ready', 'info=info'],
        ['log', '21/12/2026 10:00:00 ERRO disco', 'ERRO=error'],
        ['log', 'error: missing file', 'error=error'],
        ['log', '  [DEBUG] retry', 'DEBUG=info'],
    ])('%s: %s', (context, text, expected) => {
        expect(found(text, context)).toEqual([expected]);
        expect(mayContainStatus(text)).toBe(true);
    });

    it.each<[SemanticContext, string]>([
        ['paragraph', 'Error handling was improved.'],
        ['paragraph', 'Error: a mixed-case label is ordinary prose'],
        ['paragraph', 'The build must PASS before release'],
        ['paragraph', 'Status: completed the migration'],
        ['list', 'Error handling'],
        ['list', 'Pass the token'],
        ['list', 'AVISO DE PRIVACIDADE'],
        ['list', 'OK then, continue'],
        ['list', 'Failed: 0'],
        ['list', 'ERROR_CODE is returned'],
        ['list', 'error.log: rotated'],
        ['cell', 'no error'],
        ['cell', 'Debug'],
        ['cell', 'Password'],
        ['cell', '[PASS'],
        ['log', 'error handling enabled'],
        ['log', 'the last run had an ERROR'],
        ['log', 'FAILED: 0'],
        ['log', 'INFORMATIVE text'],
    ])('leaves ambiguous text alone — %s: %s', (context, text) => {
        expect(found(text, context)).toEqual([]);
    });

    it('reports offsets per line and honours the limit', () => {
        const log = 'INFO a\nplain\r\nERROR b\nWARN c';
        expect(findStatuses(log, 'log')).toEqual([
            { start: 0, end: 4, kind: 'info' },
            { start: 14, end: 19, kind: 'error' },
            { start: 22, end: 26, kind: 'warning' },
        ]);
        expect(findStatuses(log, 'log', 2)).toHaveLength(2);
        expect(found('Status: PASS\nBuild status: FAIL', 'paragraph')).toEqual(['PASS=success', 'FAIL=error']);
    });

    it('stays fast on long hostile lines', () => {
        const started = performance.now();
        findStatuses(`${'- '.repeat(50_000)}${' '.repeat(50_000)}x`, 'list');
        findStatuses(`2026-12-21 10:00:00 ${'- a - '.repeat(20_000)}`, 'log');
        expect(performance.now() - started).toBeLessThan(500);
    });
});
