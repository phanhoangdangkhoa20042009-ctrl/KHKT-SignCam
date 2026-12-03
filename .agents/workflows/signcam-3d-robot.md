++ b/.agents/workflows/signcam-3d-robot.md
# Workflow: SignCam 3D Robot Pipeline
# URDF -> Blender -> GLB -> Three.js r186 / SceneView / Unity

## Principles
- File exchange standards: URDF/STEP -> Blender (.blend/.glb rigged) -> Runtime 3D per platform
- MCP verification at EACH step (eyes & hands for AI)
- Version pinning: Three.js r186, SceneView v4.78, Unity 6.3 LTS, Godot 4.7

## Phase 1: ROBOT DESIGN & KINEMATICS (URDF)
- Skills: arpitg1304/robotics-agent-skills (ROS 1/2, MoveIt, Nav2, Behavior Trees)
- Tools: OpenLegged/URDF-Studio (visual URDF builder), gkjohnson/urdf-loaders (Three.js/Unity)
- MCP: robotmcp/ros-mcp-server (ROS topic/service/action access)
- Output: URDF file + joint limits + collision meshes

## Phase 2: MODELING & RIGGING (Blender)
- Skill: ahujasid/mcp-for-blender (12 MCP tools, multi-view render, Poly Haven, Hyper3D)
- MCP: mcp-for-blender (live Blender control, screenshot verification)
- Steps:
  1. Import URDF/STEP -> Blender
  2. Clean topology, add rigging (bones for 5 fingers x 3 joints + wrist + elbow + shoulder)
  3. Skinning weights (volumetric, fleshy — warm peach skin tones)
  4. Animation: Sign poses (VSL 102 gestures) -> Action strips
  5. Export GLB (gltf-transform: Draco + meshopt + KTX2)
- CAD precision: earthtojake/text-to-cad (STEP/STL/GLB, DFM check) for mechanical parts

## Phase 3: WEB RUNTIME (Three.js r186 + WebGPU/TSL)
- Skill: cloudai-x/threejs-skills (Three.js r186, WebGPU/TSL, AnimationMixer, URDF loader)
- Critique: Impertio-Studio/Three.js-Claude-Skill-Package (Rapier physics, GLTF crossfade)
- Architecture (R3F):
  - Separate sim state (high freq) from React state (avoid re-render)
  - @react-three/rapier for physics
  - HUD/controls in DOM layer
- Landmark retargeting: MediaPipe 21 landmarks -> Avatar bone transforms (kalidokit + custom mapper)
- Live mirror mode: Avatar follows real hand (POV_AVATAR mode)

## Phase 4: ANDROID RUNTIME (SceneView + Filament + ARCore)
- Skill: sceneview/sceneview (v4.78, Apache 2.0, Filament + ARCore)
- Android skills: android/skills (Google official: Jetpack Compose, XR, performance, AGP 9)
- MCP: npx -y sceneview-mcp (scene inspection, log capture)
- SceneView Compose: SceneViewHost + GLB loading + ARCore session
- Note: Flutter/React Native/SwiftUI branches EOL at v4.68.0

## Phase 5: CROSS-PLATFORM (Unity / Godot)
- Unity: CoplayDev/unity-mcp (v10.3, 50 MCP tools, Autopilot) + Unity-Technologies/URDF-Importer
- Godot: IvanMurzak/Godot-MCP (CI tested Godot 4.3-4.7) + gamedev-skills/awesome-gamedev-agent-skills (router 98.7% accuracy)
- Unreal: EpicGames/unreal-engine-skills-for-claude-code-plugin (Control Rigs, Sequencer)

## Phase 6: VERIFICATION (MCP + Playwright)
- Blender: Multi-view render (wireframe, X-ray, animation-strip) -> compare reference
- Web: Playwright screenshot + visual regression (0.1% threshold) + FPS meter
- Android: SceneView logcat + ARCore frame capture + FPS
- Unit: Vitest landmarkAvatarMapper (5 fingers, palm length, reach vector)

## File Formats & Tools Summary
| Stage | Format | Tools | MCP |
|-------|--------|-------|-----|
| Kinematics | URDF/STEP | URDF-Studio, urdf-loaders | ros-mcp-server |
| Modeling | .blend, .glb | Blender, text-to-cad | mcp-for-blender |
| Web | .glb (Draco/KTX2) | Three.js r186, R3F, Rapier | playwright-mcp |
| Android | .glb (Filament) | SceneView, ARCore | sceneview-mcp |
| Unity | .glb + URDF | Unity 6.3, URDF-Importer | unity-mcp |
| Godot | .glb + URDF | Godot 4.7, C#/GDScript | Godot-MCP |