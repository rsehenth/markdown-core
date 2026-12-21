// Deterministic, offline programming-language detection for fenced code blocks.
// Heuristics only: no network calls, no parsing of large documents beyond a safe sample.
// Patterns run on bounded samples (256 KiB cap); keep the expressions readable.
/* eslint-disable regexp/no-super-linear-backtracking, regexp/no-contradiction-with-assertion, regexp/no-useless-assertions */

export interface ILanguageDetectionResult {
    language: string | null;
    label: string;
    confidence: number;
}

export const NO_DETECTION: ILanguageDetectionResult = {
    language: null,
    label: '',
    confidence: 0,
};

export const LANGUAGE_LABELS: Record<string, string> = {
    json: 'JSON',
    json5: 'JSONC',
    yaml: 'YAML',
    toml: 'TOML',
    xml: 'XML',
    html: 'HTML',
    css: 'CSS',
    scss: 'SCSS',
    javascript: 'JavaScript',
    typescript: 'TypeScript',
    python: 'Python',
    c: 'C',
    cpp: 'C++',
    csharp: 'C#',
    java: 'Java',
    rust: 'Rust',
    go: 'Go',
    powershell: 'PowerShell',
    bash: 'Bash',
    batch: 'Batch',
    sql: 'SQL',
    php: 'PHP',
    docker: 'Dockerfile',
    ini: 'INI',
    diff: 'Diff',
};

export function labelForLanguage(language: string | null): string {
    return language ? LANGUAGE_LABELS[language] ?? language : '';
}

const MAX_ANALYSIS_LENGTH = 256 * 1024;
const SAMPLE_PREFIX = 64 * 1024;
const SAMPLE_SUFFIX = 16 * 1024;
const MIN_SNIPPET_LENGTH = 8;
const SCORE_THRESHOLD = 0.6;
const AMBIGUITY_MARGIN = 0.1;
const CACHE_LIMIT = 512;

const cache = new Map<string, ILanguageDetectionResult>();

function hashText(text: string): string {
    let hash = 0x811C9DC5;
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }
    return `${text.length}:${hash >>> 0}`;
}

function cacheGet(key: string): ILanguageDetectionResult | undefined {
    const result = cache.get(key);
    if (!result)
        return undefined;
    cache.delete(key);
    cache.set(key, result);
    return result;
}

function cacheSet(key: string, result: ILanguageDetectionResult): void {
    cache.set(key, result);
    while (cache.size > CACHE_LIMIT)
        cache.delete(cache.keys().next().value!);
}

export function clearLanguageDetectionCache(): void {
    cache.clear();
}

function result(language: string | null, confidence: number): ILanguageDetectionResult {
    return language
        ? { language, label: labelForLanguage(language), confidence }
        : NO_DETECTION;
}

function countMatches(text: string, re: RegExp): number {
    const global = re.global ? re : new RegExp(re.source, `${re.flags}g`);
    global.lastIndex = 0;
    let count = 0;
    while (global.exec(text) !== null) {
        count++;
        if (count > 64)
            break;
    }
    return count;
}

// eslint-disable-next-line complexity -- One state machine keeps string, comment and comma handling in a single pass.
function stripJsonCommentsAndTrailingCommas(text: string): { text: string; changed: boolean } {
    let out = '';
    let changed = false;
    let i = 0;
    let inString = false;
    let quote = '';
    let escaped = false;

    while (i < text.length) {
        const ch = text[i];
        if (inString) {
            out += ch;
            if (escaped) {
                escaped = false;
            }
            else if (ch === '\\') {
                escaped = true;
            }
            else if (ch === quote) {
                inString = false;
            }
            i++;
            continue;
        }
        if (ch === '"' || ch === '\'') {
            inString = true;
            quote = ch;
            out += ch;
            i++;
            continue;
        }
        if (ch === '/' && text[i + 1] === '/') {
            changed = true;
            i += 2;
            while (i < text.length && text[i] !== '\n')
                i++;
            continue;
        }
        if (ch === '/' && text[i + 1] === '*') {
            changed = true;
            i += 2;
            while (i < text.length && !(text[i] === '*' && text[i + 1] === '/'))
                i++;
            i += 2;
            continue;
        }
        out += ch;
        i++;
    }

    let cleaned = '';
    inString = false;
    quote = '';
    escaped = false;
    for (let j = 0; j < out.length; j++) {
        const ch = out[j];
        if (inString) {
            cleaned += ch;
            if (escaped)
                escaped = false;
            else if (ch === '\\')
                escaped = true;
            else if (ch === quote)
                inString = false;
            continue;
        }
        if (ch === '"' || ch === '\'') {
            inString = true;
            quote = ch;
            cleaned += ch;
            continue;
        }
        if (ch === ',') {
            let k = j + 1;
            while (k < out.length && /\s/.test(out[k]))
                k++;
            if (out[k] === '}' || out[k] === ']') {
                changed = true;
                continue;
            }
        }
        cleaned += ch;
    }

    return { text: cleaned, changed };
}

function detectJson(text: string, truncated: boolean): ILanguageDetectionResult | null {
    const trimmed = text.trim();
    if (!trimmed.startsWith('{') && !trimmed.startsWith('['))
        return null;

    if (!truncated) {
        try {
            JSON.parse(trimmed);
            return result('json', 0.99);
        }
        catch {
            // Not valid JSON; JSONC is checked below.
        }
    }

    if (!truncated) {
        const cleaned = stripJsonCommentsAndTrailingCommas(trimmed);
        if (cleaned.changed) {
            try {
                JSON.parse(cleaned.text.trim());
                return result('json5', 0.94);
            }
            catch {
                // Fall through to heuristics.
            }
        }
    }

    if (truncated) {
        const hasKey = /"[^"\n]+"\s*:/.test(text);
        const closes = /[}\]]\s*$/.test(trimmed);
        if (hasKey && closes && (trimmed.startsWith('{') ? trimmed.includes('}') : trimmed.includes(']')))
            return result('json', 0.68);
    }

    return null;
}

function detectShebang(text: string): ILanguageDetectionResult | null {
    const first = text.split('\n', 1)[0].trim();
    if (!first.startsWith('#!'))
        return null;
    if (/\b(?:ba|z|da|k)?sh\b/.test(first))
        return result('bash', 0.99);
    if (/\bpython[\d.]*\b/.test(first))
        return result('python', 0.99);
    if (/\b(?:pwsh|powershell)\b/i.test(first))
        return result('powershell', 0.99);
    if (/\bnode\b/.test(first))
        return result('javascript', 0.99);
    if (/\bphp\b/.test(first))
        return result('php', 0.99);
    return null;
}

function detectDiff(text: string): ILanguageDetectionResult | null {
    if (/^\s*diff\s+(?:--git\s+|-u\s+|-\w+\s+)/m.test(text))
        return result('diff', 0.99);
    const hasHunk = /^\s*@@\s+-\d+(?:,\d+)?\s+\+\d+(?:,\d+)?\s+@@/m.test(text);
    if (hasHunk && /^\s*(?:---|\+\+\+)\s+/m.test(text))
        return result('diff', 0.98);
    if (/^\s*index\s+[0-9a-f]{7,}\.\.[0-9a-f]{7,}/m.test(text))
        return result('diff', 0.95);
    return null;
}

function detectDockerfile(text: string): ILanguageDetectionResult | null {
    const firstLine = text.split('\n').find(line => line.trim() && !/^\s*#/.test(line));
    if (!firstLine)
        return null;
    const instruction = /^\s*(?:FROM|RUN|CMD|ENTRYPOINT|COPY|ADD|ENV|ARG|WORKDIR|EXPOSE|VOLUME|USER|LABEL|SHELL|HEALTHCHECK|ONBUILD|STOPSIGNAL|MAINTAINER)\b/i;
    if (!instruction.test(firstLine))
        return null;
    const instructions = new Set(
        text.split('\n')
            .map(line => /^\s*([A-Z]+)\b/i.exec(line.trim())?.[1]?.toUpperCase())
            .filter(Boolean) as string[],
    );
    if (/^\s*FROM\b/i.test(firstLine))
        return result('docker', 0.97);
    if (instructions.size >= 2)
        return result('docker', 0.78);
    return null;
}

const HTML_TAGS = /^(?:html|head|body|div|span|p|a|img|ul|ol|li|h[1-6]|table|thead|tbody|tr|td|th|form|input|button|select|option|textarea|label|section|article|header|footer|nav|main|aside|script|link|meta|style|title|br|hr|pre|code|strong|em|iframe|canvas|video|audio|source|picture|figure|figcaption|blockquote|details|summary|dialog)$/i;

function detectMarkup(text: string): ILanguageDetectionResult | null {
    const trimmed = text.trim();
    if (!trimmed.startsWith('<'))
        return null;
    if (/^<!doctype\s+html\b/i.test(trimmed) || /^<html[\s>]/i.test(trimmed))
        return result('html', 0.99);
    if (/^<\?xml\b/i.test(trimmed))
        return result('xml', 0.99);
    if (!/<\/?[A-Z][\w:.-]*(?:\s[^>]*?)?\/?>/i.test(trimmed))
        return null;

    const tagNames = [...trimmed.matchAll(/<([A-Z][\w:.-]*)/gi)].map(m => m[1]);
    if (!tagNames.length)
        return null;
    const hasClosing = /<\/[A-Z][\w:.-]*\s*>/i.test(trimmed);
    const hasSelfClosing = /<[A-Z][\w:.-]*(?:\s[^>]*?)?\/>/i.test(trimmed);
    if (!hasClosing && !hasSelfClosing)
        return null;
    const htmlMatches = tagNames.filter(tag => HTML_TAGS.test(tag)).length;
    if (htmlMatches > 0 && !/<\/?[a-z]+:[a-z]/i.test(trimmed)) {
        return result('html', tagNames.length > 1 ? 0.94 : 0.82);
    }
    return result('xml', tagNames.length > 1 ? 0.93 : 0.8);
}

function detectPhp(text: string): ILanguageDetectionResult | null {
    if (/<\?php\b/i.test(text) || /<\?=/.test(text))
        return result('php', 0.99);
    return null;
}

const SQL_VERB = /^\s*(?:\(\s*)?(?:SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|WITH|EXPLAIN|TRUNCATE|GRANT|REVOKE|MERGE|BEGIN|COMMIT|ROLLBACK)\b/i;

function detectSqlStrong(text: string): ILanguageDetectionResult | null {
    const firstLine = text.split('\n').find(line => line.trim() && !/^\s*--/.test(line));
    if (!firstLine || !SQL_VERB.test(firstLine))
        return null;
    const sqlWords = countMatches(text, /\b(SELECT|FROM|WHERE|INSERT\s+INTO|VALUES|UPDATE|SET|DELETE|CREATE|ALTER|DROP|TABLE|INDEX|VIEW|DATABASE|JOIN|LEFT|RIGHT|INNER|OUTER|ON|GROUP\s+BY|ORDER\s+BY|HAVING|LIMIT|OFFSET|UNION|PRIMARY\s+KEY|FOREIGN\s+KEY|REFERENCES|NOT\s+NULL|VARCHAR|INTEGER|INT|BIGINT|DEFAULT|AS|AND|OR)\b/gi);
    if (sqlWords >= 3)
        return result('sql', 0.95);
    if (firstLine.includes(';') && sqlWords >= 2)
        return result('sql', 0.8);
    if (/^\s*SELECT\s+\*\s+FROM\s+/i.test(firstLine))
        return result('sql', 0.85);
    return null;
}

function hasAny(text: string, patterns: RegExp[]): boolean {
    return patterns.some(re => re.test(text));
}

function scoreJavaScript(text: string): number {
    let score = 0;
    if (/\b(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=/.test(text)) {
        score += 0.5;
        if (/[;{}[\]]/.test(text))
            score += 0.12;
    }
    if (/\bfunction\s*(?:[A-Za-z_$]+\s*)?\(/.test(text))
        score += 0.32;
    if (/=>/.test(text))
        score += 0.25;
    if (/\bconsole\.(?:log|error|warn|info|debug)\s*\(/.test(text))
        score += 0.3;
    if (/\b(?:import|export)\b[^\n]*(?:from\s+['"]|default|const|function|class)/.test(text))
        score += 0.25;
    if (/\b(?:document|window)\.\w+/.test(text))
        score += 0.2;
    if (/\brequire\s*\(/.test(text))
        score += 0.25;
    if (/\bmodule\.exports\b/.test(text))
        score += 0.3;
    if (/\bnew\s+[A-Z]\w*\s*\(/.test(text))
        score += 0.12;
    if (/\.(?:map|filter|forEach|reduce|then|catch|push|slice|split)\s*\(/.test(text))
        score += 0.15;
    if (/\b(?:if|for|while)\s*\([^)]*\)\s*\{/.test(text))
        score += 0.1;
    if (/\bclass\s+[A-Z]\w*/.test(text))
        score += 0.1;
    if (/;\s*$/m.test(text))
        score += 0.05;

    const typeScriptSignals = countMatches(text, /\binterface\s+\w+|\btype\s+\w+\s*=|\benum\s+\w+|:\s*(?:string|number|boolean|any|void|unknown|never|object|Record<|Array<|Promise<)|\bas\s+(?:const|string|number|unknown)\b|\breadonly\s+\w+/);
    if (typeScriptSignals > 0)
        score -= Math.min(0.35, 0.15 * typeScriptSignals);
    if (/\b(?:SELECT|FROM)\b/i.test(text) && !/[;{}]/.test(text))
        score -= 0.2;
    return Math.max(0, Math.min(0.92, score));
}

function scoreTypeScript(text: string): number {
    const tsSignals = countMatches(text, /\binterface\s+\w+|\btype\s+\w+\s*=|\benum\s+\w+|:\s*(?:string|number|boolean|any|void|unknown|never|object|Record<|Array<|Promise<|Date|Map<|Set<)|\breadonly\s+\w+|\bas\s+(?:const|string|number|unknown)\b|\bimplements\s+\w+|\bdeclare\s+/);
    if (tsSignals === 0)
        return 0;
    const jsBase = hasAny(text, [/=>/, /\b(?:const|let|var)\b/, /\bfunction\b/, /\bclass\b/, /\b(?:import|export)\b/]) ? 0.3 : 0.1;
    return Math.min(0.95, 0.45 + Math.min(0.35, tsSignals * 0.14) + jsBase - (text.length < 12 ? 0.15 : 0));
}

function scorePython(text: string): number {
    let score = 0;
    if (/^\s*(?:async\s+)?def\s+\w+\s*\([^)]*\)\s*(?:->[^:]+)?:/m.test(text))
        score += 0.45;
    if (/:\s*\n[ \t]+\S/.test(text))
        score += 0.15;
    if (/^\s*class\s+\w+(?:\([^)]*\))?\s*:/m.test(text))
        score += 0.25;
    if (/^\s*(?:from\s+[\w.]+\s+)?import\s+[\w.]/m.test(text))
        score += 0.28;
    if (/^\s*print\s*\(/m.test(text))
        score += 0.3;
    if (/__name__\s*==\s*['"]__main__['"]/.test(text))
        score += 0.3;
    if (/^\s*(?:elif|else|for|while|try|except|finally|with)\b[^\n]*:/m.test(text))
        score += 0.18;
    if (/\bself\./.test(text))
        score += 0.15;
    if (/^\s*(?:return|yield|raise|assert|pass)\b/m.test(text))
        score += 0.1;
    if (/\b(?:None|True|False)\b/.test(text))
        score += 0.08;
    if (/^#.*$/m.test(text))
        score += 0.04;
    if (/\{[\s\S]*\}/.test(text) && /;\s*$/m.test(text))
        score -= 0.28;
    return Math.max(0, Math.min(0.94, score));
}

function scoreC(text: string): number {
    let score = 0;
    if (/^\s*#include\s*[<"][^>"]+[>"]/m.test(text))
        score += 0.42;
    if (/\b(?:int|void|char|float|double|long|short)\s+\w+\s*\([^)]*\)\s*\{/.test(text))
        score += 0.28;
    if (/\b(?:printf|scanf|puts|fprintf|sprintf|malloc|calloc|realloc|free)\s*\(/.test(text))
        score += 0.22;
    if (/^\s*#define\b/m.test(text))
        score += 0.14;
    if (/\b(?:struct|typedef|enum)\s+\w+/.test(text))
        score += 0.12;
    if (/\breturn\s+\w+\s*;/.test(text))
        score += 0.08;
    if (/^(?:int|void)\s+main\s*\(/m.test(text))
        score += 0.18;
    if (/\b(?:std::|using\s+namespace\s+std|cout\s*<<|cin\s*>>|class\s+\w[\s\S]*\bpublic\s*:|template\s*<|nullptr\b)/.test(text))
        score -= 0.3;
    return Math.max(0, Math.min(0.93, score));
}

function scoreCpp(text: string): number {
    let score = 0;
    if (/\bstd::/.test(text))
        score += 0.35;
    if (/\busing\s+namespace\s+std\b/.test(text))
        score += 0.28;
    if (/^\s*#include\s*<(?:iostream|vector|string|map|unordered_map|algorithm|memory|thread|sstream|fstream|set|queue|stack)>/m.test(text))
        score += 0.35;
    if (/\b(?:cout|cerr|cin)\s*(?:<<|>>)/.test(text))
        score += 0.28;
    if (/\bnamespace\s+\w+\s*\{/.test(text))
        score += 0.15;
    if (/\btemplate\s*</.test(text))
        score += 0.2;
    if (/\b(?:class|struct)\s+\w[\s\S]*?\b(?:public|private|protected)\s*:/.test(text))
        score += 0.2;
    if (/\bnullptr\b/.test(text))
        score += 0.12;
    if (/\b(?:vector|string|map|unique_ptr|shared_ptr)\s*</.test(text))
        score += 0.18;
    if (/\b(?:std|string|vector)::/.test(text))
        score += 0.1;
    if (/^\s*#include\s*<(?:stdio|stdlib|string|math)\.h>/m.test(text) && !/\bstd::|\bcout\b|\btemplate\b/.test(text))
        score -= 0.25;
    return Math.max(0, Math.min(0.95, score));
}

function scoreCsharp(text: string): number {
    let score = 0;
    if (/^\s*using\s+System(?:\.\w+)*\s*;/m.test(text))
        score += 0.38;
    if (/\bConsole\.(?:Write|WriteLine|ReadLine|Error)\b/.test(text))
        score += 0.35;
    if (/\bstatic\s+void\s+Main\s*\(/.test(text))
        score += 0.24;
    if (/\b(?:get|set)\s*;\s*(?:get|set)?\s*;?/.test(text))
        score += 0.25;
    if (/\bnamespace\s+[\w.]+/.test(text))
        score += 0.12;
    if (/\b(?:public|private|internal|protected)\s+(?:static\s+)?(?:class|struct|record|interface)\s+\w+/.test(text))
        score += 0.12;
    if (/\b(?:var|string|bool|int|double|decimal)\s+\w+\s*=/.test(text))
        score += 0.08;
    if (/\b(?:Task|List|Dictionary|IEnumerable)<[^>]+>/.test(text))
        score += 0.12;
    if (/\[\w+(?:\([^)]*\))?\]\s*(?:(?:public|private)\s*)?(?:class|void|string|int)/.test(text))
        score += 0.1;
    if (/\bimport\s+java\.|\bSystem\.out\./.test(text))
        score -= 0.3;
    return Math.max(0, Math.min(0.95, score));
}

function scoreJava(text: string): number {
    let score = 0;
    if (/^\s*import\s+(?:java|javax)\./m.test(text))
        score += 0.4;
    if (/^\s*package\s+[\w.]+\s*;/m.test(text))
        score += 0.2;
    if (/\bpublic\s+static\s+void\s+main\s*\(\s*String\s*(?:\[\]\s*\w+|\w+\s*\[\])\s*\)/.test(text))
        score += 0.38;
    if (/\bSystem\.out\.(?:print|println|printf)\s*\(/.test(text))
        score += 0.35;
    if (/@Override\b/.test(text))
        score += 0.25;
    if (/\bpublic\s+class\s+\w+/.test(text))
        score += 0.12;
    if (/\b(?:extends|implements)\s+\w+/.test(text))
        score += 0.12;
    if (/\bthrows\s+\w+/.test(text))
        score += 0.1;
    if (/\bString\[\]\s+\w+/.test(text))
        score += 0.1;
    if (/\busing\s+System\b|\bConsole\.\w+|\bfn\s+\w+/.test(text))
        score -= 0.3;
    return Math.max(0, Math.min(0.95, score));
}

function scoreRust(text: string): number {
    let score = 0;
    if (/^\s*(?:pub\s+)?(?:async\s+)?fn\s+\w+/m.test(text))
        score += 0.4;
    if (/\blet\s+mut\b/.test(text))
        score += 0.28;
    if (/\buse\s+(?:std|crate|super)::/.test(text))
        score += 0.28;
    if (/\bimpl\b/.test(text))
        score += 0.22;
    if (/\bprintln!\s*\(/.test(text))
        score += 0.3;
    if (/\b(?:Result|Option)<[^>]+>/.test(text))
        score += 0.18;
    if (/#\[(?:derive|test|cfg|allow)/.test(text))
        score += 0.2;
    if (/\bmatch\s+\w+\s*\{/.test(text))
        score += 0.12;
    if (/\b(?:String|Vec<|&str|usize|isize|i32|u32|f64)\b/.test(text))
        score += 0.1;
    if (/\b(?:def|func|function)\s+\w+/.test(text))
        score -= 0.25;
    return Math.max(0, Math.min(0.95, score));
}

function scoreGo(text: string): number {
    let score = 0;
    if (/^\s*package\s+[a-z_]\w*\s*$/m.test(text))
        score += 0.35;
    if (/^\s*func\s+(?:\([^)]*\)\s*)?\w+\s*\(/m.test(text))
        score += 0.38;
    if (/\bfmt\.(?:Print|Printf|Println|Sprintf|Errorf)\s*\(/.test(text))
        score += 0.32;
    if (/\b\w+\s*:=\s*/.test(text))
        score += 0.25;
    if (/^\s*import\s*(?:\(|"|\w+\s+")/m.test(text))
        score += 0.2;
    if (/\btype\s+\w+\s+struct\s*\{/.test(text))
        score += 0.18;
    if (/\b(?:go\s+\w+\(|defer\s+|chan\s+|err\s*!=\s*nil)/.test(text))
        score += 0.14;
    if (/\bfunction\s+\w+|=>|\bconst\s+\w+\s*=/.test(text))
        score -= 0.25;
    if (/^\s*package\s+[\w.]+\s*;/m.test(text))
        score -= 0.2;
    return Math.max(0, Math.min(0.95, score));
}

function scorePowershell(text: string): number {
    let score = 0;
    const cmdlets = countMatches(text, /\b(?:Get|Set|New|Remove|Add|Invoke|Write|Start|Stop|Test|Import|Export|Select|Where|ForEach|Sort|Out|ConvertTo|ConvertFrom|Clear|Copy|Move|Rename)-[A-Z][A-Za-z]+\b/g);
    if (cmdlets > 0)
        score += Math.min(0.5, 0.25 + cmdlets * 0.12);
    if (/^\s*\$[A-Z_][\w:]*\s*=/im.test(text))
        score += 0.2;
    if (/\b(?:param|begin|process|end)\s*\(/.test(text))
        score += 0.2;
    if (/\[(?:Parameter|CmdletBinding|string|int|bool)\]/.test(text))
        score += 0.18;
    if (/\b(?:-eq|-ne|-gt|-ge|-lt|-le|-like|-match|-contains)\b/.test(text))
        score += 0.15;
    if (/\$(?:true|false|null)\b/i.test(text))
        score += 0.1;
    if (/@\{\s*[\w'"]+\s*=/.test(text))
        score += 0.1;
    if (/^\s*@echo\s+off\b/m.test(text) || /^\s*(?:echo|set|if\s+exist|goto)\b/m.test(text))
        score -= 0.2;
    if (/^\s*#!.*\b(?:ba|z)?sh\b/m.test(text))
        score -= 0.2;
    return Math.max(0, Math.min(0.95, score));
}

function scoreBash(text: string): number {
    let score = 0;
    if (/^#!.*\b(?:ba|z|da|k)?sh\b/m.test(text))
        score += 0.7;
    const commands = countMatches(text, /^\s*(?:sudo\s+)?(?:echo|printf|export|cd|ls|cp|mv|rm|mkdir|chmod|chown|grep|sed|awk|cat|curl|wget|apt|yum|tar|git|npm|pnpm|docker|kill|source|read)\b/gm);
    if (commands > 0)
        score += Math.min(0.4, 0.16 + commands * 0.08);
    if (/^\s*if\s+\[\[?\s/m.test(text))
        score += 0.2;
    if (/^\s*(?:then|fi|done|esac)\b/m.test(text))
        score += 0.12;
    if (/^\s*(?:for\s+\w+\s+in\b|while\s+(?:\S.*|[\t\v\f \xA0\u1680\u2000-\u200A\u202F\u205F\u3000\uFEFF]);\s*do|case\s+(?:\S.*|[\t\v\f \xA0\u1680\u2000-\u200A\u202F\u205F\u3000\uFEFF])\s+in)\b/m.test(text))
        score += 0.15;
    if (/^\s*function\s+\w+\s*\(\)|^\s*\w+\s*\(\)\s*\{/m.test(text))
        score += 0.15;
    if (/\$\{?\w+\}?/.test(text))
        score += 0.08;
    if (/\|\s*(?:grep|awk|sed|sort|head|tail|wc)\b/.test(text))
        score += 0.12;
    if (/&&|\|\||2>&1/.test(text))
        score += 0.05;
    if (/\b(?:Write-Host|Get-ChildItem|Set-Item|param\s*\()/.test(text))
        score -= 0.25;
    if (/^\s*@echo\s+off\b/m.test(text))
        score -= 0.2;
    return Math.max(0, Math.min(0.95, score));
}

function scoreBatch(text: string): number {
    let score = 0;
    if (/^\s*@echo\s+off\b/m.test(text))
        score += 0.48;
    if (/^\s*echo(?:\s|\.)/m.test(text))
        score += 0.14;
    if (/^\s*set\s+[A-Za-z_]\w*=.*$/m.test(text))
        score += 0.2;
    if (/^\s*if\s+(?:not\s+)?exist\b/m.test(text))
        score += 0.25;
    if (/^\s*goto\s+\w+/m.test(text))
        score += 0.2;
    if (/^\s*:\w+\s*$/m.test(text))
        score += 0.12;
    if (/^\s*(?:call|rem|cls|dir|start|copy|move|del|ren)\b/m.test(text))
        score += 0.1;
    if (/^\s*for\s+%%?[A-Za-z]\s+in\b/m.test(text))
        score += 0.2;
    if (/%[A-Z_]\w*%/i.test(text))
        score += 0.18;
    if (/^\s*::/m.test(text))
        score += 0.08;
    if (/^\s*#!|\b(?:fi|done|esac)\b/.test(text))
        score -= 0.2;
    return Math.max(0, Math.min(0.95, score));
}

function scoreSql(text: string): number {
    let score = 0;
    const firstLine = text.split('\n').find(line => line.trim() && !/^\s*--/.test(line));
    if (firstLine && SQL_VERB.test(firstLine))
        score += 0.4;
    const words = countMatches(text, /\b(?:SELECT|FROM|WHERE|INSERT\s+INTO|VALUES|UPDATE|SET|DELETE|CREATE|ALTER|DROP|TABLE|INDEX|VIEW|DATABASE|JOIN|LEFT\s+JOIN|INNER\s+JOIN|ON|GROUP\s+BY|ORDER\s+BY|HAVING|LIMIT|OFFSET|UNION|PRIMARY\s+KEY|FOREIGN\s+KEY|REFERENCES|NOT\s+NULL|VARCHAR|INTEGER|BIGINT|DEFAULT)\b/gi);
    if (words >= 2)
        score += Math.min(0.45, 0.18 + words * 0.06);
    if (/;\s*$/m.test(text))
        score += 0.05;
    if (/^\s*--.*$/m.test(text))
        score += 0.05;
    if (/\b(?:const|let|var|function|def)\s+\w+/.test(text) && !/SELECT|INSERT|UPDATE|DELETE/i.test(text))
        score -= 0.2;
    return Math.max(0, Math.min(0.95, score));
}

function scorePhp(text: string): number {
    let score = 0;
    if (/<\?php\b/i.test(text))
        score += 0.9;
    if (/\$\w+\s*=/.test(text))
        score += 0.16;
    if (/\becho\s+['"]/.test(text))
        score += 0.12;
    if (/->\w+\s*\(/.test(text))
        score += 0.08;
    if (/^\s*(?:require|include)(?:_once)?\s*\(?/m.test(text))
        score += 0.08;
    if (/\bfunction\s+\w+\s*\(\s*\$/.test(text))
        score += 0.25;
    if (/\barray\s*\(/.test(text))
        score += 0.12;
    if (/^\s*@echo\s+off\b|\bWrite-Host\b|\bGet-[A-Z]\w+/.test(text))
        score -= 0.25;
    if (/^\s*<(?:!DOCTYPE|html)\b/i.test(text))
        score -= 0.25;
    if (!/<\?php/i.test(text) && score < 0.45)
        return 0;
    return Math.max(0, Math.min(0.95, score));
}

function scoreCss(text: string): number {
    let score = 0;
    const declarations = countMatches(text, /^\s*[A-Z-]+\s*:\s*(?:[^\s;{}][^;{}\n]*|[\t\v\f\r \xA0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]);/gim);
    if (declarations > 0)
        score += Math.min(0.35, 0.14 + declarations * 0.1);
    if (/(?:^|\})\s*[.#]?[A-Z][\w-]*[\s,>+~:]*(?:[^\s+,:;>{}~][^{};\n]*)?\{/i.test(text))
        score += 0.22;
    if (/@media\b|@import\b|@keyframes\b|@font-face\b/.test(text))
        score += 0.18;
    if (/!important\b/.test(text))
        score += 0.1;
    if (/#[0-9a-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\s*\(/.test(text))
        score += 0.08;
    if (/(?:^|\n)\s*(?:const|let|var|function|def|fn|func|class\s+\w+\s*\{|import\s+)/.test(text))
        score -= 0.3;
    if (/\$[\w-]+\s*:|@mixin\b|@include\b|@extend\b|&:(?:hover|focus|active)/.test(text))
        score -= 0.15;
    return Math.max(0, Math.min(0.9, score));
}

function scoreScss(text: string): number {
    let score = 0;
    if (/\$[\w-]+\s*:/.test(text))
        score += 0.36;
    if (/@mixin\b|@include\b|@extend\b|@use\b|@forward\b/.test(text))
        score += 0.3;
    if (/&:(?:hover|focus|active|before|after)|\s&\s*\{/.test(text))
        score += 0.22;
    if (/#\{[^}]+\}/.test(text))
        score += 0.2;
    if (/%[A-Z][\w-]*\s*\{/i.test(text))
        score += 0.15;
    const declarations = countMatches(text, /^\s*[A-Z-]+\s*:\s*(?:[^\s;{}][^;{}\n]*|[\t\v\f\r \xA0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]);/gim);
    if (declarations > 0)
        score += 0.14;
    if (/\}\s*[.#&][^{}]*\{/.test(text))
        score += 0.12;
    if (/(?:^|\n)\s*(?:const|let|var|function|def)\s+/.test(text))
        score -= 0.25;
    return Math.max(0, Math.min(0.94, score));
}

function scoreIni(text: string): number {
    let score = 0;
    const sections = countMatches(text, /^\s*\[[^\]\r\n]+\]\s*$/gm);
    const pairs = countMatches(text, /^\s*[\w.-]+\s*=\s*(?:[^\s=][^=\r\n]*)?$/gm);
    const comments = countMatches(text, /^\s*[;#].*$/gm);
    if (sections > 0)
        score += 0.3;
    if (pairs > 0)
        score += Math.min(0.4, 0.16 + pairs * 0.08);
    if (comments > 0)
        score += 0.06;
    if (sections > 0 && pairs > 0)
        score += 0.15;
    if (/^\s*\[\[.+\]\]\s*$/m.test(text))
        score -= 0.15;
    if (/^\s*[\w.-]+\s*=\s*["'[{]/m.test(text))
        score -= 0.2;
    if (/:\s+(?:\S.*|[\t\v\f \xA0\u1680\u2000-\u200A\u202F\u205F\u3000\uFEFF])$/m.test(text) || /^\s*-\s+\S/m.test(text))
        score -= 0.15;
    if (pairs === 0 && sections === 0)
        score = 0;
    return Math.max(0, Math.min(0.9, score));
}

function scoreToml(text: string): number {
    let score = 0;
    const sections = countMatches(text, /^\s*\[[^\]\r\n]+\]\s*$/gm);
    const arraySections = countMatches(text, /^\s*\[\[[^\]\r\n]+\]\]\s*$/gm);
    const pairs = countMatches(text, /^\s*[\w.-]+\s*=\s*(?:\S.*|[\t\v\f \xA0\u1680\u2000-\u200A\u202F\u205F\u3000\uFEFF])$/gm);
    const quoted = countMatches(text, /^\s*[\w.-]+\s*=\s*(?:"(?:[^"\\]|\\.)*"|'[^']*')/gm);
    if (sections > 0)
        score += 0.16;
    if (arraySections > 0)
        score += 0.3;
    if (pairs > 0)
        score += Math.min(0.3, 0.12 + pairs * 0.05);
    if (quoted > 0)
        score += Math.min(0.28, 0.12 + quoted * 0.07);
    if (/^\s*[\w.-]+\s*=\s*\[[^\]]*\]/m.test(text))
        score += 0.2;
    if (/^\s*[\w.-]+\s*=\s*\{[^}]*\}/m.test(text))
        score += 0.16;
    if (/^\s*[\w.-]+\s*=\s*\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2})?/m.test(text))
        score += 0.26;
    if (/^\s*[\w.-]+\s*=\s*(?:true|false)\s*$/m.test(text))
        score += 0.1;
    if (/^\s*(?:#|;).*$/m.test(text))
        score += 0.03;
    if (sections > 0 && pairs > 0 && quoted === 0)
        score -= 0.12;
    if (/:\s+\S/.test(text) && pairs === 0)
        score = 0;
    if (pairs === 0 && sections === 0 && arraySections === 0)
        score = 0;
    return Math.max(0, Math.min(0.93, score));
}

function scoreYaml(text: string): number {
    let score = 0;
    const mappings = countMatches(text, /^\s*[\w.-]+\s*:(?:\s+(?:[^\s;][^;\n]*)?)?$/gm);
    const lists = countMatches(text, /^\s*-\s+\S.*$/gm);
    const nested = countMatches(text, /^\s{2,}[\w.-]+\s*:(?:\s+(?:[^\s;][^;\n]*)?)?$/gm);
    if (/^\s*---\s*$/m.test(text))
        score += 0.25;
    if (mappings >= 2) {
        score += Math.min(0.55, 0.24 + mappings * 0.09);
        score += 0.2;
    }
    else if (mappings === 1) {
        score += 0.18;
    }
    if (lists > 0)
        score += Math.min(0.28, 0.14 + lists * 0.06);
    if (nested > 0)
        score += 0.12;
    if (/^\s*#.*$/m.test(text))
        score += 0.04;
    if (/^\s*[\w.-]+\s*:\s*[|>][+-]?\s*$/m.test(text))
        score += 0.12;
    if (/\b(?:true|false|null|yes|no)\s*$/m.test(text))
        score += 0.04;
    if (/^\s*\[[^\]\r\n]+\]\s*$/m.test(text) || /^\s*[\w.-]+\s*=\s*(?:\S.*|[\t\v\f \xA0\u1680\u2000-\u200A\u202F\u205F\u3000\uFEFF])$/m.test(text))
        score -= 0.3;
    if (/(?:^|\n)\s*(?:def|class|import|from|function|const|let|var)\s+/.test(text))
        score -= 0.25;
    if (mappings === 0 && lists === 0)
        score = 0;
    return Math.max(0, Math.min(0.9, score));
}

const DETECTORS: Record<string, (text: string) => number> = {
    javascript: scoreJavaScript,
    typescript: scoreTypeScript,
    python: scorePython,
    c: scoreC,
    cpp: scoreCpp,
    csharp: scoreCsharp,
    java: scoreJava,
    rust: scoreRust,
    go: scoreGo,
    powershell: scorePowershell,
    bash: scoreBash,
    batch: scoreBatch,
    sql: scoreSql,
    php: scorePhp,
    css: scoreCss,
    scss: scoreScss,
    yaml: scoreYaml,
    toml: scoreToml,
    ini: scoreIni,
};

const CANDIDATE_RULES: [RegExp, string[]][] = [
    [/#include\b|\b(?:int|void|char|float|double)\s+\w+\s*\([^)]*\)\s*\{|\b(?:printf|malloc|free)\s*\(/, ['c', 'cpp']],
    [/\b(?:std::|using\s+namespace\s+std|cout\s*<<|cin\s*>>|template\s*<|nullptr\b|#include\s*<(?:iostream|vector|string|map|algorithm|memory|thread)>)/, ['cpp', 'c']],
    [/\b(?:using\s+System\b|Console\.\w+|static\s+void\s+Main\s*\(|get\s*;\s*set\s*;)/, ['csharp']],
    [/\b(?:public\s+static\s+void\s+main\s*\(\s*String|System\.out\.|import\s+java\.|@Override\b|implements\s+\w+|extends\s+\w+)/, ['java']],
    [/\b(?:package\s+[a-z_]\w*\s*$|func\s+\w+\s*\(|fmt\.\w+|:=|go\s+\w+\(|defer\s+|chan\s+)/m, ['go']],
    [/\b(?:fn\s+\w+|let\s+mut\b|impl\s+(?:\w+\s*)?\{|println!\s*\(|use\s+(?:std|crate|super)::|#\[derive|pub\s+fn\b|match\s+\w+\s*\{)/, ['rust']],
    [/\b(?:def\s+\w+\s*\(|from\s+[\w.]+\s+import\b|import\s+[\w.]+\b|print\s*\(|__name__|elif\b|self\.|None\b|True\b|False\b)/, ['python']],
    [/\b(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=|function\s*(?:\w+\s*)?\(|=>|\bconsole\.\w+|\bimport\s+(?:\S[^\n]*)?\bfrom\s+['"]|\bexport\s+(?:default|const|function|class)|\brequire\s*\(|\bmodule\.exports\b/, ['javascript', 'typescript']],
    [/\b(?:interface\s+\w+|type\s+\w+\s*=|enum\s+\w+|:\s*(?:string|number|boolean|any|void|unknown|never|object|Record<|Array<|Promise<)|\breadonly\s+\w+|\bas\s+(?:const|string|number|unknown)\b)/, ['typescript', 'javascript']],
    [/\b(?:Get|Set|New|Remove|Add|Invoke|Write|Start|Stop|Test|Import|Export|Select|Where|ForEach|Sort|Out|ConvertTo|ConvertFrom)-[A-Z]\w+|\$[A-Za-z_][\w:]*\s*=|\bparam\s*\(|-eq\b|-ne\b/, ['powershell', 'bash', 'php']],
    [/^\s*@echo\s+off\b|%\w+%|^\s*(?:if\s+(?:not\s+)?exist|goto|call|rem)\b|^\s*:\w+\s*$/im, ['batch']],
    [/^\s*(?:echo|printf|export|cd|ls|cp|mv|rm|mkdir|chmod|grep|sed|awk|cat|curl|wget|sudo|apt|yum|tar|git|npm|pnpm|docker)\b|^\s*(?:if\s+\[|then\b|fi\b|done\b|case\s+(?:\S.*|[\t\v\f \xA0\u1680\u2000-\u200A\u202F\u205F\u3000\uFEFF])\s+in\b|function\s+\w+\s*\(\))|\|\s*(?:grep|awk|sed|sort|head|tail)\b/im, ['bash']],
    [/\b(?:SELECT|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|CREATE\s+(?:TABLE|INDEX|VIEW|DATABASE)|ALTER\s+TABLE|DROP\s+TABLE)\b/i, ['sql']],
    [/<\?php\b/i, ['php']],
    [/^\s*[.#]?[A-Z][\w-]*[\s,>+~:]*(?:[^\s+,:;>{}~][^{};\n]*)?\{|^\s*[A-Z-]+\s*:\s*(?:[^\s;{}][^;{}\n]*|[\t\v\f\r \xA0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]);/im, ['css', 'scss']],
    [/\$[\w-]+\s*:|@mixin\b|@include\b|@extend\b|@use\b|&:(?:hover|focus|active)|#\{/, ['scss', 'css']],
    [/^\s*\[[^\]\r\n]+\]\s*$/m, ['toml', 'ini', 'yaml']],
    [/^\s*[\w.-]+\s*=\s*(?:\S.*|[\t\v\f \xA0\u1680\u2000-\u200A\u202F\u205F\u3000\uFEFF])$/m, ['toml', 'ini', 'yaml']],
    [/^\s*[\w.-]+\s*:\s+(?:\S.*)?$|^\s*-\s+\S/m, ['yaml']],
    [/\b(?:class|struct)\s+\w[^{]*\{/, ['java', 'csharp', 'cpp', 'javascript', 'typescript']],
];

function pickCandidates(text: string): string[] {
    const languages = new Set<string>();
    for (const [re, langs] of CANDIDATE_RULES) {
        if (re.test(text)) {
            for (const lang of langs)
                languages.add(lang);
        }
    }
    return [...languages];
}

function classify(text: string, truncated: boolean): ILanguageDetectionResult {
    const diff = detectDiff(text);
    if (diff)
        return diff;
    const php = detectPhp(text);
    if (php)
        return php;
    const shebang = detectShebang(text);
    if (shebang)
        return shebang;
    const docker = detectDockerfile(text);
    if (docker)
        return docker;
    const json = detectJson(text, truncated);
    if (json)
        return json;
    const markup = detectMarkup(text);
    if (markup)
        return markup;
    const sqlStrong = detectSqlStrong(text);
    if (sqlStrong)
        return sqlStrong;

    const candidates = pickCandidates(text);
    if (candidates.length === 0)
        return NO_DETECTION;

    const scored = candidates
        .map((language) => {
            const score = DETECTORS[language]?.(text) ?? 0;
            return { language, score };
        })
        .filter(item => item.score > 0)
        .sort((a, b) => b.score - a.score);

    if (scored.length === 0)
        return NO_DETECTION;
    const [best, second] = scored;
    if (best.score < SCORE_THRESHOLD)
        return NO_DETECTION;
    if (second && best.score - second.score < AMBIGUITY_MARGIN)
        return NO_DETECTION;
    return result(best.language, Math.min(0.95, best.score));
}

export function detectLanguage(rawText: string): ILanguageDetectionResult {
    if (!rawText)
        return NO_DETECTION;
    const key = hashText(rawText);
    const cached = cacheGet(key);
    if (cached)
        return cached;

    const normalized = rawText.replace(/\r\n?/g, '\n').trim();
    if (normalized.length < MIN_SNIPPET_LENGTH) {
        cacheSet(key, NO_DETECTION);
        return NO_DETECTION;
    }

    const truncated = normalized.length > MAX_ANALYSIS_LENGTH;
    const sample = truncated
        ? `${normalized.slice(0, SAMPLE_PREFIX)}\n${normalized.slice(-SAMPLE_SUFFIX)}`
        : normalized;
    const detection = classify(sample, truncated);
    cacheSet(key, detection);
    return detection;
}
