# Welcome to Markdown Core

A fast, local editor and viewer for technical documents. This page is a real Markdown file: **edit anything**, and save it only if you want to keep your changes.

> **Tip:** switch between *Reading*, *Editing* and *Source* at the top of the window.

## Text that reads well

You can write **bold**, *italic*, ~~struck through~~ and `inline code`, add a [link](https://github.com/rsehenth/markdown-core), or type `/` on an empty line to insert a block.

## Tables

| Feature             | What you get                          | Where                |
| ------------------- | ------------------------------------- | -------------------- |
| Syntax highlighting | Colored code in many languages        | Every code block     |
| Status words        | PASS, WARNING and ERROR stand out     | Reading mode         |
| Copy all            | The whole document as Markdown        | Top bar              |
| Print and export    | Paper, PDF or HTML                    | Top bar and **File** |

## Code in color

```js
const prices = [12.5, 8, 30]

// Add up a list of prices.
export function total(items) {
  return items.reduce((sum, price) => sum + price, 0)
}

console.log(`Total: ${total(prices)}`)
```

```python
from dataclasses import dataclass

@dataclass
class Task:
    title: str
    done: bool = False

tasks = [Task("Write"), Task("Review", done=True)]
print([task.title for task in tasks if not task.done])
```

```json
{
  "name": "markdown-core",
  "offline": true,
  "modes": ["reading", "editing", "source"],
  "version": 1
}
```

```css
.card {
  padding: 1rem;
  border-radius: 10px;
  color: #1f6f66;
  transition: transform 150ms ease;
}
```

```powershell
Get-ChildItem -Filter *.md | Sort-Object Length -Descending | Select-Object -First 5
```

```diff
- const retries = 1
+ const retries = 3
```

## Technical reports

In Reading mode, status words are colored. The file itself is not changed.

```log
10:42:01 INFO    service started
10:42:05 WARNING retrying connection
10:42:09 ERROR   connection refused
10:42:12 SUCCESS connection restored
```

## Lists and checklists

1. Write
2. Review
3. Share

- [x] Open Markdown Core
- [ ] Change the theme in **Preferences**
- [ ] Open one of your own documents

## A little math

The area of a circle is $A = \pi r^2$.

## GitHub Alerts

Turn on **GitHub Alerts** in Preferences to see this as an alert.

> [!NOTE]
> You can open this guide again from **Help**.
