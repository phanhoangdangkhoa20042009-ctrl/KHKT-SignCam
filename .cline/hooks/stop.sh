++ b/.cline/hooks/stop.sh
#!/bin/bash
# Stop hook - verify all gates before task ends
echo "=== VERIFICATION GATES ==="

# Typecheck
echo "Gate: Typecheck"
npm run typecheck 2>&1 | tail -5

# Unit tests
echo "Gate: Unit tests"
npm run test 2>&1 | tail -5

# E2E tests (quick smoke)
echo "Gate: E2E smoke"
npx playwright test --grep "smoke" 2>&1 | tail -5

# Security scan
echo "Gate: Security"
npx trailofbits/slither src/ 2>&1 | head -10

# Snapshot memory
echo "Snapshotting PROJECT_MEMORY.md + ANCHOR.md"
# claude-mem handles this via hook

echo "All gates checked. Task can end if all PASS."