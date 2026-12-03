++ b/.cline/hooks/post_tool_use.sh
#!/bin/bash
# Post-tool use hook for Cline
FILE="$1"
TOOL="$2"

# Run related unit tests
if [[ "$FILE" == src/**/*.test.js || "$FILE" == src/**/*.test.ts ]]; then
  npx vitest run "$FILE" 2>&1 | tail -10
fi

# Update memory (claude-mem auto-summary via hook)
echo "Memory update triggered for $FILE"