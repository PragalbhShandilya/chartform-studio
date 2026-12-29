# Native meeting draft review

This candidate adds an optional draft inside **Revise original PowerPoint → Values → Draft value changes from notes with AI**. It requires one visible ordinary chart, a selected series, and up to 20 explicitly checked categories. The optional panel appears only if the authenticated Worker readiness response advertises support. The static site does not offer it.

The capability is **off by default**, including direct requests to the Worker. With the existing Site access policy and provider configuration preserved, the operator can explicitly set server-side `NATIVE_MEETING_DRAFT_MODE` to `owner-test` for a bounded compatibility trial or `enabled` for the existing authenticated audience. `owner-test` requires `NATIVE_MEETING_DRAFT_TEST_USER_ID` to match the exact opaque Site-scoped ID supplied by the trusted Sites authentication gateway. Never infer that ID from an account ID, email address or request body; if the actual Site ID cannot be independently verified, leave the mode off. Missing, unknown, malformed and nonmatching configurations fail closed. Neither gate value is surfaced to the browser or sent to the provider. Ordinary Chartform AI readiness and allowance are unchanged; denied native requests consume no request allowance. An authorized owner-only trial must still explicitly review the outgoing synthetic excerpt and approve its send. The gate does not provide global single-request enforcement; the existing request allowance is per Worker instance.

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

Stop the loopback server after the test. Restart with `node tests/native-meeting-host.mjs --loopback-off` and call `nativeMeetingTest(console.log,{capabilityExpected:false})` from a fresh browser context to verify the default-off panel stays hidden while ordinary readiness and original values editing work. The fixture binds only to loopback, supplies a synthetic identity, substitutes the provider inside the Node process and creates the entire presentation in memory. Production never imports a test adapter.

## Before release

Independently check the exact candidate against the intended production base. Confirm that the deployment preserves the platform identity header, browser Origin, readiness response header and invitation-only audience. Leave the native capability off until separately authorized; verify the actual trusted owner Site identity and configured model's structured-output compatibility/literal span accuracy in a small owner-only synthetic trial before broader enablement. The tests establish behavior with synthetic provider responses only. Review rate limits across Worker instances before expanding access.
