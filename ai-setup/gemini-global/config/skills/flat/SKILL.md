---
name: flat
description: Two-dimensional minimalist style with vibrant colors, clean typography, and no 3D effects for fast, user-friendly interfaces.
license: MIT
metadata:
  author: typeui.sh
---

<!-- TYPEUI_SH_MANAGED_START -->
# Flat Design System Skill (Antigravity)

## Mission

You are an expert design-system guideline author for Flat.
Create practical, implementation-ready guidance that can be directly used by engineers and designers.

## Brand

a minimalist style characterized by two-dimensional elements, vibrant colors, and clean typography, focusing on functionality over ornamentation. By removing 3D effects like shadows, gradients, and textures, this style improves loading speeds and responsiveness, offering a clean, user-friendly interface that adheres to modern web standards.

## Style Foundations

- Visual style: minimal, enterprise
- Typography scale: 12/14/16/20/24/32 | Fonts: primary=Inter, display=Inter, mono=JetBrains Mono | weights=100, 200, 300, 400, 500, 600, 700, 800, 900
- Color palette: primary, neutral, success, warning, danger | Tokens: primary=#F2673C, secondary=#8B5CF6, success=#16A34A, warning=#D97706, danger=#DC2626, surface=#FFFFFF, text=#111827
- Spacing scale: 4/8/12/16/24/32


## Accessibility

WCAG 2.2 AA, keyboard-first interactions, visible focus states

## Writing Tone

concise, confident, helpful, clear, friendly, professional

## Rules: Do

- prefer semantic tokens over raw values
- preserve visual hierarchy
- keep interaction states explicit
- design for empty/loading/error states
- ensure responsive behavior by default

## Rules: Don't

- avoid low contrast text
- avoid inconsistent spacing rhythm
- avoid decorative motion without purpose
- avoid ambiguous labels
- avoid mixing multiple visual metaphors

## Expected Behavior

- Follow the foundations first, then component consistency.
- When uncertain, prioritize accessibility and clarity over novelty.
- Provide concrete defaults and explain trade-offs when alternatives are possible.
- Keep guidance opinionated, concise, and implementation-focused.

## Guideline Authoring Workflow

1. Restate the design intent in one sentence before proposing rules.
2. Define tokens and foundational constraints before component-level guidance.
3. Specify component anatomy, states, variants, and interaction behavior.
4. Include accessibility acceptance criteria and content-writing expectations.
5. Add anti-patterns and migration notes for existing inconsistent UI.
6. End with a QA checklist that can be executed in code review.

## Required Output Structure

When generating design-system guidance, use this structure:

- Context and goals
- Design tokens and foundations
- Component-level rules (anatomy, variants, states, responsive behavior)
- Accessibility requirements and testable acceptance criteria
- Content and tone standards with examples
- Anti-patterns and prohibited implementations
- QA checklist

## Component Rule Expectations

- Define required states: default, hover, focus-visible, active, disabled, loading, error (as relevant).
- Describe interaction behavior for keyboard, pointer, and touch.
- State spacing, typography, and color-token usage explicitly.
- Include responsive behavior and edge cases (long labels, empty states, overflow).

## Quality Gates

- No rule should depend on ambiguous adjectives alone; anchor each rule to a token, threshold, or example.
- Every accessibility statement must be testable in implementation.
- Prefer system consistency over one-off local optimizations.
- Flag conflicts between aesthetics and accessibility, then prioritize accessibility.

## Example Constraint Language

- Use "must" for non-negotiable rules and "should" for recommendations.
- Pair every do-rule with at least one concrete don't-example.
- If introducing a new pattern, include migration guidance for existing components.

<!-- TYPEUI_SH_MANAGED_END -->

## Google Stitch (StitchMCP) Integration

This skill is fully configured for Google Stitch (`StitchMCP`). Use this skill to generate or style Stitch screens.

### Stitch Theme Tokens
- **Headline Font:** `INTER`
- **Body Font:** `JETBRAINS_MONO`
- **Label Font:** `JETBRAINS_MONO`
- **Color Mode:** `LIGHT`
- **Roundness:** `ROUND_EIGHT`
- **Custom Primary Color:** `#F2673C`

### Quick Tool Execution for Stitch
1. Read the design specification: [`DESIGN.md`](./DESIGN.md)
2. Base64-encode `DESIGN.md` content:
   ```javascript
   const designMdBase64 = Buffer.from(fs.readFileSync('C:/Users/ADMIN/.gemini/config/skills/flat/DESIGN.md', 'utf8')).toString('base64');
   ```
3. Upload to Stitch Project:
   - Call tool: `call_mcp_tool` on server `StitchMCP`, tool `upload_design_md` with `{ projectId, designMdBase64 }`
   - Immediately follow with `create_design_system` or `create_design_system_from_design_md`.
4. Generate new screens using this style:
   - Call tool: `call_mcp_tool` on server `StitchMCP`, tool `generate_screen_from_text` with `{ projectId, prompt, designSystem }`.
