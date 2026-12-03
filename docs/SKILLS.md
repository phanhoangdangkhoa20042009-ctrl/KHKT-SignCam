++ b/docs/SKILLS.md
# Skills Registry — KHKT-SignCam

## Global Core (5 skills — installed globally)
| Skill | Repo | Purpose | Token Savings |
|-------|------|---------|---------------|
| superpowers | obra/superpowers | TDD enforcement, git worktree | — |
| serena | oraios/serena | LSP code reading | -66.1% total tokens |
| context7 | upstash/context7 | Versioned docs via MCP | Eliminates hallucination |
| context-mode | mksglu/context-mode | Sandbox large output | -99.4% response size |
| claude-mem | thedotmack/claude-mem | Cross-session memory | 4000→200 token summary |

## Domain Packs (11 packs — .agents/skills/)
| Domain | Lead Skill | Critique | MCP Server |
|--------|-----------|----------|------------|
| ML/AI | huggingface/skills | Orchestra-Research/AI-Research-SKILLs | — |
| UX/UI | nextlevelbuilder/ui-ux-pro-max-skill | pbakaus/impeccable | — |
| Frontend | vercel-labs/agent-skills | — | — |
| Backend/DB | supabase/agent-skills + neondatabase/agent-skills + prisma/skills | cloudflare/skills, stripe/ai | — |
| 3D Robot Web | cloudai-x/threejs-skills | Impertio-Studio/Three.js-Claude-Skill-Package | playwright-mcp, mcp-for-blender |
| 3D Robot Android | sceneview/sceneview | android/skills | sceneview-mcp |
| Robotics/ROS | arpitg1304/robotics-agent-skills | — | ros-mcp-server |
| Blender/CAD | ahujasid/mcp-for-blender | earthtojake/text-to-cad | mcp-for-blender |
| Testing/Evals | microsoft/playwright-mcp | promptfoo/promptfoo + confident-ai/deepeval | playwright-mcp |
| Security | trailofbits/skills | NVIDIA/SkillSpector | — |
| Documentation | anthropics/skills | squirrelscan/skills | — |

## Cline Project Skills (33 — .cline/skills/)
| Category | Count | Skills |
|----------|-------|--------|
| mp-* (mattpocock) | 22 | to-spec, to-tickets, diagnosing-bugs, tdd, code-review, codebase-design, implement, implement-spec, domain-modeling, research, triage, pr, prototype, wayfinder, grill-with-docs, improve-codebase-architecture, grill-me, grilling, handoff, writing-for-agents, git-guardrails-claude-code, setup-pre-commit |
| anthropics | 9 | skill-creator, docx, pdf, pptx, xlsx, webapp-testing, frontend-design, mcp-builder, doc-coauthoring |
| open-code-review | 2 | open-code-review, open-code-review-delegate |

## Installation
```bash
node scripts/install-skills.mjs
```

## Security Protocol
1. `skillspector scan <repo-url> --no-llm` before installing any skill
2. Manual review of SKILL.md + scripts/
3. Pin version via commit/tag — NO auto-update
4. Supply chain: 26.1% skills have vulns, 5.2% malware (TrojanPony 7-11/2026)