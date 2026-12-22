const CHUNK_LINES = 200;
// Smaller logs are cheap enough to highlight whole.
const MIN_LINES = 1000;
// Prism's log grammar reads a stack trace as one token, so a chunk never starts inside one.
const STACK_CONTINUATION = /[ \t]*(?:at[ \t]|\.{3}|Caused by:)/y;

const LOG_LANGUAGES = new Set(['', 'text', 'txt', 'plain', 'plaintext', 'log', 'logs', 'output']);

/** Languages read line by line: log levels are coloured, and lines tokenize independently. */
export function isLogLanguage(language: string): boolean {
    return LOG_LANGUAGES.has(language.toLowerCase());
}

/** Splits a large log at line starts into parts that highlight on their own; null when it is small. */
export function splitLogChunks(text: string): string[] | null {
    const chunks: string[] = [];
    let start = 0;
    let lines = 0;
    let chunkLines = 0;
    for (let index = text.indexOf('\n'); index !== -1; index = text.indexOf('\n', index + 1)) {
        lines++;
        chunkLines++;
        STACK_CONTINUATION.lastIndex = index + 1;
        if (chunkLines < CHUNK_LINES || STACK_CONTINUATION.test(text))
            continue;
        chunks.push(text.slice(start, index + 1));
        start = index + 1;
        chunkLines = 0;
    }
    if (lines < MIN_LINES)
        return null;
    if (start < text.length)
        chunks.push(text.slice(start));
    return chunks;
}
