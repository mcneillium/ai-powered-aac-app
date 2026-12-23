# Voice AAC Android release pack

23 December 2026 · Candidate copy and review checklist · Hold public release

## Proposed Play listing

**Title** Voice AAC

**Short description** Build a message with words or pictures. Speak it or show it on screen.

**Full description**

Use Voice to start a conversation, say no, ask for help or tell someone what
you want. You can use the communication board without creating an account.

Choose words and pictures or type your own message. Tap Speak to read it
aloud, or Show to let someone read your screen. If someone misunderstands,
open Help me explain. Ask for time, change your choice or try another way to
say it. You can preview alternative wording and keep your original message.

Add familiar words and pictures. Choose a comfortable text size and contrast.
Try switch scanning or touch. Optional personal learning uses messages you
choose to speak to suggest words on this device. You decide which suggestions
to use.

The board works offline. Speaking offline requires a compatible voice
installed on your device. Online features need a connection and may send
information to service providers. Review your choices before sharing words,
pictures or board files.

**Release notes**

Use personal scenes and portable boards. Keep your draft when dismissing the
keyboard. Try “I disagree” or “I changed my mind” in Help me explain.
Review and remove learned words. Switch controls have more room at larger
text sizes. Sign in to review earlier words and choose which to add. Photos stay on the original device. Feedback requires an online account and a tap on Submit. Earlier unsent feedback stays on the device.

## Reviewer instructions

1. Start with a clean installation. Decline optional permissions, leave
   personal learning off and use the guest board. Add a word, type another,
   use Show and return. With local speech installed, Speak, Stop and Repeat.
2. Open Help me explain. Speak a short repair and check the original draft.
   Preview alternative wording, choose Keep mine, then try Replace and Undo.
   Change the display mode and verify familiar positions.
3. Use synthetic, non-identifying images for personalisation. Cancel a photo
   request and confirm the board is usable. Check the export preview before
   sharing to a private test location.
4. For a build with account features, supply a working synthetic review
   account and instructions **privately in Play Console → App content → App
   access**. Test sign-in, logout and deletion with a separate disposable
   account. Disable incomplete online features before claiming guest access
   covers the whole app. The demo caregiver environment is excluded.

## Evidence required before submission

- **Identity.** Verify the existing listing by Android package
  `com.elpabloawakens.aipoweredaacapp`, Expo owner/project, Play App integrity
  certificates and prior codes on all tracks. Compare the AAB signer with the
  upload certificate and the installed Play APK with the app signing
  certificate. A separate test identity cannot prove upgrade compatibility.
  [Expo versioning](https://docs.expo.dev/tutorial/eas/manage-app-versions/)
  applies here. Production increments the remote code. Local code 2 is not
  evidence of the next available version.
- **Native compatibility.** Verify [target API 36 or higher](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en)
  for ordinary phone apps and updates. Inspect actual min SDK, permissions,
  backup and extraction rules, packaged assets, endpoints, native notices
  and [16 KB native library support](https://developer.android.com/guide/practices/page-sizes).
  Confirm no test backends, unnecessary media access or legacy TF weights.
- **Test coverage.** Exercise delivered APKs from the production bundle on
  the oldest supported API, a small low-memory phone, tablet, current Android
  and 16 KB configuration. Check first offline launch and installed versus
  missing voice, overlapping speech, background interruption, system Back,
  camera denial, lost storage, damaged imports, local learning and drafts.
  Upgrade an earlier matching signed installation with synthetic pictures,
  learned words, familiar positions and consent. Compare before and after.
  Check automatic and step scanning, keyboard, font scaling, high contrast,
  TalkBack and Switch Access separately. Record manual listening and user
  feedback separately from screenshots and automation.
- **Track.** `submit.production.android.track` selects **internal**.
  [Manual submission](https://docs.expo.dev/submit/android-manual/) is an
  option when the managed submission route is unavailable. Never create a
  second listing. Confirm artifact SHA, version code, release status and
  testers in Console. Check the account's [production access](https://support.google.com/googleplay/android-developer/answer/14151465)
  screen for any required closed test and eligibility date. No participation
  or production approval is assumed. Promote the verified artifact only.
- **Rollout.** Stage when Console offers it. Monitor Android vitals for
  crashes and ANRs by version. Halt expansion on unintended speech, loss of
  access, private data exposure or data loss. Preserve local data and the
  previous web build. Reproduce with artificial records, then test a forward
  fix with a higher code and a real upgrade. Never ask users to uninstall.

## Privacy and publisher decisions

The former policy URL returned HTTP 404 on 23 December. The candidate uses an in-app notice. The
dashboard contains draft static pages at `/privacy.html` and
`/delete-account.html`. A local production build served both with no
horizontal overflow at 320, 768 and 1280 pixels. Tab and Enter reached the
other page in both directions. These checks do not verify public hosting or
email delivery.

1. **Privacy policy and account deletion.** Verify the support mailbox in
   `src/theme.js`, administrator ownership checks, a handling deadline,
   processor deletion workflow, retained categories and periods. Test a
   synthetic request outside the app and Me → Delete account in the app.
   Publish on verified HTTPS hosting and check both links signed out. Update
   the in-app URL and Play Console. [Play requires an external route](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en).
   Do not deploy drafts as final policies before these checks.
2. **UK privacy review.** Confirm controller identity, legal grounds by
   purpose, sensitive-data conditions where applicable, providers and
   international transfer safeguards, retention, complaint routes and rights.
   Review [ICO transparency guidance](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/the-right-to-be-informed/what-privacy-information-should-we-provide/)
   and [children's privacy defaults](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/designing-products-that-protect-privacy/childrens-code-design-guidance/protect-children-s-privacy-by-default/).
   Complete the children's risk assessment before enabling data sharing.
3. **App content.** Answer actual target ages, ads, content rating, app
   access, [Families](https://support.google.com/googleplay/android-developer/answer/9893335?hl=en)
   and [Health apps declaration](https://support.google.com/googleplay/android-developer/answer/14738291)
   questions. Child mode does not establish age or parental consent.
   Google's Physical Therapy and Rehabilitation category explicitly mentions
   accessibility tools for disabilities. Have the publisher assess that
   category against Voice's actual purpose. Avoid unsupported medical claims.
4. **Data safety.** Reconcile [the source inventory](data-safety-draft.md)
   with fresh network captures and [Play definitions](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en).
   Check Firebase sign-in, IDs, custom vocabulary, diagnostics, optional
   request content, photo processing, feedback, TTS provider behaviour and
   external file sharing. Verify [Firebase processing and retention](https://firebase.google.com/support/privacy)
   and production cleanup jobs. Do not promise universal offline speech,
   anonymous online requests, zero retention or a transcript dashboard.
   [Emulator tests](https://firebase.google.com/docs/rules/unit-tests)
   cannot verify deployed rules or live deletion.

## Artwork and capture

The [Play artwork specification](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en)
requires an icon with an alpha channel. The new
`assets/branding/logo/icon-512.png` is 512 × 512 RGBA, 42,874 bytes.
Decoded pixels and both licence/description metadata blocks match the
previous RGB original. The feature graphic under
`assets/branding/google-play/feature-graphic/` is 1024 × 500 RGB.
Retain [Lucide and Nunito credits](../../assets/branding/BRAND-GUIDE.md).
[ARASAAC terms](https://arasaac.org/terms-of-use) restrict commercial use.
Resolve intended distribution and attribution before enabling dependent
features or using their images in store materials.

Capture the verified release on phone and tablet with synthetic data. Show
the board, Show view, repair choices, accessible controls and a personal
scene. Use the screen as delivered. Exclude debug badges, real photographs,
account details and historical templates. Check every caption against the
actual build before publishing.
