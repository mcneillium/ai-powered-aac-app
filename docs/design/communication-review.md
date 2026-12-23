# Communicating and repairing a misunderstanding

Evidence reviewed 23 December 2026. Product comparisons use published materials.
No user interviews or clinical evaluation took place in this review.

## What we changed and why

1. **Preserve meaning first.** High impact, frequent opportunity, low effort and
   direct test evidence. Previously the local shortening rule removed words such
   as “very”, a request to leave could become a question about having to leave,
   and a question could become a statement. Removed that shortening rule,
   guarded question conversion and kept refusal wording intact. Twelve new
   cases failed before the patch. The preview is still a simple English rule
   set. Check each proposal. The communicator decides whether to use it.
2. **Make disagreement and changed choices explicit.** High exclusion risk,
   low effort, frequency unknown. Appended “I disagree” and “I changed my mind”
   to Help me explain after the original eight phrases. Existing phrases keep
   their order. The separate always-available quick overlay is unchanged.
   Selecting a repair speaks the chosen phrase without replacing the draft.
   This costs two additional stops before the alternatives and Close for
   linear switch scanning. Check visibility at large text and small widths.
3. **Keep a fallback available.** High impact when speech fails. The archived
   [explanation sheet](screens/after-07-explain.png) already extends beyond the
   phone viewport. This historical image cannot verify current native layout.
   Check scroll-to-focus, access to Stop, and a route back after preview on
   actual devices. Do not infer TalkBack or switch usability from Jest.

## Reported experiences

- [Eight children using Talking Mats](https://pubmed.ncbi.nlm.nih.gov/25243768/)
  wanted partner help during breakdowns. A direct request to wait, ask yes/no
  questions or read the screen lets the communicator choose how to get help.
- [Interviews with 15 adults and 12 supporters](https://pubmed.ncbi.nlm.nih.gov/23992458/)
  found that settings and timing influenced the methods people used. The
  study concerned low-tech aids. A text display alongside speech is a design
  hypothesis for Voice.
- [AAC community survey](https://www.assistiveware.com/blog/aac-terminology-survey)
  respondents described fluctuating access needs. Keep all vocabulary available
  across presentation modes. [Partner guidance](https://www.assistiveware.com/learn-aac/follow-their-lead-how-to-be-a-respectful-communication-partner)
  recommends giving people time to answer.
- [Family and speech therapist partnerships](https://pubmed.ncbi.nlm.nih.gov/37801696/)
  differed across settings. [School staff focus groups](https://pubmed.ncbi.nlm.nih.gov/41854372/)
  included teachers and therapists discussing writing instruction. Offer a
  shared way to prepare vocabulary while keeping private drafts off dashboards.
- One [22 May 2025 Weave Chat review](https://apps.apple.com/us/app/weave-chat-aac/id1579129212)
  describes a supporter initially hiding many words. This anecdote suggests
  testing optional visibility settings that preserve locations. It gives no
  estimate of demand or measured benefit.

## Product decisions

| Published reference | Feature to consider | Voice decision |
|---|---|---|
| [Proloquo2Go](https://www.assistiveware.com/support/proloquo2go/vocabulary-grammar/edit-template) and [LAMP Words for Life](https://lampwflapp.com/features/vocab-levels) | Consistency across templates and vocabulary levels | Append repairs, keep learned locations |
| [TD Snap](https://downloads.tobiidynavox.com/Software/TD_Snap/TobiiDynavox_Snap_Scanning_ImplementationGuide_en-US.pdf) | Dedicated scanning page set | Count visits to correction and exit, including nested previews |
| [TouchChat WordPower](https://touchchatapp.com/assets/uploads/WordPower_Manual_for_TC-NC-CF_5-23-2023.pdf) | Personal names and completion | Keep personalised predictions separate from fixed vocabulary |
| [CoughDrop](https://coughdrop.zendesk.com/hc/en-us/articles/201366719-How-do-I-sync-save-my-CoughDrop-boards-for-offline-use) | Offline board copies and manual sync | Require offline restart and conflict tests before offering remote edits |
| [Weave Chat](https://www.weavechat.com/free-aac-app) | Free adjustable symbol and text boards | Keep core use free and custom pictures optional |
| [Speech Assistant AAC](https://asoft.nl/SpeechAssistantAAC-iOS-UserManual.pdf) | Recover cleared phrases | Keep Undo easy to discover and retention under user control |
| [LetMeTalk](https://apps.apple.com/us/app/letmetalk/id919990138) | Image categories and picture sentences | Prefer own pictures and original symbols. [ARASAAC](https://arasaac.org/terms-of-use) excludes commercial use without permission and requires credit and share-alike terms |
| [Cboard](https://github.com/cboard-org/cboard/wiki/User-Help) | Web boards and export | Test portability separately from signed-in backup |

### Affordability

Keep communication, editing, access controls and local export free. The
[historical NHS England commissioning guide](https://www.england.nhs.uk/commissioning/wp-content/uploads/sites/12/2016/03/guid-comms-aac.pdf)
describes local and specialist services. It does not establish eligibility for
Voice funding. A [Communication Matters research grant](https://www.communicationmatters.org.uk/research-matters/research-grant-for-aac-sensory-loss/)
has a specific research remit. No award or application is assumed. Evaluate
optional paid school administration separately from pupil access. No new
licensing terms or third-party symbol rights were assumed.

## Short accessible testing script

Ask first. Use the person's preferred communication method. Offer a break or
a way to stop at every step. Wait for an answer. Skip any task they decline.

1. “Choose something you want to tell me. You can use pretend words.”
2. “May I pretend I misunderstood? Show me how you would correct me.”
3. “What if you change your mind? How would you tell me?”
4. “Can you show me your message without sound? Can you get back to your board?”
5. “What would you keep? What was difficult? What would you change?”

Offer a second pass using the person's chosen access method. Record completion,
missed targets, unwanted speech and need for assistance only with permission.
Do not record utterances, identities or photos. Findings remain open pending
real feedback.
