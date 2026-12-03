++ b/.agents/workflows/signcam-development.md
# Workflow: SignCam Development (SDD + Harness)
# Main loop: DISCUSS → PLAN → SPEC → TICKETS → TDD → EXECUTE → REVIEW → VERIFY → SHIP

## Principles
- Spec-Driven Development: Spec la nguon chan ly duy nhat, code tuan theo spec
- Harness Engineering: Subagent clean 200k context per wave (GSD Core pattern)
- TDD Enforced: Red-Green-Refactor — khong viet code truoc test (Superpowers)
- Evidence-Based: Moi claim phai co output test/build that thuc

## Phase 1: DISCUSS & PLAN
```bash
# 1. Human describes requirement
# 2. AI writes plan artifact (.claude/plans/feature.plan.md)
ecc-plan-canvas open .claude/plans/feature.plan.md
# 3. Human reviews in browser, annotates, gives verdict
ecc-plan-canvas await .claude/plans/feature.plan.md
# 4. If "approve" -> proceed. If "request-changes" -> revise plan, repeat.
ecc-plan-canvas end .claude/plans/feature.plan.md
```

## Phase 2: SPEC (mp-to-spec)
- Convert approved plan -> detailed spec.md (API contracts, data models, UI flows)
- Spec luu tai docs/specs/feature-spec.md
- Spec review: mp-code-review on spec file

## Phase 3: TICKETS (mp-to-tickets)
- Break spec -> GitHub Issues (atomic, testable, ordered)
- Labels: phase:1, type:feat/fix/refactor, skill:xxx
- Milestone: sprint target

## Phase 4: TDD (mp-tdd)
- Red: Write failing test first (Vitest unit + Playwright E2E)
- Green: Minimal code to pass test
- Refactor: Clean up, maintain patterns
- Test file naming: *.test.js (unit), *.spec.ts (e2e)

## Phase 5: EXECUTE (mp-implement)
- Implement per ticket order (dependencies first)
- Subagent per wave: clean 200k context, parallel when independent
- Git worktree per task (Superpowers): git worktree add ../wt-feature feature-branch
- Commit message convention: type(scope): description (feat/fix/refactor/docs/test/chore)

## Phase 6: REVIEW
- mp-code-review — static analysis (types, errors, security, perf, coverage)
- open-code-review-delegate — multi-agent parallel review (logic, exceptions, types, simplification)
- Address CRITICAL/HIGH before merge

## Phase 7: VERIFY (ecc-verification-loop)
```bash
npm run typecheck      # 0 errors
npm run test           # 618/618 PASS
npx playwright test    # 100% pass (headed)
npx playwright test --config=playwright.prod.config.ts  # Production verify
npx trailofbits/slither src/  # Security scan
```
- All gates must PASS before SHIP

## Phase 8: SHIP
- Deploy Firebase: firebase deploy
- Post-deploy verification: Playwright prod config on live URL
- Snapshot PROJECT_MEMORY.md + ANCHOR.md (baseline "last known good")

## Anti-Patterns (FORBIDDEN)
- Code before failing test
- Skip plan approval
- Merge without all gates passing
- Rewrite full files (small diffs only)
- TODO/stubs in delivered code