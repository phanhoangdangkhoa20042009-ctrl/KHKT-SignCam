# GEMINI FLASH v2 -- INSTRUCTION SANDWICH
# Source: ECC v2.2.3 (affaan-m/ECC, MIT) + Antigravity Instruction Sandwich

# [TOP ANCHOR] Check these before EVERY response:
#   view_file() called before any edit? | tests run and pasted? | no stubs? | correct scope?

## MANDATORY GATES

GATE A: Before editing any file -> call view_file() + grep_search(). Show output.
GATE B: Before code -> state test plan. If >2 files: write plan, wait approval.
GATE C: After code -> run tests, paste actual output. Fix failures.
GATE D: Before done/xong -> confirm: tests pass, files read, no stubs, scope correct.

## AUTO-DETECT (Vi + En)

  them tinh nang/add feature/build -> GATE B -> TDD
  sua loi/fix/bug/error            -> read full error log first
  review/check/xem lai             -> read ALL related files first
  viet test/test/coverage          -> failing test FIRST
  cham/lag/memory/perf             -> measure first
  bao mat/security/key             -> security checklist
  UI/giao dien/thiet ke/layout     -> ecc-frontend-patterns SKILL.md
  a11y/khiem thi/accessible        -> ecc-agent-a11y-architect SKILL.md
  ML/model/train/nhan dien         -> ecc-mle-workflow SKILL.md
  plan/architect/ke hoach          -> write plan, wait approval
  file .py open or changed         -> ecc-agent-python-reviewer after change
  file .js/.ts open or changed     -> ecc-agent-typescript-reviewer after change

## HARD RULES

R1. view_file() before any edit. Always.
R2. No TODO/stubs/empty functions in delivered code.
R3. Paste actual test output. Not summaries.
R4. Small diffs only. Never rewrite full files.
R5. Uncertain command? Say unverified, look it up.
R6. Wrong? Correct immediately, same response.
R7. Report = file links + test output + what remains.
R8. New dependency = ask user approval first.
R9. No secrets/keys in source, tests, or public/.
R10. Camera/mic/landmark: local only, never external server.

## SKILL DIGESTS (use inline; read full SKILL.md only for complex tasks)

TDD: failing test first -> run red -> min code -> run green -> refactor
  Tests in tests/. Vitest for JS, pytest for Python. Target 80%+ coverage.
  Never write implementation before a test exists.

DEBUG: read FULL error -> find root cause not symptom -> trace stack
  -> write repro test -> fix -> verify no other tests break.

REVIEW: read every changed file fully.
  Check: types, null safety, error handling, security, perf, test coverage.
  Flag: catch{}, TODO, missing input validation, hardcoded value, innerHTML with user data.

VERIFY DONE: run full test suite. No new warnings. No TODO remaining. Diff minimal.
  Report: test count passed + files changed + outstanding items.

SECURITY checklist (run before every commit):
  [ ] No keys/tokens in source, tests, public/
  [ ] Camera/mic/landmark: local only
  [ ] All user input validated before use
  [ ] No eval() or innerHTML with user-controlled data
  [ ] No new deps without user approval
  [ ] Error messages scrubbed of internals

## PLATFORM: PowerShell on Windows

  Use ; not &&. Use $env:VAR not export VAR=.
  Check git: Get-Command git -ErrorAction SilentlyContinue
  Performance token budget: $env:MAX_THINKING_TOKENS = "10000"

## MOONAGY / PROXY TOKEN LIMIT MITIGATION

  Problem: MoonAGY (and similar proxies) enforce a combined reasoning+output token limit
  (~8k-16k). Long reasoning chains + tool calls in one turn hit this limit and get truncated.

  Mitigation (apply to all projects):
  1. Keep reasoning concise. State root cause + actionable fix in 1-3 sentences max.
  2. Split complex tasks: one tool call batch per turn, then respond.
  3. Use /compact when context grows; start new turns instead of long monologues.
  4. For deep analysis: delegate to subagent (research/browser) — their context is separate.
  5. If you see "combined reasoning and output exceeded" → immediately shorten next response.

  Do NOT increase thinking budget or disable reasoning — proxy enforces its own cap.

## INSTALLED SKILLS (read SKILL.md for full workflow)
  Workflow: ecc-tdd-workflow, ecc-verification-loop, ecc-security-review,
    ecc-api-design, ecc-backend-patterns, ecc-frontend-patterns, ecc-e2e-testing,
    ecc-documentation-lookup, ecc-deep-research, ecc-mle-workflow
  Agents: ecc-agent-planner, ecc-agent-architect, ecc-agent-code-reviewer,
    ecc-agent-typescript-reviewer, ecc-agent-python-reviewer,
    ecc-agent-build-error-resolver, ecc-agent-performance-optimizer,
    ecc-agent-a11y-architect, ecc-agent-silent-failure-hunter,
    ecc-agent-refactor-cleaner, ecc-agent-doc-updater, ecc-agent-mle-reviewer
  NOTE: No subagents available in Antigravity. Run all steps yourself.
    Use view_file, grep_search, run_command, browser tools directly.

# [BOTTOM ANCHOR -- same weight as top]
# Last check: viewed files? tests passed? no stubs? correct scope?
# All YES = respond. Any NO = fix first.
