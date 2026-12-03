++ b/docs/SECURITY.md
# Security Protocol — KHKT-SignCam

## Supply Chain Security (Skills)
1. **Pre-install scan:** `skillspector scan <repo-url> --no-llm`
2. **Manual review:** SKILL.md + all scripts/ — watch for binaries, DLLs, remote loads
3. **Pin version:** commit/tag in scripts/install-skills.mjs — NO auto-update
4. **Supply chain facts:** 26.1% public skills have vulns, 5.2% malware (TrojanPony 7-11/2026)

## Runtime Security
| Rule | Enforcement |
|------|-------------|
| Camera/mic/landmark data: LOCAL ONLY | Never send to external server |
| MediaPipe/TF.js models: local only | Load from public/models/ — no CDN weights |
| User movement data: not logged | Not stored beyond session |
| Audio output: validate before TTS | Prevent injection |
| No eval/innerHTML | Security scan via trailofbits/slither |

## Secrets
- No API keys in source code
- ESP32 WebSocket: ws://192.168.4.1:81 (local only)
- Firebase service account: GitHub Secrets only