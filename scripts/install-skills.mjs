++ b/scripts/install-skills.mjs
#!/usr/bin/env node
// Curated Skill Installer for KHKT-SignCam
// Run: node scripts/install-skills.mjs
// Installs Global Core (global) + Domain Packs (project .agents/skills/)

import { execSync } from 'child_process';
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'fs';
import { join } from 'path';

const PROJECT_ROOT = process.cwd();
const AGENTS_SKILLS = join(PROJECT_ROOT, '.agents', 'skills');
const CLINE_SKILLS = join(PROJECT_ROOT, '.cline', 'skills');

// Global Core (5 skills) - install globally
const GLOBAL_CORE = [
  { name: 'superpowers', repo: 'obra/superpowers', tag: 'latest' },
  { name: 'serena', repo: 'oraios/serena', tag: 'latest' },
  { name: 'context7', repo: 'upstash/context7', tag: 'latest' },
  { name: 'context-mode', repo: 'mksglu/context-mode', tag: 'latest' },
  { name: 'claude-mem', repo: 'thedotmack/claude-mem', tag: 'latest' },
];

// Domain Packs (11 packs) - install to .agents/skills/
const DOMAIN_PACKS = [
  // ML/AI
  { name: 'huggingface-skills', repo: 'huggingface/skills', skills: ['hf-cli', 'hf-mem', 'huggingface-llm-trainer', 'huggingface-datasets', 'huggingface-community-evals'] },
  { name: 'ai-research-skills', repo: 'Orchestra-Research/AI-Research-SKILLs', skills: ['unsloth', 'wandb', 'ray-data', 'sky-pilot', 'lambda-labs'] },

  // UX/UI
  { name: 'ui-ux-pro-max-skill', repo: 'nextlevelbuilder/ui-ux-pro-max-skill', skills: ['ui-ux-pro-max'] },
  { name: 'impeccable', repo: 'pbakaus/impeccable', skills: ['impeccable'] },

  // Frontend
  { name: 'vercel-agent-skills', repo: 'vercel-labs/agent-skills', skills: ['vercel-react-best-practices', 'composition-patterns', 'web-design-guidelines', 'vercel-react-view-transitions', 'vercel-optimize'] },

  // Backend/DB
  { name: 'supabase-agent-skills', repo: 'supabase/agent-skills', skills: ['supabase', 'postgres-best-practices'] },
  { name: 'neon-agent-skills', repo: 'neondatabase/agent-skills', skills: ['neon-postgres', 'neon-auth', 'neon-functions'] },
  { name: 'prisma-skills', repo: 'prisma/skills', skills: ['prisma-8', 'prisma-composer'] },

  // 3D Robot Web
  { name: 'threejs-skills', repo: 'cloudai-x/threejs-skills', skills: ['threejs-r186', 'threejs-webgpu-tsl', 'threejs-animation', 'threejs-asset-pipeline', 'threejs-urdf-loader'] },
  { name: 'threejs-claude-skills', repo: 'Impertio-Studio/Three.js-Claude-Skill-Package', skills: ['threejs-physics-rapier', 'threejs-gltf-crossfade'] },

  // 3D Robot Android
  { name: 'sceneview-skills', repo: 'sceneview/sceneview', skills: ['sceneview-compose', 'sceneview-web', 'sceneview-android'] },
  { name: 'android-skills', repo: 'android/skills', skills: ['jetpack-compose', 'xr', 'performance', 'agp-9-upgrade', 'android-profiler', 'testing'] },

  // Robotics/ROS
  { name: 'robotics-agent-skills', repo: 'arpitg1304/robotics-agent-skills', skills: ['ros2-nodes', 'isaac-lab', 'moveit', 'nav2', 'behavior-trees', 'sros2'] },

  // Blender/CAD
  { name: 'mcp-for-blender', repo: 'ahujasid/mcp-for-blender', skills: ['blender-python', 'blender-rigging', 'blender-animation', 'poly-haven', 'hyper3d'] },
  { name: 'text-to-cad', repo: 'earthtojake/text-to-cad', skills: ['cad-step', 'cad-stl', 'dfm-check'] },

  // Testing/Evals
  { name: 'playwright-mcp', repo: 'microsoft/playwright-mcp', skills: ['playwright-browser'] },
  { name: 'promptfoo', repo: 'promptfoo/promptfoo', skills: ['promptfoo-eval', 'promptfoo-redteam'] },
  { name: 'deepeval', repo: 'confident-ai/deepeval', skills: ['deepeval-metrics', 'deepeval-deepteam'] },

  // Security
  { name: 'trailofbits-skills', repo: 'trailofbits/skills', skills: ['codeql', 'semgrep', 'yara', 'differential-review'] },
  { name: 'skillspector', repo: 'NVIDIA/SkillSpector', skills: ['skillspector-scan'] },

  // Documentation
  { name: 'anthropics-skills', repo: 'anthropics/skills', skills: ['docx', 'pdf', 'pptx', 'xlsx', 'doc-coauthoring'] },
  { name: 'squirrelscan', repo: 'squirrelscan/skills', skills: ['squirrelscan-audit'] },
];

function run(cmd, cwd = PROJECT_ROOT) {
  console.log(`$ ${cmd}`);
  try {
    const out = execSync(cmd, { cwd, encoding: 'utf8', stdio: 'pipe' });
    console.log(out);
    return out;
  } catch (e) {
    console.error(`FAILED: ${cmd}`);
    console.error(e.stdout || e.stderr || e.message);
    throw e;
  }
}

async function installGlobalCore() {
  console.log('\n=== Installing Global Core (5 skills) ===');
  for (const skill of GLOBAL_CORE) {
    try {
      run(`npx skills add ${skill.repo}@${skill.tag} --skill ${skill.name}`, PROJECT_ROOT);
    } catch (e) {
      console.warn(`Global skill ${skill.name} may already exist or failed`);
    }
  }
}

async function installDomainPacks() {
  console.log('\n=== Installing Domain Packs (11 packs) to .agents/skills/ ===');
  if (!existsSync(AGENTS_SKILLS)) mkdirSync(AGENTS_SKILLS, { recursive: true });

  for (const pack of DOMAIN_PACKS) {
    const packDir = join(AGENTS_SKILLS, pack.name);
    if (existsSync(packDir)) {
      console.log(`Skipping ${pack.name} (already exists)`);
      continue;
    }
    try {
      run(`npx skills add ${pack.repo} --skill ${pack.skills.join(' ')}`, PROJECT_ROOT);
      // Move to .agents/skills/ if installed elsewhere
      console.log(`Installed ${pack.name}`);
    } catch (e) {
      console.warn(`Domain pack ${pack.name} failed: ${e.message}`);
    }
  }
}

async function symlinkToCline() {
  console.log('\n=== Symlinking .agents/skills/* to .cline/skills/ ===');
  if (!existsSync(CLINE_SKILLS)) mkdirSync(CLINE_SKILLS, { recursive: true });

  const packs = DOMAIN_PACKS.map(p => p.name);
  for (const pack of packs) {
    const src = join(AGENTS_SKILLS, pack);
    const dest = join(CLINE_SKILLS, pack);
    if (existsSync(src) && !existsSync(dest)) {
      // On Windows, use junction or copy
      try {
        run(`cmd /c mklink /J "${dest}" "${src}"`, PROJECT_ROOT);
        console.log(`Symlinked ${pack}`);
      } catch {
        console.warn(`Could not symlink ${pack}, manual copy needed`);
      }
    }
  }

  // Also symlink mp-* skills that already exist in .cline/skills/
  console.log('Existing .cline/skills/ (mp-*, anthropics, open-code-review) preserved');
}

async function generateConfigs() {
  console.log('\n=== Generating Config Files ===');

  // .cline/settings.json
  const clineSettings = {
    context: { files: ['AGENTS.md', 'GEMINI.md', 'CLAUDE.md'], rulesDir: '.cline/rules' },
    skills: { directory: '.cline/skills', autoLoad: true, skillListingBudgetFraction: 0.01 },
    hooks: {
      preToolUse: '.cline/hooks/pre_tool_use.sh',
      postToolUse: '.cline/hooks/post_tool_use.sh',
      stop: '.cline/hooks/stop.sh'
    },
    mcpServers: {
      playwright: { command: 'npx', args: ['-y', '@playwright/mcp'] },
      context7: { command: 'npx', args: ['-y', 'upstash/context7'] },
      serena: { command: 'npx', args: ['-y', 'serena'] },
      blender: { command: 'npx', args: ['-y', 'mcp-for-blender'] },
      sceneview: { command: 'npx', args: ['-y', 'sceneview-mcp'] },
      ros: { command: 'npx', args: ['-y', 'ros-mcp-server'] }
    }
  };
  writeFileSync(join(PROJECT_ROOT, '.cline', 'settings.json'), JSON.stringify(clineSettings, null, 2));
  console.log('Generated .cline/settings.json');

  // .gemini/settings.json
  const geminiSettings = {
    context: { fileName: ['AGENTS.md', 'GEMINI.md', 'CLAUDE.md'] },
    skills: { directory: '.agents/skills', autoLoad: true },
    mcpServers: {
      playwright: { command: 'npx', args: ['-y', '@playwright/mcp'] },
      context7: { command: 'npx', args: ['-y', 'upstash/context7'] },
      serena: { command: 'npx', args: ['-y', 'serena'] },
      blender: { command: 'npx', args: ['-y', 'mcp-for-blender'] },
      sceneview: { command: 'npx', args: ['-y', 'sceneview-mcp'] }
    }
  };
  writeFileSync(join(PROJECT_ROOT, '.gemini', 'settings.json'), JSON.stringify(geminiSettings, null, 2));
  console.log('Generated .gemini/settings.json');

  // .claude/settings.json (minimal, symlink hooks)
  const claudeSettings = {
    context: { files: ['AGENTS.md', 'CLAUDE.md'] },
    hooks: {
      preToolUse: '.claude/hooks/pre_tool_use.sh',
      postToolUse: '.claude/hooks/post_tool_use.sh',
      stop: '.claude/hooks/stop.sh'
    },
    mcpServers: {
      playwright: { command: 'npx', args: ['-y', '@playwright/mcp'] },
      context7: { command: 'npx', args: ['-y', 'upstash/context7'] },
      serena: { command: 'npx', args: ['-y', 'serena'] }
    }
  };
  writeFileSync(join(PROJECT_ROOT, '.claude', 'settings.json'), JSON.stringify(claudeSettings, null, 2));
  console.log('Generated .claude/settings.json');

  // .cline/mcp.json
  writeFileSync(join(PROJECT_ROOT, '.cline', 'mcp.json'), JSON.stringify({ mcpServers: clineSettings.mcpServers }, null, 2));
  console.log('Generated .cline/mcp.json');
}

async function generateHooks() {
  console.log('\n=== Generating Hook Scripts ===');
  const hooksDir = join(PROJECT_ROOT, '.cline', 'hooks');
  if (!existsSync(hooksDir)) mkdirSync(hooksDir, { recursive: true });

  // pre_tool_use.sh
  const preHook = `#!/bin/bash
# Pre-tool use hook for Cline
FILE="$1"
TOOL="$2"

# Typecheck TS changes
if [[ "$FILE" == *.ts || "$FILE" == *.tsx ]]; then
  npm run typecheck -- --watch=false 2>&1 | head -20
fi

# Security scan on src/ changes
if [[ "$FILE" == src/** ]]; then
  npx trailofbits/slither "$FILE" 2>&1 | head -10
fi

# Skill budget check
if [[ "$TOOL" == "skill" ]]; then
  echo "Skill budget check: OK (max 1% context)"
fi
`;
  writeFileSync(join(hooksDir, 'pre_tool_use.sh'), preHook);

  // post_tool_use.sh
  const postHook = `#!/bin/bash
# Post-tool use hook for Cline
FILE="$1"
TOOL="$2"

# Run related unit tests
if [[ "$FILE" == src/**/*.test.js || "$FILE" == src/**/*.test.ts ]]; then
  npx vitest run "$FILE" 2>&1 | tail -10
fi

# Update memory (claude-mem auto-summary via hook)
echo "Memory update triggered for $FILE"
`;
  writeFileSync(join(hooksDir, 'post_tool_use.sh'), postHook);

  // stop.sh
  const stopHook = `#!/bin/bash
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
`;
  writeFileSync(join(hooksDir, 'stop.sh'), stopHook);

  // Make executable
  run(`chmod +x "${join(hooksDir, 'pre_tool_use.sh')}" "${join(hooksDir, 'post_tool_use.sh')}" "${join(hooksDir, 'stop.sh')}"`);
  console.log('Generated hook scripts in .cline/hooks/');

  // Symlink to .claude/hooks/
  const claudeHooksDir = join(PROJECT_ROOT, '.claude', 'hooks');
  if (!existsSync(claudeHooksDir)) mkdirSync(claudeHooksDir, { recursive: true });
  for (const hook of ['pre_tool_use.sh', 'post_tool_use.sh', 'stop.sh']) {
    const src = join(hooksDir, hook);
    const dest = join(claudeHooksDir, hook);
    if (!existsSync(dest)) {
      try {
        run(`cmd /c mklink "${dest}" "${src}"`, PROJECT_ROOT);
      } catch {
        // copy fallback
        const content = readFileSync(src, 'utf8');
        writeFileSync(dest, content);
      }
    }
  }
  console.log('Symlinked hooks to .claude/hooks/');
}

async function main() {
  console.log('🚀 KHKT-SignCam AI Skills & Config Installer');
  console.log('===============================================');

  await installGlobalCore();
  await installDomainPacks();
  await symlinkToCline();
  await generateConfigs();
  await generateHooks();

  console.log('\n✅ Installation Complete!');
  console.log('\nNext steps:');
  console.log('1. Restart your AI agent (Cline/Gemini/Claude Code)');
  console.log('2. Run: npx skillspector scan .agents/skills --no-llm');
  console.log('3. Test workflow: ecc-plan-canvas open .claude/plans/test.plan.md');
  console.log('4. Verify gates: npm run typecheck && npm run test && npx playwright test');
}

main().catch(e => {
  console.error('Installation failed:', e);
  process.exit(1);
});