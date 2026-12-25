/**
 * Marked hands every block `start` hook the rest of the document for each paragraph,
 * but only to find where that paragraph is interrupted. A blank line ends it anyway,
 * so looking further only makes parsing quadratic.
 */
export function paragraphScope(src: string): string {
    const end = src.indexOf('\n\n');

    return end === -1 ? src : src.slice(0, end + 1);
}
