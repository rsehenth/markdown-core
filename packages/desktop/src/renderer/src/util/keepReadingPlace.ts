import { nextTick } from 'vue'

/** Applies a change that re-flows the document and keeps the top block where it was. */
export const keepReadingPlace = (change: () => void): void => {
  const scroller =
    document.querySelector<HTMLElement>('.source-code') ??
    document.querySelector<HTMLElement>('.editor-component')
  const top = (): number => scroller!.getBoundingClientRect().top
  const block = scroller?.scrollTop
    ? [...scroller.querySelectorAll('.mu-container > *, .CodeMirror-code > *')].find(
      (element) => element.getBoundingClientRect().bottom > top()
    )
    : undefined
  if (!scroller || !block) return change()
  const offset = block.getBoundingClientRect().top - top()
  change()
  void nextTick().then(() =>
    requestAnimationFrame(() => {
      scroller.scrollTop += block.getBoundingClientRect().top - top() - offset
    })
  )
}
