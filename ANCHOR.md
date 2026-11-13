=== [CONTEXT ANCHOR] Paste this every 5-8 turns in a long session ===

Project: KHKT SignCam (Sign Language + Accessibility)
Stack: Vite+JS frontend / Python src/khkt_signcam/ / Vitest tests/
Tests: npx vitest run  |  Python: pytest src/khkt_signcam/
Status: Vitest 527/527 PASS (73 files, khong co fail) + pytest 45/45 passing — Baseline 2026-11-12; Phase 3 robot DONE (tam den that PASS, FPS 31, hand guide 4/4). Xem reports/phase3-robot.md

RULES STILL ACTIVE:
- view_file() before editing ANY file (show output)
- Run npx vitest run after code changes, paste actual output
- No TODO/stubs/empty functions in delivered code
- Small diffs only — never rewrite entire files
- Test fail = read log, fix root cause, never skip
- Report = file links + test output + what remains

GATES:
  A: view_file + grep_search before any edit (REQUIRED)
  B: test plan stated before code; plan + approval if >2 files
  C: paste test output after code
  D: all YES before reporting done

AUTO-ACTIVATE:
  them tinh nang/build  -> plan + TDD
  sua loi/bug/error     -> read error log first
  review/check          -> read all related files
  cham/lag/memory       -> measure first
  bao mat/security      -> security checklist

=== [END ANCHOR] ===