---
name: google-stitch
description: Comprehensive orchestrator and automation guide for Google Stitch MCP (StitchMCP). Enables generating, styling, editing UI screens and applying any of the 67 design system skills.
license: MIT
metadata:
  author: Antigravity Stitch Architecture Team
---

# Google Stitch (StitchMCP) Master Orchestration Skill

## 1. Mission & Scope
This skill equips the Antigravity agent to orchestrate UI/UX generation, design system management, and screen evolution using **Google Stitch** (`StitchMCP`). It integrates seamlessly with the 67 curated design systems (such as `bento`, `glassmorphism`, `brutalism`, `shadcn`, `ant`, `clean`, etc.) to produce production-grade front-end designs.

---

## 2. StitchMCP Tool Directory

| Tool Name | Server | Purpose | Key Parameters |
|---|---|---|---|
| `list_projects` | StitchMCP | List existing design projects | `{ filter: "view=owned" }` |
| `create_project` | StitchMCP | Create a container for screens & UI code | `{ title: "Project Name" }` |
| `get_project` | StitchMCP | Fetch project details, screens, and design theme | `{ projectId: "..." }` |
| `upload_design_md` | StitchMCP | Upload base64 UTF-8 `DESIGN.md` | `{ projectId: "...", designMdBase64: "..." }` |
| `create_design_system` | StitchMCP | Create design system with tokens & theme | `{ projectId: "...", designSystem: { ... } }` |
| `create_design_system_from_design_md` | StitchMCP | Create design system from uploaded screen instance | `{ projectId: "...", selectedScreenInstance: { ... } }` |
| `update_design_system` | StitchMCP | Apply design system changes to project | `{ projectId: "...", designSystem: { ... } }` |
| `list_design_systems` | StitchMCP | List available design systems | `{ projectId: "..." }` |
| `apply_design_system` | StitchMCP | Apply design system to existing screens | `{ projectId: "...", assetId: "...", selectedScreenInstances: [...] }` |
| `generate_screen_from_text` | StitchMCP | Generate screen from text prompt | `{ projectId: "...", prompt: "...", designSystem: "...", deviceType: "DESKTOP" }` |
| `get_screen` | StitchMCP | Fetch screen status and rendering details | `{ screenId: "...", projectId: "..." }` |
| `edit_screens` | StitchMCP | Modify existing screen elements | `{ projectId: "...", edits: [...] }` |
| `generate_variants` | StitchMCP | Create alternative design variations | `{ projectId: "...", screenId: "..." }` |
| `list_screens` | StitchMCP | List all screens inside a project | `{ projectId: "..." }` |

---

## 3. End-to-End Workflow: Applying Any Design Skill to Stitch

When asked to design a screen with a specific style (e.g., `bento`, `brutalism`, `claymorphism`, `minimal`):

### Step 1: Select the Design System
Locate the skill in `C:/Users/ADMIN/.gemini/config/skills/<skill_name>/`:
- Read `DESIGN.md` to review color palettes, typography, spacing, and layout foundations.
- Read `SKILL.md` to retrieve pre-configured Stitch tokens (`headlineFont`, `bodyFont`, `labelFont`, `roundness`, `colorMode`, `customColor`).

### Step 2: Upload or Create the Design System in Stitch
Choose either Method A (recommended for exact structured tokens) or Method B:

#### Method A: Direct `create_design_system`
```json
{
  "projectId": "<PROJECT_ID>",
  "designSystem": {
    "displayName": "Bento Design System",
    "theme": {
      "colorMode": "LIGHT",
      "customColor": "#FAD4C0",
      "headlineFont": "INTER",
      "bodyFont": "JETBRAINS_MONO",
      "labelFont": "JETBRAINS_MONO",
      "roundness": "ROUND_EIGHT",
      "designMd": "<RAW_DESIGN_MD_STRING>"
    }
  }
}
```

#### Method B: `upload_design_md`
1. Read the `DESIGN.md` file as UTF-8.
2. Base64-encode the string without newlines (`Buffer.from(content, 'utf8').toString('base64')`).
3. Call `StitchMCP.upload_design_md({ projectId, designMdBase64 })`.
4. Follow immediately with `create_design_system_from_design_md`.

### Step 3: Screen Generation (`generate_screen_from_text`)
1. Formulate a rich prompt including:
   - Screen purpose and target user.
   - Core visual components (Hero, metric cards, data tables, navigation rail).
   - Component state instructions (active cards, hover glow, badge alerts).
2. Call `generate_screen_from_text`:
   - `projectId`: Target project ID.
   - `prompt`: Detailed prompt.
   - `designSystem`: ID of created design system or omit for project default.
   - `deviceType`: `DESKTOP`, `MOBILE`, `TABLET`, or `AGNOSTIC`.

---

## 4. Invariants & Critical Safety Rules

1. **NO RETRY ON TIMEOUT:** Screen generation is asynchronous and can take up to 2-3 minutes. If the tool call times out:
   - **DO NOT RETRY `generate_screen_from_text`!**
   - Instead, poll `get_screen` every 30 seconds for up to 10 attempts.
2. **SUGGESTIONS HANDLING:** If `output_components` in the response includes suggestions, present them clearly to the user before calling further actions.
3. **FONT ENUM CONSTRAINTS:** Stitch only accepts valid Google Font enums (e.g. `INTER`, `BE_VIETNAM_PRO`, `SPACE_GROTESK`, `OUTFIT`, `GEIST`, `JETBRAINS_MONO`). Never pass arbitrary font strings. All 67 skills have been pre-mapped to valid Stitch enums.
4. **ROUNDNESS ENUM CONSTRAINTS:** Only `ROUND_FOUR`, `ROUND_EIGHT`, `ROUND_TWELVE`, `ROUND_FULL` are permitted.
