export type SemanticKind = 'success' | 'warning' | 'error' | 'info';
export type SemanticContext = 'cell' | 'list' | 'paragraph' | 'log';

export interface ISemanticStatus {
    start: number;
    end: number;
    kind: SemanticKind;
}

// English and Brazilian Portuguese. Portuguese words are also listed without accents.
const WORDS: Record<SemanticKind, string> = {
    success: 'PASS|PASSED|SUCCESS|SUCCEEDED|SUCCESSFUL|OK|DONE|COMPLETED'
        + '|SUCESSO|PASSOU|APROVADO|APROVADA|CONCLUÍDO|CONCLUÍDA|CONCLUIDO|CONCLUIDA',
    warning: 'WARN|WARNING|CAUTION|SKIP|SKIPPED|PENDING'
        + '|AVISO|ALERTA|ATENÇÃO|ATENCAO|IGNORADO|IGNORADA|PENDENTE',
    error: 'ERROR|FAIL|FAILED|FAILURE|FATAL|CRITICAL'
        + '|ERRO|FALHA|FALHOU|REPROVADO|REPROVADA|CRÍTICO|CRÍTICA|CRITICO|CRITICA',
    info: 'INFO|NOTICE|INFORMAÇÃO|INFORMACAO',
};
// Too ambiguous outside a log ("Debug" is also a build configuration).
const LOG_ONLY: Partial<Record<SemanticKind, string>> = { error: 'ERR|SEVERE', info: 'DEBUG|TRACE' };

const KIND_BY_WORD = new Map(
    [WORDS, LOG_ONLY].flatMap(group =>
        (Object.entries(group) as [SemanticKind, string][]).flatMap(([kind, words]) =>
            words.split('|').map((word): [string, SemanticKind] => [word, kind]),
        ),
    ),
);

const REPORT_WORD = Object.values(WORDS).join('|');
const LOG_WORD = [...KIND_BY_WORD.keys()].join('|');
const WORD_END = '(?![\\p{L}\\p{N}_])';
const ICONS = '(?:[✅✔☑✓❌✖✗✘⚠ℹ🛑🚫🔴🟡🟢🔵]\\uFE0F?\\s*)*';

const DATE = '(?:\\d{4}[-/]\\d{2}[-/]\\d{2}|\\d{2}[/.]\\d{2}[/.]\\d{4})';
const TIME = '\\d{2}:\\d{2}(?::\\d{2}(?:[.,]\\d+)?)?(?:Z|[+-]\\d{2}:?\\d{2})?';
const TIMESTAMP = `\\[?(?:${DATE}(?:[T ]${TIME})?|${TIME})\\]?`;
// `[main]` and `- module -` fields that loggers print between the time and the level.
const LOG_FIELDS = '(?:(?:\\[[^\\]\\n]{1,60}\\]|-\\s+[\\w.$/]{1,60}\\s+-|-)\\s+){0,3}?';

const ANY_WORD = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${LOG_WORD})${WORD_END}`, 'iu');
const LEADING = new RegExp(`^(\\s*${ICONS})(\\[?)(${REPORT_WORD})${WORD_END}(\\]?)`, 'iu');
const TRAILING = new RegExp(`(?::|→|\\s[-–—|])\\s+${ICONS}\\[?(${REPORT_WORD})\\]?[.!]?\\s*$`, 'u');
const STATUS_LABEL = /^[^:]{0,60}(?:status|result|outcome|verdict|resultado|situação|situacao|veredito)\s*:/iu;
const LOG_LEVEL = new RegExp(
    `^([ \\t]*)(${TIMESTAMP}\\s+${LOG_FIELDS})?(\\[?)(${LOG_WORD})${WORD_END}(\\]?)(?=[:\\s]|$)(.{0,12})`,
    'gimu',
);

// `Failed: 0` reports the absence of failures.
const ZERO_COUNT = /^\s*[:=]\s*0+(?![\d.,])/;
// An all-caps next word means a capitalised phrase ("AVISO DE PRIVACIDADE"), not a status.
const TITLE_CASE_REST = /^\s+\p{Lu}+(?![\p{L}\p{N}])/u;

const kindOf = (word: string) => KIND_BY_WORD.get(word.toUpperCase())!;
const isUpper = (word: string) => word === word.toUpperCase();

/** Cheap test that lets callers skip blocks without any candidate word. */
export function mayContainStatus(text: string): boolean {
    return ANY_WORD.test(text);
}

function matchLeading(line: string, context: SemanticContext): ISemanticStatus | null {
    const match = LEADING.exec(line);
    if (!match)
        return null;
    const [all, lead, open, word, close] = match;
    const rest = line.slice(all.length);
    if (!open !== !close || ZERO_COUNT.test(rest))
        return null;

    const upper = isUpper(word);
    const whole = /^[\s.!]*$/.test(rest);
    const labelled = /^:(?:\s|$)|^\s+[-–—|→](?:\s|$)/.test(rest);
    const separated = whole || labelled || /^\s/.test(rest);
    let accepted: boolean;
    if (open) {
        accepted = separated;
    }
    else if (context === 'paragraph') {
        accepted = upper && (whole || labelled);
    }
    else {
        accepted = labelled
            || (whole && (upper || context === 'cell'))
            || (upper && separated && word !== 'OK' && !TITLE_CASE_REST.test(rest));
    }
    if (!accepted)
        return null;

    const start = lead.length + open.length;
    return { start, end: start + word.length, kind: kindOf(word) };
}

function matchLine(line: string, context: SemanticContext): ISemanticStatus | null {
    const leading = matchLeading(line, context);
    if (leading)
        return leading;

    const label = STATUS_LABEL.exec(line);
    if (label) {
        const offset = label[0].length;
        const value = matchLeading(line.slice(offset), 'cell');
        return value && { ...value, start: value.start + offset, end: value.end + offset };
    }

    if (context !== 'list')
        return null;
    // `Build: PASS`. Only the end of the line can match, so long lines stay cheap.
    const offset = Math.max(0, line.length - 80);
    const trailing = TRAILING.exec(line.slice(offset));
    if (!trailing)
        return null;
    const start = offset + trailing.index + trailing[0].lastIndexOf(trailing[1]);
    return { start, end: start + trailing[1].length, kind: kindOf(trailing[1]) };
}

function findLogLevels(text: string, limit: number): ISemanticStatus[] {
    const found: ISemanticStatus[] = [];
    for (const match of text.matchAll(LOG_LEVEL)) {
        const [, indent, prefix = '', open, word, close, rest] = match;
        if (!open !== !close || ZERO_COUNT.test(rest))
            continue;
        // Without a time, a bare lowercase word is ordinary text ("error handling").
        if (!prefix && !open && !isUpper(word) && !rest.startsWith(':'))
            continue;
        const start = match.index + indent.length + prefix.length + open.length;
        found.push({ start, end: start + word.length, kind: kindOf(word) });
        if (found.length >= limit)
            break;
    }
    return found;
}

/**
 * Finds explicit status tokens in rendered text. Matches are positional (a cell,
 * the start of an item, a `Status:` label, a log level), never free prose.
 */
export function findStatuses(text: string, context: SemanticContext, limit = Infinity): ISemanticStatus[] {
    if (context === 'log')
        return findLogLevels(text, limit);

    const found: ISemanticStatus[] = [];
    let offset = 0;
    for (const line of text.split('\n')) {
        const status = matchLine(line, context);
        if (status)
            found.push({ ...status, start: status.start + offset, end: status.end + offset });
        offset += line.length + 1;
    }
    return found;
}
