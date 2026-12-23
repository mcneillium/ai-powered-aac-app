# Voice data contract

Reviewed 23 December 2026 against the local release candidate. Runtime deployment status is unknown. The app firebase.json references database.rules.json and storage.rules. The dashboard firebase.json provides no database rules. Both repos have had a default Functions codebase. Never deploy both wholesale. Inventory the verified project and use separate, explicit function targets after reviewing live ownership.

## DATA CONTRACT CHANGES — REVIEW BEFORE DEPLOY

- Operational events use `userLogs/{uid}/{pushId}`. Read only the authenticated account, ordered by numeric timestamp. PR #20 adds a per-account timestamp index and accepts an optional source string up to 40 characters for dashboard compatibility. Sync and server timestamps must resolve to numbers, including Firebase server timestamps. This closes two arbitrary nested payload fields. Check any older client writing string timestamps before deployment. Retain existing records in place. Legacy flat rows lack a trustworthy owner and remain inaccessible through the UI. Do not assign them from unverified metadata.
- Mobile uploads only the two current login event names, actor ID and timestamp plus sync bookkeeping. The old retry queue must match the current signed-in actor. Unowned, mismatched or undocumented events are discarded at sync. A successful direct upload is no longer queued. Do not use counts as exact analytics. Concurrent queue writes can still lose diagnostic events or duplicate retries after lost acknowledgement. No transcripts belong in events. The server still accepts bounded action/error strings for legacy compatibility. A field whitelist cannot detect arbitrary private text in a string.
- The app Functions package defines daily pruneUserLogs, walking all per-user logs and removing numeric timestamps older than 30 days. This assumes a deployed scheduler, trustworthy client clocks and a bounded tree. Verify scheduling, errors, flat rows and storage size before making a retention claim. Move to paged, server-timestamp-based cleanup before scaling.
- Ship the rules first only after verified backup, dry run and older-build tests. Verify self reads, denied root access and a dashboard event, then preview the dashboard and app. Roll back the front ends independently. Retain the additive index and source allowance until all writing clients are compatible with earlier rules. Keep a versioned copy of previous rules for recovery. Never loosen owner checks.
- Review dashboard Functions separately before any web rollout. A historical Admin SDK password-change endpoint lacked caller checks. Verify the live function inventory and retire or deny the endpoint through the authorised project owner. Check access logs and incident procedures without attempting password changes.

- Automatic vocabulary sync remains suspended. The old snapshot protocol could send guest or previous-account labels to another account and silently replace concurrent edits. Retain old cloud snapshots. Back up boards and photos from the previous installation before switching devices.
- In an account-enabled build, a signed-in, non-anonymous owner can open Recover earlier words in Me or Classic Profile. Preview reads only that user's customVocab snapshot on request. The preview belongs to that signed-in session in memory. Choose individual words, review, then confirm. Confirmation reads the snapshot again and rejects detected changes. The Firebase SDK may return cached data offline. This is a one-way copy of selected labels, categories and stable IDs. It cannot recover photos or guarantee the original board layout. Everyone using the installation can see copied words after sign-out. Neither the local board nor any deletion record is uploaded.
- Recovery accepts earlier item lists and snapshots with a maximum of 250 entries, using the portable vocabulary limit. Unsupported rows fail closed. A local label, ID, photo reservation or tombstone takes precedence. Deleted cloud IDs are skipped. An unreadable local board or conflict at confirmation cancels the append. Approved words are appended in source order in one local vocabulary write. A session change or deletion invalidates the preview. A failed rollback after storage failure requires inspecting local words. Use synthetic fixtures to verify the signed-in upgrade before distribution. The collaboration emulator has no recovery action.

## Production paths

| Path under each UID | Data and authority |
| --- | --- |
| users | Owner profile. Self-selected role and caregiverId are untrusted metadata. No collection access. |
| userSettings | Owner preferences only. No support access. Client consent changes require separate review, as the rules do not filter setting keys. |
| customVocab | Legacy owner snapshots retained for deletion, explicit owner recovery and older clients. Local words stay on the device across logins. Recovery never uploads or replaces the snapshot. |
| vocabRequests and userSync | Legacy term requests are local only in this candidate. Owner activity is separate. No emergency monitoring. |
| feedback | Owner can submit or delete. No client reads. |
| userLogs | Owner operational events only. Per-account queries must be bounded. |
| Storage users/{uid} | Owner access with upload type, size and account checks. No uploader in the tested support flow. Inspect existing objects before promising account-wide erasure. |

Deletion drains tracked writes, removes these database roots, clears local data and attempts Auth deletion last. Partial failures retain the account for retry. Other clients with outstanding offline writes, legacy storage, scheduled jobs, token revocation and cross-account local stores require independent verification before public rollout.

## Emulator-only collaboration experiment

Production rules deny boardSupport entirely. The test-only overlay in firebase-rules-tests/boardSupport.demo.json is composed by demoRules.js for the disposable demo-voice-rules project. Never deploy it or use real identities. The owner adapter reviewDemoBoard is outside navigation. It assumes one disposable installation per owner because the normal custom word store is device-local. The helper sees only an exact pair, with no access to logs, settings, board or original words.

1. Owner creates boardSupport/{owner}/{helper} containing a fresh random inviteId. Send no contact details or message content.
2. Helper reads the exact invitation and writes confirmedId equal to inviteId. Only then may that helper create one immutable proposal containing inviteId and a word of 1–100 characters.
3. Owner reviews the word and explicitly approves or deletes the pair. Approval appends under a stable ID. Existing and tombstoned IDs block conflicting writes. A storage failure leaves the suggestion pending. A transaction avoids clearing a replacement invitation after a delayed local save.
4. Either party may delete the pair. Owner deletion clears the entire owner subtree on the demo project. Already copied data cannot be recalled. Revoke before creating a fresh ID. Do not reuse an invitation ID.

Run npm run test:rules with Java 21 and the locked app dependencies. It starts disposable database and storage emulators, tests production denials, then adds the experiment for the last group. The integration test uses real emulated identities and rules, the actual owner adapter and custom vocabulary store, an in-memory AsyncStorage substitute and a simulated reload. It does not establish native UI usability or device persistence. Before considering launch, require account-scoped local storage, helper deletion cleanup, expiry, cancellation and approval race handling, safe account discovery, durable conflict resolution and real-device testing. Keep this overlay out of the deploy configuration.
