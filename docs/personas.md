# Personas

Six made-up people FairPromo is designed and tested against. Every feature has to help at least one
of them. The benchmark documents in `bench/cases/` are written in their voices, and all companies in
them are invented, with made-up names checked against web searches.

| Persona | Role | Daily bottleneck | Fear | What FairPromo does for them |
| --- | --- | --- | --- | --- |
| Priya | Content marketer at a UK fintech app | Every piece waits days for compliance and comes back with comments she could have fixed herself | Missing a launch date | Flags the common strikes before she sends, with the fix to apply in one click and a readability score |
| Daniel | PR and communications manager at an asset manager | Performance claims and forward-looking statements get bounced late | A release going out with a claim legal never saw | Upload a Word file, see performance and forecast issues with their sources, export tracked changes for legal |
| Lena | Social lead at a crypto exchange | Risk warnings and character limits fight each other, and crypto promotion rules are strict | A post the regulator screenshots | Checks the exact crypto warning wording, where it sits in the post, ad labels for creators and the X length limit |
| Marcus | Campaigns lead at a bank in the UK and US | Two regulators, two rule sets, one campaign | Rewriting a whole campaign after legal review | Pick both countries and get UK, SEC and FINRA checks in one pass |
| Sarah | Compliance officer at a payments firm | Spends her day fixing the same basic issues instead of judging the hard ones | Approving something that later changed | Issues pre-flagged with citations, dismissals with reasons, and a sign-off record that shows any change after approval |
| Olivia | In-house legal counsel at an investment platform | Signs off last, works in Word | Not knowing what changed since she last looked | Tracked changes in Word, the full approval trail, and a plain note when copy changed after approval |

## What the walkthroughs changed

Each persona was played end to end through the demo by AI reviewers before release. These were simulated walkthroughs, not sessions with real users, so they show likely friction rather than proven demand. The validation plan in [next steps](next-steps.md) covers testing with real people. The friction found led to:

- one-click "Add it for me" and "Swap it in for me" fixes, re-checked as you go, with a progress count
- a note when a fix raises a new issue, such as a warning that is now too far down a post
- a guessed content type, remembered settings and drag and drop for files
- "Copy fixed text" and a length note for posts on X
- dismissal reasons that carry into the Word file, the findings data file and the approval record
- a plain explanation in sign-off when a reviewer sends copy back, and a count of open must-fix items
