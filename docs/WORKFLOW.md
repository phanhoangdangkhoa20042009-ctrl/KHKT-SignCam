++ b/docs/WORKFLOW.md
# Workflow Guide — KHKT-SignCam AI Development

## Standard Loop (8 Phases)
```
1. DISCUSS   — Human describes requirement
2. PLAN      — AI writes plan, human approves via ecc-plan-canvas
3. SPEC      — mp-to-spec → detailed spec.md
4. TICKETS   — mp-to-tickets → GitHub Issues
5. TDD       — mp-tdd → failing test first → min code → refactor
6. EXECUTE   — mp-implement → subagent per wave (clean 200k ctx)
7. REVIEW    — mp-code-review + open-code-review-delegate
8. VERIFY    — typecheck + vitest + playwright + security scan
9. SHIP      → deploy + prod verify → snapshot memory
```

## Mandatory Gates (AGENTS.md)
| Gate | When | Action |
|------|------|--------|
| A | Before editing ANY file | view_file() + grep_search() |
| B | Before code (>2 files) | Write plan, wait human approval |
| C | After code changes | Run tests, paste ACTUAL output |
| D | Before done | Confirm: tests pass, no stubs, scope correct |

## Hooks (auto-enforced)
- `pre_tool_use.sh` — Typecheck + security scan on file changes
- `post_tool_use.sh` — Run related tests + update memory
- `stop.sh` — Verify all gates pass before task ends

## MCP Servers
| Server | Use Case |
|--------|----------|
| playwright | Browser automation, DOM, screenshot |
| context7 | Versioned library docs |
| serena | LSP code navigation |
| blender | Live Blender control, render |
| sceneview | Android Filament inspection |
| ros | ROS topic/service/action access |