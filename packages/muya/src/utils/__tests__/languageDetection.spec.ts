import { describe, expect, it } from 'vitest';
import { detectLanguage, labelForLanguage, LANGUAGE_LABELS } from '../languageDetection';

describe('detectLanguage', () => {
    const cases: [string, string, string][] = [
        [
            'JSON',
            '{\n  "name": "markdown-core",\n  "version": "1.0.0",\n  "private": true\n}\n',
            'json',
        ],
        [
            'JSONC',
            '{\n  // comment\n  "name": "markdown-core",\n  "items": [1, 2,],\n}\n',
            'json5',
        ],
        [
            'YAML',
            'name: markdown-core\nversion: 1.0.0\ntags:\n  - editor\n  - markdown\ndescription: "Offline editor"\n',
            'yaml',
        ],
        [
            'TOML',
            '[package]\nname = "markdown-core"\nversion = "0.24.0"\nedition = "2024"\n\n[dependencies]\nserde = { version = "1", features = ["derive"] }\n',
            'toml',
        ],
        [
            'XML',
            '<?xml version="1.0" encoding="UTF-8"?>\n<root>\n  <item id="1">value</item>\n</root>\n',
            'xml',
        ],
        [
            'HTML',
            '<!DOCTYPE html>\n<html>\n  <body>\n    <div class="app">Hello</div>\n  </body>\n</html>\n',
            'html',
        ],
        [
            'CSS',
            '.editor {\n  display: flex;\n  color: #333;\n  padding: 8px 12px;\n}\n',
            'css',
        ],
        [
            'SCSS',
            '$primary: #0f766e;\n.card {\n  color: $primary;\n  &:hover {\n    background: lighten($primary, 10%);\n  }\n}\n',
            'scss',
        ],
        [
            'JavaScript',
            'const total = items.reduce((sum, item) => sum + item.price, 0);\nconsole.log(total);\n',
            'javascript',
        ],
        [
            'TypeScript',
            `interface User {
  id: number
  name: string
}

function greet(user: User): string {
  return \`Hello \${user.name}\`;
}
`,
            'typescript',
        ],
        [
            'Python',
            'def greet(name: str) -> str:\n    return f"Hello {name}"\n\nif __name__ == "__main__":\n    print(greet("world"))\n',
            'python',
        ],
        [
            'C',
            '#include <stdio.h>\n\nint main(void) {\n    printf("hello\\n");\n    return 0;\n}\n',
            'c',
        ],
        [
            'C++',
            '#include <iostream>\n#include <vector>\n\nint main() {\n    std::vector<int> values{1, 2, 3};\n    std::cout << values.size() << std::endl;\n    return 0;\n}\n',
            'cpp',
        ],
        [
            'C#',
            'using System;\n\nnamespace Demo {\n    public class Program {\n        public static void Main(string[] args) {\n            Console.WriteLine("hello");\n        }\n    }\n}\n',
            'csharp',
        ],
        [
            'Java',
            'package com.example;\nimport java.util.List;\n\npublic class Main {\n    public static void main(String[] args) {\n        System.out.println("hello");\n    }\n}\n',
            'java',
        ],
        [
            'Rust',
            'use std::collections::HashMap;\n\nfn main() {\n    let mut values: Vec<i32> = vec![1, 2, 3];\n    values.push(4);\n    println!("{:?}", values);\n}\n',
            'rust',
        ],
        [
            'Go',
            'package main\n\nimport "fmt"\n\nfunc main() {\n    message := "hello"\n    fmt.Println(message)\n}\n',
            'go',
        ],
        [
            'PowerShell',
            '$name = "world"\nWrite-Host "Hello $name"\nGet-ChildItem -Path . | Select-Object Name\n',
            'powershell',
        ],
        [
            'Bash',
            '#!/usr/bin/env bash\nset -euo pipefail\n\nfor file in *.md; do\n  echo "Processing $file"\ndone\n',
            'bash',
        ],
        [
            'Batch',
            '@echo off\nsetlocal\nset NAME=world\necho Hello %NAME%\nif exist package.json goto found\n:found\nexit /b 0\n',
            'batch',
        ],
        [
            'SQL',
            'SELECT id, name\nFROM users\nWHERE active = 1\nORDER BY name DESC;\n',
            'sql',
        ],
        [
            'PHP',
            '<?php\n$name = "world";\necho "Hello $name";\n?>\n',
            'php',
        ],
        [
            'Dockerfile',
            'FROM node:24-alpine\nWORKDIR /app\nCOPY package.json ./\nRUN npm ci --omit=dev\nCMD ["node", "index.js"]\n',
            'docker',
        ],
        [
            'INI',
            '[core]\n\trepositoryformatversion = 0\n\tbare = false\n\n[remote "origin"]\n\turl = https://example.com/repo.git\n',
            'ini',
        ],
        [
            'Diff',
            'diff --git a/file.txt b/file.txt\nindex 1234567..89abcde 100644\n--- a/file.txt\n+++ b/file.txt\n@@ -1,3 +1,4 @@\n line\n+added line\n',
            'diff',
        ],
    ];

    for (const [name, text, expected] of cases) {
        it(`detects ${name}`, () => {
            const result = detectLanguage(text);
            expect(result.language).toBe(expected);
            expect(result.label).toBe(labelForLanguage(expected));
            expect(result.confidence).toBeGreaterThanOrEqual(0.6);
        });
    }

    it('detects a short Python function without type hints', () => {
        expect(detectLanguage('def run(section):\n    value = section * 2\n    return value\n').language).toBe('python');
    });

    it('requires valid JSON instead of a brace-looking snippet', () => {
        expect(detectLanguage('{\n  key: value,\n  broken\n}').language).toBeNull();
    });

    it('treats tiny or ambiguous snippets as plain text', () => {
        expect(detectLanguage('').language).toBeNull();
        expect(detectLanguage('hello').language).toBeNull();
        expect(detectLanguage('key: value').language).toBeNull();
        expect(detectLanguage('a = 1').language).toBeNull();
    });

    it('handles CRLF input', () => {
        expect(detectLanguage('{\r\n  "a": 1\r\n}\r\n').language).toBe('json');
    });

    it('labels every supported language', () => {
        for (const language of Object.keys(LANGUAGE_LABELS))
            expect(labelForLanguage(language)).not.toBe('');
    });

    it('analyzes an exceptionally large block from a bounded sample', () => {
        const source = `const rows = [\n${'  { id: 1, name: "row" },\n'.repeat(40000)}];\n`;
        expect(source.length).toBeGreaterThan(256 * 1024);
        expect(detectLanguage(source).language).toBe('javascript');
    });
});
