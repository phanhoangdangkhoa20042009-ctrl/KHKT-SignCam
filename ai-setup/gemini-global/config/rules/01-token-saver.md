# Token-Saver Discipline

Keep every turn lean to minimize input/output token burn:

1. **Locate before reading:** Run `rg -n` or `Select-String` first; read only the target slice with `StartLine`/`EndLine` (<=120 lines). Never read entire large files.
2. **Batch parallel calls:** Group independent reads/searches in a single turn instead of sequential round-trips.
3. **Minimal diffs & prose:** Edit only changed lines (`edit_file`). Never paste full files or raw multi-hundred-line logs; report only pass/fail, key counts, and changed file links.
4. **No redundant re-reads:** Do not re-read files already in context unless modified.
5. **Short reasoning, early stop:** Keep reasoning effort at `medium` (or `low` for trivial edits). Suggest `/compact` when a session grows long or switches tasks.
