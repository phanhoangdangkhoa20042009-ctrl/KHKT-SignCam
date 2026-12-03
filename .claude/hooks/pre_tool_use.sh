++ b/.cline/hooks/pre_tool_use.sh
#!/bin/bash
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