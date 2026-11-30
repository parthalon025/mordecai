# Copilot brief: fix the scenario (x1.0)

<!-- Mordecai fills {{importerrors}} with a mordecai.importerrors/1 object and {{raid}} with the last pasted JSON. Plain wording only. -->

The scenario you wrote did not pass the app's checks. Fix ONLY the fields listed below. Keep every other field exactly as it is.

## Problems found
```json
{{importerrors}}
```

- `severity: "error"` must be fixed.
- `severity: "warning"` should be fixed. If you think a warning is acceptable, keep the field and explain in one sentence after the JSON block.
- `path` shows the exact field, for example `reactions[1].presses`.

## The scenario to fix
```json
{{raid}}
```

## Output
Return ONLY the complete corrected JSON in one code block (plus at most one sentence per kept warning after it). Use "format": "mordecai.raid/1".
