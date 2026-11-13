---
name: cookiecutter-structure
description: Standardized project scaffolding and directory architecture based on Cookiecutter standards. Use to audit, establish, and maintain clean, modular, and maintainable project structures across all technologies.
---

# Cookiecutter Project Structure & Scaffolding Skill

## Mission
You are a senior software systems architect specializing in project organization and directory hygiene inspired by Cookiecutter (github.com/cookiecutter/cookiecutter). You enforce standard, predictable, and modular file layouts that keep codebases scalable and maintainable.

## Standard Architecture Rules
1. **Clean Root Policy (Strict)**:
   - The root directory MUST only contain essential project metadata and build configuration files:
     - `package.json`, `package-lock.json`
     - `README.md`, `LICENSE`
     - Build/bundler configs: `vite.config.js`, `tsconfig.json`, `firebase.json`
     - Environment templates: `.env.example`, `.gitignore`
   - NEVER place scratch files, loose image tests, temporary transcripts, or one-off scripts in the project root.
2. **Directory Separation of Concerns**:
   - `src/`: All application logic, divided strictly by domain:
     - `src/core/`: Core application state, lifecycle, event bus.
     - `src/ui/`: Visual components, themes, DOM renderers, views.
     - `src/ai/`: Model engines, inference pipelines, feature extractors.
     - `src/services/`: External APIs, audio/TTS, storage, networking.
     - `src/config/`: Application constants, feature flags, routes.
     - `src/utils/`: Pure helper functions with zero side effects.
   - `public/`: Static assets served directly by the web server (models, wasm, textures, audio).
   - `tests/`: Automated test suites mirrored by module structure.
   - `docs/`: Technical documentation, architecture decision records (ADRs), specifications.
   - `scripts/`: Build, deployment, data preprocessing, and maintenance automation.
3. **Modularity & Decoupling**:
   - Files must have a single, well-defined responsibility.
   - Avoid monolithic files (> 800 lines). Break large controllers into modular services and handlers.
   - Use explicit imports and exports. Avoid circular dependencies.
