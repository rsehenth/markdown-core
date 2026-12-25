# Welcome to Markdown Core

**Version 1.3.0**

This is a real Markdown document. Try the tools below, then save a copy if you want to keep your edits. You can open a fresh copy from **Help → Welcome Guide → Quick guide**.

## Find your way around

Open a few documents and switch between their tabs. File icons identify document types, folder hints distinguish files with the same name, and the bar at the bottom of the window shows the full path of the active file. The buttons at the top switch between **Reading**, **Editing** and **Source**.

| Try | Where |
| --- | --- |
| Give a report or a wide table more room | Choose Document, Wide, Technical Editor or Focus in the layout menu |
| Adjust line guides, spacing, wrap and active-line highlighting | Open View in the status bar |
| Edit a heading, format text or insert a table | Open the formatting panel with the **A** button at the top right in Editing mode |
| Insert a heading at the cursor | Choose a level from the **+** button beside the table of contents title |
| Follow exact line numbers | Switch to Source or open a plain-text file |

## Read at your own pace

Choose **Comfortable**, **Compact**, **Extended reading** or **Technical** in the reading preset menu. Use **Custom** for your own typography. Presets work with any document layout and theme.

Open **Focus Reading** to hide the surrounding panels. The focus bar shows your progress and lets you change text size or the reading preset. Press **Escape** to return to your workspace.

## Keep your place

The outline follows the current heading. Right-click a heading to copy or fold its section. Open **Navigation** in the status bar to add a bookmark and return to it later. Markdown Core can also remember where you stopped reading.

Use **Find in Open Documents** to search across open tabs, including unsaved edits. In Source mode or a text file, use **Go to Line** to jump to a logical line. Use **Back** and **Forward** to revisit recent jumps.

## Read a technical report

Reading mode highlights status words and numbers fenced code. Edit the example in **Editing** or **Source** to see the result.

| Verification | Result | Notes |
| --- | --- | --- |
| Package inventory | PASS | All expected files are present |
| Retry budget | WARNING | One retry was used |
| First connection | ERROR | The next attempt succeeded |

```js
const attempts = [false, true]
const successful = attempts.filter(Boolean).length
console.log(`Successful attempts: ${successful}/${attempts.length}`)
```

## Explore Log Analysis

Open **Log Analysis** from the View menu or the status bar. Filter by severity, search for `connection`, and jump between matching lines. Use the filtered copy or export action to share the matching records. Log Analysis reads the document without editing it.

```log
2026-06-01 10:42:01 INFO Service started
2026-06-01 10:42:05 | WARN | Retrying connection
2026-06-01 10:42:09 ERROR Connection refused
    at connect (worker.js:24:8)
{"timestamp":"2026-06-01T10:42:12Z","level":"SUCCESS","message":"Connection restored"}
```

## Try an edit

- [x] Open the demonstration document.
- [ ] Select some text and apply **bold** from the formatting panel.
- [ ] Try a new reading preset and return to your bookmark.

You can also insert a link, a table or a formula like $A = \pi r^2$. The Quick guide lists keyboard shortcuts, and the toolbar can print the current document.

Automatic update checks are off by default. Turn them on in **Preferences → Updates** to see a notice when a new version is available. Nothing is downloaded or installed until you choose.
