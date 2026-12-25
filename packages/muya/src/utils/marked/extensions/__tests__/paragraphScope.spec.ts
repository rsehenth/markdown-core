// @vitest-environment happy-dom

import { describe, expect, it } from 'vitest';
import { MarkdownToState } from '../../../../state/markdownToState';
import { paragraphScope } from '../paragraphScope';

function names(markdown: string) {
    return new MarkdownToState({
        frontMatter: false,
        texMathDollars: true,
        superSubScript: false,
        footnote: true,
        multilineBlockquote: true,
    } as ConstructorParameters<typeof MarkdownToState>[0]).generate(markdown).map(({ name }) => name);
}

describe('paragraphScope', () => {
    it('stops at the first blank line and keeps the newline that closes a fence', () => {
        expect(paragraphScope('a\n>>>\n\nb\n$$\n')).toBe('a\n>>>\n');
        expect(paragraphScope('a\nb')).toBe('a\nb');
    });

    it.each([
        ['multi-line quote', '>>>\nquote\n>>>', 'block-quote'],
        ['math block', '$$\nx\n$$', 'math-block'],
        ['footnote', '[^1]: note', 'footnote'],
    ])('still lets a %s interrupt a paragraph, directly or after a blank line', (_, block, name) => {
        expect(names(`text\n${block}\n`)).toEqual(['paragraph', name]);
        expect(names(`text\n\nmore\n${block}\n`)).toEqual(['paragraph', 'paragraph', name]);
    });
});
