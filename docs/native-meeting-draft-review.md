# Native meeting draft review

This candidate adds an optional draft inside **Revise original PowerPoint → Values → Draft value changes from notes with AI**. It requires one visible ordinary chart, a selected series, and up to 20 explicitly checked categories. The optional panel appears only if the authenticated Worker readiness response advertises support. The static site does not offer it.

## What leaves the browser

A readiness check sends no project data. **Review what to send** opens a local preview. **Send this excerpt to OpenAI** authorizes one request containing the selected series label, checked category labels with temporary IDs, and nonblank typed lines with their line indices. Numbers and private details inside those labels or notes are included. The original PowerPoint, embedded workbook, slide number, file hash, source values, other charts and chat history remain local. Standard platform authentication still applies.

The Worker shares the chart endpoint's per-user, per-instance request allowance. The native endpoint also requires an exact same-origin JSON POST, limits input to 32 KiB, and uses a single structured provider request with storage disabled and no tools. The provider response is capped at 64 KiB. Cancellation prevents staging, but a request already sent cannot be recalled and may incur usage.

## What can stage

The browser extracts literal values independently from the typed line. Examples include “Set February to 21”, “Change February from 8 to 21”, “Let's use 21 for February” and “For February, let's settle on 21.” Use exact category spelling. Each line needs one affirmative absolute replacement. A held line blocks the whole draft. Unexpected output, unsupported prose, stale evidence, previous-value mismatches and unverified numeric cells cannot authorize changes.

The browser checks the mounted File and re-reads the selected native plan before consent, before sending, after receiving and before staging. Each edit starts unchecked. Whole-draft approval must follow individual checks. The displayed draft is temporary and isolated from manual editing, project history, download and collaboration. No export path consumes it.

## Reproduce offline

From the isolated checkout, run these commands with Node 24 and Python 3.

```sh
node tests/pptx-native-ai-evidence.cjs
node tests/native-meeting-host.mjs
node tests/native-meeting-host.mjs --loopback
```

The last command starts the synthetic Worker at http://127.0.0.1:19684. Use a fresh, nonpersistent browser test session with external network blocked. Load `/?revise=pptx#studio`, inject the local test script `tests/native-meeting-browser.js` after page load, and await `nativeMeetingTest()`. A Playwright WebKit runner can use the following after navigating its fresh page.

```js
await page.addScriptTag({path:'tests/native-meeting-browser.js'})
await page.evaluate(() => nativeMeetingTest())
```

Stop the loopback server after the test. The fixture binds only to loopback, supplies a synthetic identity, substitutes the provider inside the Node process and creates the entire presentation in memory. Production never imports a test adapter.

## Before release

Independently check the exact candidate against the intended production base. Confirm that the deployment preserves the platform identity header, browser Origin, readiness response header and invitation-only audience. Verify the configured model's structured-output compatibility and literal span accuracy in a separately authorized small trial. The tests establish behavior with synthetic provider responses only. Review rate limits across Worker instances before expanding access.
