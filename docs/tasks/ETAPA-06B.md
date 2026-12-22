# Stage 06B — Document Integrity

Status: complete, **approved by the owner**. Base commit: `cc890b73` (Stage 06).

Scope: the intermittent failure of the `reading-mode` E2E test "closing a locked dirty tab honors Cancel, then explicitly unlocks and saves", recorded in Stage 06.

## Conclusion

The defect was in the synchronization of the test. The application handles Cancel, Save and Discard correctly, and no application code was changed.

The old test was also worse than flaky: it could **pass without ever exercising Cancel**. It has been corrected and now also covers Discard.

## Root cause

The test replaced `dialog.showMessageBox` with a function answering Cancel, clicked the close icon, waited for `.mu-read-only` to be visible, and then replaced the answer with Save. `.mu-read-only` was already visible before the click, so that wait proved nothing.

Closing a tab first requests an asynchronous checkpoint of the editor contents and only then shows the dialog. The answer was replaced during that interval. Trace of a failing run, in milliseconds:

| Time  | Event                                                             |
| ----- | ----------------------------------------------------------------- |
| 187   | Test sets the answer to Cancel                                    |
| 215   | Application starts closing the tab (first click)                  |
| 220   | Test sets the answer to Save                                      |
| 222   | Test starts the second click; the tab is still open               |
| 223   | Application shows the **first** dialog and receives **Save**      |
| 248   | Document saved and tab closed, as requested                       |
| 6,227 | The second click gives up waiting for a tab that no longer exists |

The outcome depended on when the second click landed:

- After the tab closed: the click waited until the timeout. This is the reported failure.
- While the first close was still pending: the application ignored the click, the first dialog received Save, and the test passed without Cancel ever being answered.

## Causes considered

| Candidate                      | Finding                                                                                                                       |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Real application behavior      | Correct. It did what the simulated answer requested.                                                                          |
| Test synchronization           | **Cause.**                                                                                                                    |
| Handling of modified documents | Correct. The tab closes only after the save reports success, and a second checkpoint aborts the close if newer edits exist.   |
| Locked reading state           | Not involved. The document is unlocked only for the explicit save.                                                            |
| Close confirmation dialog      | Correct. Escape and the window close button map to Cancel. Discard applies only to the revision that was shown in the dialog. |

## Correction

`packages/desktop/test/e2e/reading-mode.spec.ts`: the test counts the dialogs and waits until the first one has been answered before changing the answer, the pattern already used by `issue-5686-opened-files-actions`. No assertion was removed. It now also requires that:

- after Cancel, the tab is open and marked as unsaved, the edit is visible, and the file is unchanged;
- the second click shows a second dialog, which happens only if the document is still open and unsaved;
- Save closes the tab and the file contains the edit;
- Discard, in a second case of the same test, closes the tab only after its own dialog and leaves the file unchanged.

## Evidence

Defects were injected into the local build output and reverted afterwards (same file hash before and after).

| Application build           | Old test                     | Corrected test                    |
| --------------------------- | ---------------------------- | --------------------------------- |
| Unmodified                  | 6 of 8 runs failed           | 10 of 10 runs passed (5 per case) |
| Dialog delayed by 300 ms    | Passed, Cancel not exercised | Passed (both cases)               |
| Cancel behaves as Discard   | **Passed** (with the delay)  | Failed, as it should              |
| Save closes without writing | Not run                      | Failed, as it should              |

The five repetitions per case were run once, after the cause was known, because the old test failed in most runs. Type check and ESLint pass; three existing lint warnings remain in the file.

All runs used temporary documents and temporary profiles. Tests that use the system clipboard were not run.

## Not covered

Validation of the native dialog and of closing the whole window is scheduled for Stage 08.

- The native dialog itself is simulated. The mapping of its buttons was verified by reading the code.
- Closing a whole window or quitting uses a different path (`closeCoordinator.ts`), which has its own unit tests. They were not run, because no application code changed.
- Windows only.
