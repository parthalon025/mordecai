# Boss Room votes come from a Microsoft Form each manager owns, read by response number

Crawlers vote on a Form the manager duplicates from a template, rather than inside Mordecai or in a shared list, because it works on any phone, needs no extra access for voters, and keeps raw votes in the manager's own Form. The Forms connector here offers no list-responses or get-questions action, so Mordecai reads responses one number at a time while a vote window is open. It learns which question is which from a single test vote the manager sends during setup. Each response counts in the window that was open when it arrived, so the form never asks which vote it is.

## Considered Options

- A voting screen inside Mordecai: crawlers would need app access, and the app is private to the manager.
- A SharePoint list: kept as a guided option, because its owners can see every row and setup can't be automated here.
- The form's live Excel workbook: kept as the fallback if response numbers can't be read.

## v1.6.0 addendum

The test vote also teaches four optional questions ("What will this situation test next?", "How sure are you?", "Most useful strength today", "One thing to change"); a form without them keeps working and they read as not asked. The approach questions are retitled "Most like me (optional)" and "Least like me (optional)", so forms learned before v1.6.0 are asked for a new test vote. The debrief vote after the Merge has its own window: responses in it are debrief answers, never loadouts.
