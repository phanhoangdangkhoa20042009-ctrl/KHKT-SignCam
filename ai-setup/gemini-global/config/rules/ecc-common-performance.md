# Performance Optimization (Gemini/Antigravity -- PowerShell/Windows)

## Model Selection Strategy

Gemini Flash (fast, cost-effective):
  - Daily coding tasks, quick fixes, Q&A
  - Pair programming, code generation
  - High-frequency calls within a session

Gemini Pro (deeper reasoning):
  - Complex architectural decisions
  - Multi-file refactoring
  - Deep analysis and research tasks

NOTE: Flash handles ~90% of tasks. Escalate to Pro when Flash gives inconsistent
or low-quality output on the same prompt 2+ times.

## Context Window Management

Avoid last 20% of context window for:
  - Large-scale refactoring
  - Feature implementation spanning multiple files
  - Debugging complex interactions

When context is long: start a fresh session and paste only relevant files.

Low context sensitivity (safe at any depth):
  - Single-file edits, small bug fixes, documentation, simple utilities

## Thinking Budget

Control thinking token budget:
  PowerShell: $env:MAX_THINKING_TOKENS = "10000"
  Bash/WSL:   export MAX_THINKING_TOKENS=10000

For complex tasks requiring deep reasoning:
  1. Break into smaller subtasks (do not solve all at once)
  2. Use view_file + grep_search to build context BEFORE writing
  3. Write plan and get approval before touching >2 files
  4. Multiple self-review passes for thorough analysis

## Build Troubleshooting

If build fails:
  1. Read ecc-agent-build-error-resolver SKILL.md
  2. Read full error log before changing anything
  3. Fix incrementally, one error at a time
  4. Run npx vitest run / pytest after each fix
