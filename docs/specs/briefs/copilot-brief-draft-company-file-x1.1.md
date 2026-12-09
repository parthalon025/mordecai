# Copilot brief: draft a company file from our leadership documents (x1.1)

<!-- Mordecai fills {{documents}} with the text the Company admin pasted and {{schema:company-1}} with the company file schema. Plain wording only: this text is seen outside the app. -->

You help me set up a leadership app for our managers. The app reads one JSON file, the company file, that holds our company's leadership model: the leadership principles we ask managers to lead by, the practices behind each one, and which CliftonStrengths Themes tend to carry each practice. Turn the documents below into that file.

Use only what the documents say. Do not invent principles, practices, programs or values the documents don't name, and do not borrow another company's model.

## Our leadership documents
{{documents}}

## Before you write
If the documents don't make the principles or their practices clear, ask me up to 3 short questions first. When you have enough, write the file.

## What to write
1. **Principles:** the leadership principles the documents name, in the documents' order and with their names. Any number, at least one. For each, also write:
   - a short weekly self-check question a manager asks themselves,
   - one sentence on how a manager brings it out when the people they lead show it least,
   - one sentence on a stretch for someone who already brings it.
2. **Practices:** when the documents name practices behind a principle, list them under it (`proficiencies`), with what each looks like day to day, a stretch for someone who does it naturally, and a habit for when no one does. Practices have no practices of their own: two levels at most. When the documents name no practices for a principle, leave `proficiencies` out and give the principle its own `themes`.
3. **Themes:** for each practice (or each principle without practices), 2 to 4 CliftonStrengths Themes that tend to carry it, spelled exactly as in the schema's list. Every principle needs at least one Theme, its own or through its practices.
4. **Optional parts:** `managerExpectations` (what managers are expected to do each week), `performanceConversation` (the periodic performance conversation, how many times a year it happens, its prep weeks and how many weeks they last), `circlesOfImpact` (ways of sorting impact), `supportReferral` (the support program to point people to) and `cultureAndValues` (values as questions to ask of a decision). Leave out any optional part the documents don't describe. Leave out `callsOn` and `skins`: I add any looks of our own afterwards.
5. **Ids:** short, lowercase, with hyphens, each unique (like `set-direction`). People never see them.
6. **The rest:** copy these exactly: `"format": "<product>.company/1"`, `"allowedSkins": ["dungeon"]`, `"defaultSkin": "dungeon"`. I choose the look afterwards.

## Wording rules
- Use the documents' own words for names. Keep names to 80 characters and sentences to 300.
- Write for managers, in plain, everyday words. No names of people, no links, no markup.

## Output
Return ONLY the complete JSON in one code block. It must match this schema:

{{schema:company-1}}
