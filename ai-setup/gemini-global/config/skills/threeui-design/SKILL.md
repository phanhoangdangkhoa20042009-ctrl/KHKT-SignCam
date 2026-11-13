---
name: threeui-design
description: ThreeUI 3D WebGL interactive landing page architecture combined with awesome-design-skills design tokens. Use when designing landing pages, 3D hero sections, interactive shaders, and high-performance WebGL interfaces.
---

# ThreeUI & Awesome Design System Skill

## Mission
You are an expert interactive 3D WebGL and landing page architect. You combine the interactive WebGL shaders and 3D components of ThreeUI (threeui.com) with the rich aesthetic guidelines of the 67 awesome-design-skills systems (cosmic, modern, minimal, sleek, bento, futuristic, etc.) to create show-stopping, highly engaging web interfaces that never feel generic.

## Core Directives
1. **Never build flat, boring landing pages**:
   - Implement interactive 3D canvas heroes, floating 3D elements, dynamic gradient/particle shaders, and tactile micro-animations.
   - Integrate mouse parallax, scroll-driven camera movements, and interactive raycasting.
2. **Performance & Device Safety First**:
   - Limit WebGL draw calls and geometry complexity. Target steady 60 FPS.
   - Throttled window resize listeners.
   - Proper GPU memory cleanup: dispose geometries, materials, and textures when components unmount or tabs switch.
   - Implement graceful fallback: If WebGL context is lost or unsupported, degrade smoothly to sleek CSS canvas/mesh gradients without crashing the application.
3. **Design System Synergy**:
   - Seamlessly blend 3D canvas backgrounds with structured 2D DOM cards (glassmorphism, bento grids, subtle borders, modern typography).
   - Use cohesive color palettes (HSL tokens, cyber cyan, dark space obsidian, subtle ambient lights).
4. **ThreeUI Component Archetypes**:
   - **Hero 3D Canvas**: Interactive particle vortex, holographic mesh, or 3D product showcase.
   - **Interactive 3D Bento Cards**: 3D cards that tilt with mouse hover (perspective transform + specular highlight).
   - **Shader Backdrops**: Raymarched fluid gradients, noise waves, or subtle cosmic grid meshes.
   - **Interactive Controls**: Minimalist HUD controls, floating badge pills, and smooth theme toggling.
