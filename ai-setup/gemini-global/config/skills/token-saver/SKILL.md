---
name: token-saver
description: Practical workflow for minimizing LLM token burn across long coding sessions using targeted search, line-range reads, parallel tool batching, and compact reporting.
---

# Token-Saver Workflow

Use this workflow whenever working on medium/large repos or multi-step tasks:

1. **Search First, Slice Second**
   - Find exact symbol/line with `rg -n "<symbol>"` or `Select-String` before calling `read_file`.
   - Pass `StartLine` and `EndLine` covering only the target function/block (~50–120 lines).

2. **Parallelize Independent Calls**
   - Issue independent `read_file` / `run_command` / `edit_file` calls in the same turn to avoid extra agentic round-trips (each extra turn re-sends the full conversation prefix).

3. **Keep Tool Outputs Small**
   - Pipe noisy command output through `Select-Object -First 30` or targeted test filters (`npx vitest run path/to/file.test.ts` instead of the entire suite while iterating).

4. **Compact Early**
   - When switching from exploration to a new unrelated task, or once context exceeds ~60k tokens, recommend `/compact` or a fresh session.
