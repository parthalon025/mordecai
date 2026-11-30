# Boss Rooms v1.6.0 examples

Owner files, saved verbatim (2026-10-28). Test fixtures copy them in ticket 01.

| File | Notes |
| --- | --- |
| `example-raid-escalation-x1.0.json` | Passes `mordecai-raid-1.x1.0`, every tree rule and the wording lint. Its category "Critical escalation" is not a repo ID: the importer maps it to `customer-escalation` (Customer escalation). Against `x1.1` before mapping, only `room.category` fails. |
| `example-partyread-x1.0.json` | The paste was missing its final closing brace; it was added. No other change. Passes `mordecai-partyread-1.x1.0`; same category note for `x1.1`. **With-C5 example:** it sets `questionsAsked.prediction: true` and fills `predictedMostPicked`. C5 is off in v1.6.0, so real packets have `prediction: false` and `predictedMostPicked: []`. |
