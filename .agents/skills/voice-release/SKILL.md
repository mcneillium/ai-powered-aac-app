---
name: voice-release
description: Reconcile Voice AAC app and caregiver dashboard candidates, run offline and access checks and verify release evidence before resuming testing or rollout.
---

Read docs/agent-team/STATUS.md and the current private handover. Compare both working trees, branches and CI runs with the recorded SHAs. Preserve uncommitted work and reuse valid artifacts. Read the appropriate .claude/agents/voice-* role definitions for app engineering, AAC design, prediction, native QA, privacy and independent review. Run specialists only when delegated. Reserve release and credential operations for the coordinator.

Run npm ci --legacy-peer-deps in a clean app worktree, npm run lint, npm test -- --runInBand, npx tsc --noEmit, npx expo config --type public, npx expo export --platform android and npm run export:web. Use Java 21 for npm run test:rules with the demo project. From the dashboard run npm ci, CI=true npm test -- --watchAll=false --runInBand, node --test scripts/retirement.test.cjs and a synthetic production build. Check word placement, private drafts, Stop, Show, repair, account isolation, backup failures, keyboard navigation and offline reload separately.

Check the actual CI trigger before pushing. Compare APK certificate, digest, package and embedded assets with build evidence. Use disposable emulator identities for destructive QA. Never pass off an isolated APK as a Play bundle. Inspect remote EAS version and Play upload certificate first. Verify the track in eas.json and Play Console independently. Keep the same approved artifact across tracks. Record results, remaining owner decisions and next action without including credentials or utterances.
