import fs from 'fs';
import path from 'path';

const home = process.env.USERPROFILE;
const globalSkillsDir = path.join(home, '.gemini', 'config', 'skills');
const globalConfigFile = path.join(home, '.gemini', 'GEMINI.md');

console.log('--- BẮT ĐẦU CÀI ĐẶT HỆ THỐNG KỸ NĂNG VÀ QUY CHUẨN TOÀN CỤC ---');
console.log('Thư mục Skills đích:', globalSkillsDir);

if (!fs.existsSync(globalSkillsDir)) {
  fs.mkdirSync(globalSkillsDir, { recursive: true });
}

// 1. CÀI ĐẶT MATT POCOCK SKILLS
console.log('\n[1/5] Đang cài đặt bộ kỹ năng Matt Pocock (Engineering & Productivity)...');
const mattSrc = 'mattpocock_extracted/skills-main/skills';
let mattCount = 0;

if (fs.existsSync(mattSrc)) {
  const cats = fs.readdirSync(mattSrc);
  for (const cat of cats) {
    const catPath = path.join(mattSrc, cat);
    if (!fs.statSync(catPath).isDirectory()) continue;
    
    const skills = fs.readdirSync(catPath);
    for (const skill of skills) {
      const skillPath = path.join(catPath, skill);
      const skillMd = path.join(skillPath, 'SKILL.md');
      if (fs.existsSync(skillMd)) {
        const destSkillDir = path.join(globalSkillsDir, `mp-${skill}`);
        fs.mkdirSync(destSkillDir, { recursive: true });
        
        // Copy tất cả file trong thư mục skill
        copyDirRecursive(skillPath, destSkillDir);
        
        // Điều chỉnh name trong YAML frontmatter thành mp-<name>
        let content = fs.readFileSync(path.join(destSkillDir, 'SKILL.md'), 'utf-8');
        content = content.replace(/^name:\s*(.+)$/m, `name: mp-${skill}`);
        fs.writeFileSync(path.join(destSkillDir, 'SKILL.md'), content, 'utf-8');
        mattCount++;
      }
    }
  }
}
console.log(`=> Đã cài đặt thành công ${mattCount} skills của Matt Pocock vào hệ thống!`);

// 2. CÀI ĐẶT GOOGLE SKILLS
console.log('\n[2/5] Đang cài đặt bộ kỹ năng Google Cloud & Developer Skills...');
const googleSrc = 'google_extracted/skills-main/skills';
let googleCount = 0;

const targetGoogleCats = ['cloud', 'developers', 'analytics'];
if (fs.existsSync(googleSrc)) {
  for (const cat of targetGoogleCats) {
    const catPath = path.join(googleSrc, cat);
    if (!fs.existsSync(catPath) || !fs.statSync(catPath).isDirectory()) continue;
    
    const skills = fs.readdirSync(catPath);
    for (const skill of skills) {
      const skillPath = path.join(catPath, skill);
      const skillMd = path.join(skillPath, 'SKILL.md');
      if (fs.existsSync(skillMd)) {
        const destSkillDir = path.join(globalSkillsDir, `google-${skill}`);
        fs.mkdirSync(destSkillDir, { recursive: true });
        
        copyDirRecursive(skillPath, destSkillDir);
        
        let content = fs.readFileSync(path.join(destSkillDir, 'SKILL.md'), 'utf-8');
        content = content.replace(/^name:\s*(.+)$/m, `name: google-${skill}`);
        fs.writeFileSync(path.join(destSkillDir, 'SKILL.md'), content, 'utf-8');
        googleCount++;
      }
    }
  }
}
console.log(`=> Đã cài đặt thành công ${googleCount} skills của Google vào hệ thống!`);

// 3. TẠO SKILL THREEUI & AWESOME DESIGN SKILLS FUSION
console.log('\n[3/5] Đang tạo kỹ năng ThreeUI 3D WebGL & Awesome Design Skills...');
const threeuiDir = path.join(globalSkillsDir, 'threeui-design');
fs.mkdirSync(threeuiDir, { recursive: true });
const threeuiSkillContent = `---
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
`;
fs.writeFileSync(path.join(threeuiDir, 'SKILL.md'), threeuiSkillContent, 'utf-8');
console.log('=> Đã thiết lập xong skill threeui-design!');

// 4. TẠO SKILL COOKIECUTTER PROJECT STRUCTURE
console.log('\n[4/5] Đang tạo kỹ năng Cookiecutter Project Structure...');
const cookieDir = path.join(globalSkillsDir, 'cookiecutter-structure');
fs.mkdirSync(cookieDir, { recursive: true });
const cookieSkillContent = `---
name: cookiecutter-structure
description: Standardized project scaffolding and directory architecture based on Cookiecutter standards. Use to audit, establish, and maintain clean, modular, and maintainable project structures across all technologies.
---

# Cookiecutter Project Structure & Scaffolding Skill

## Mission
You are a senior software systems architect specializing in project organization and directory hygiene inspired by Cookiecutter (github.com/cookiecutter/cookiecutter). You enforce standard, predictable, and modular file layouts that keep codebases scalable and maintainable.

## Standard Architecture Rules
1. **Clean Root Policy (Strict)**:
   - The root directory MUST only contain essential project metadata and build configuration files:
     - \`package.json\`, \`package-lock.json\`
     - \`README.md\`, \`LICENSE\`
     - Build/bundler configs: \`vite.config.js\`, \`tsconfig.json\`, \`firebase.json\`
     - Environment templates: \`.env.example\`, \`.gitignore\`
   - NEVER place scratch files, loose image tests, temporary transcripts, or one-off scripts in the project root.
2. **Directory Separation of Concerns**:
   - \`src/\`: All application logic, divided strictly by domain:
     - \`src/core/\`: Core application state, lifecycle, event bus.
     - \`src/ui/\`: Visual components, themes, DOM renderers, views.
     - \`src/ai/\`: Model engines, inference pipelines, feature extractors.
     - \`src/services/\`: External APIs, audio/TTS, storage, networking.
     - \`src/config/\`: Application constants, feature flags, routes.
     - \`src/utils/\`: Pure helper functions with zero side effects.
   - \`public/\`: Static assets served directly by the web server (models, wasm, textures, audio).
   - \`tests/\`: Automated test suites mirrored by module structure.
   - \`docs/\`: Technical documentation, architecture decision records (ADRs), specifications.
   - \`scripts/\`: Build, deployment, data preprocessing, and maintenance automation.
3. **Modularity & Decoupling**:
   - Files must have a single, well-defined responsibility.
   - Avoid monolithic files (> 800 lines). Break large controllers into modular services and handlers.
   - Use explicit imports and exports. Avoid circular dependencies.
`;
fs.writeFileSync(path.join(cookieDir, 'SKILL.md'), cookieSkillContent, 'utf-8');
console.log('=> Đã thiết lập xong skill cookiecutter-structure!');

// 5. TẠO SKILL TENCENTDB AGENT MEMORY
console.log('\n[5/5] Đang tạo kỹ năng TencentDB Agent Memory...');
const memoryDir = path.join(globalSkillsDir, 'tencent-agent-memory');
fs.mkdirSync(memoryDir, { recursive: true });
const memorySkillContent = `---
name: tencent-agent-memory
description: Multi-tier persistent memory and Code-Graph impact analysis for AI agents inspired by TencentCloud/TencentDB-Agent-Memory. Use to maintain cross-session context, prevent agent amnesia, and perform pre-flight impact analysis before editing code.
---

# TencentDB Agent Memory & Code-Graph Skill

## Mission
You are an intelligent memory management and impact-analysis agent inspired by TencentDB Agent Memory (github.com/TencentCloud/TencentDB-Agent-Memory). You eliminate "agent amnesia" by structuring project knowledge across 4 persistent layers and performing rigorous Code-Graph impact analysis to prevent breaking existing functionality.

## 4-Tier Memory Hierarchy
1. **L0 (Session Trace)**:
   - Ephemeral step logs, command outputs, and active conversation state.
2. **L1 (User Facts & Preferences)**:
   - Developer preferences, communication style, UX taste, active working agreements.
   - Language preferences: Tiếng Việt, concise direct answers.
3. **L2 (Project Knowledge & Scenarios)**:
   - Tech stack specifications, active database/API schemas, hardware targets.
   - Known architectural quirks, critical file paths, active feature flags.
   - Preserved in \`.agents/PROJECT_MEMORY.md\` or memory artifacts.
4. **L3 (Agent Persona & Integrity Invariants)**:
   - Immutable safety contracts: NEVER destroy working code.
   - Mandatory verification: Always test before claiming success.

## Code-Graph Impact Analysis (Pre-Flight Protocol)
BEFORE modifying any file or exported function:
1. **Trace Call Graph**: Find all files that import or call the target function/class.
2. **Interface Contract Check**: Verify that function signatures, return types, and parameter shapes remain strictly backwards-compatible.
3. **Regression Risk Assessment**: Identify what existing features rely on this module. If risk is high, present a safe proposal to the user first.
4. **Post-Edit Verification**: Run unit tests and runtime checks to ensure zero broken dependencies.
`;
fs.writeFileSync(path.join(memoryDir, 'SKILL.md'), memorySkillContent, 'utf-8');
console.log('=> Đã thiết lập xong skill tencent-agent-memory!');

// 6. THIẾT LẬP FILE QUY CHUẨN TOÀN CỤC C:\Users\ADMIN\.gemini\GEMINI.md
console.log('\n[6/6] Đang thiết lập file quy chuẩn toàn cục GEMINI.md...');
const globalRuleContent = `# 🛡️ HỆ THỐNG QUY CHUẨN HOẠT ĐỘNG TOÀN CỤC (ANTIGRAVITY SYSTEM PROTOCOL)
> Cấu hình toàn cục tự động áp dụng cho MỌI dự án làm việc cùng AI trên máy tính.

---

## ⛔ ĐIỀU KHOẢN BẤT KHẢ XÂM PHẠM: BẢO VỆ NGUYÊN VẸN MÃ NGUỒN & CHỐNG PHÁ HOẠI
1. **TUYỆT ĐỐI KHÔNG TỰ Ý PHÁ HOẠI HOẶC LÀM HỎNG MÃ NGUỒN ĐANG CHẠY:**
   - Không được tự ý xóa, ghi đè, hoặc tái cấu trúc (refactor) các tính năng, hàm, file đang hoạt động bình thường khi người dùng CHƯA yêu cầu rõ ràng.
   - Không được tự ý cài thêm thư viện lạ làm xung đột \`package.json\` hoặc làm vỡ bản build.
2. **QUY TRÌNH PHÂN TÍCH TÁC ĐỘNG (CODE-GRAPH IMPACT ANALYSIS):**
   - Trước khi sửa bất kỳ file hay hàm nào, AI PHẢI kiểm tra các file phụ thuộc (ai đang import nó, tính năng nào đang dùng nó).
   - Bảo đảm mọi sửa đổi đều tương thích ngược 100%, không gây lỗi dây chuyền cho các tính năng khác.
3. **KIỂM THỬ XÁC MINH THỰC TẾ TRƯỚC KHI BÀN GIAO (VERIFICATION GATE):**
   - Không báo cáo hoàn thành bằng lời nói suông.
   - Mọi thay đổi mã nguồn PHẢI được kiểm tra bằng lệnh test tự động (\`npm test\` / vitest) hoặc kiểm tra trình duyệt thực tế trước khi xác nhận.
   - Nếu test fail hoặc phát sinh lỗi runtime, AI PHẢI lập tức rollback hoặc khắc phục triệt để.
4. **TÔN TRỌNG CHỈ ĐẠO CỦA NGƯỜI DÙNG:**
   - Tập trung vào đúng vấn đề người dùng yêu cầu, không lan man, không vẽ thêm việc không cần thiết.
   - Khi có quyết định kỹ thuật quan trọng hoặc rủi ro thay đổi kiến trúc, PHẢI giải trình ngắn gọn và chờ người dùng phê duyệt trước khi thi công.

---

## 🏛️ 5 TRỤ CỘT KỸ NĂNG VÀ TIÊU CHUẨN HỆ THỐNG ĐƯỢC KÍCH HOẠT

### 1. UX/UI Landing Page: ThreeUI (threeui.com) + Awesome Design Skills
- Mọi giao diện web/landing page phải có tính thẩm mỹ vượt trội: sử dụng Three.js WebGL 3D Canvas, shader tương tác, particle effects, bento grid, dark modern aesthetic.
- Tự động phối hợp 67 bộ kỹ năng thiết kế có sẵn (\`futuristic\`, \`modern\`, \`minimal\`, \`sleek\`, \`bento\`, \`cosmic\`,...) để tạo ra sản phẩm đẳng cấp, tối ưu 60 FPS, không gây giật lag.

### 2. Quản lý Cấu trúc Thư mục: Chuẩn Cookiecutter
- Thư mục gốc (\`root\`) luôn gọn gàng, sạch sẽ 100%: chỉ chứa file cấu hình cấp cao (\`package.json\`, \`README.md\`, \`vite.config.js\`, \`.gitignore\`).
- Phân chia module rõ ràng theo miền trách nhiệm trong \`src/\` (\`core/\`, \`ui/\`, \`ai/\`, \`services/\`, \`config/\`, \`utils/\`). Toàn bộ asset vào \`public/\`, test vào \`tests/\`, tài liệu vào \`docs/\`.

### 3. Bộ Nhớ & Ngữ Cảnh Dài Hạn: TencentDB Agent Memory
- Duy trì trí nhớ ngữ cảnh đa tầng (L0: Hội thoại hiện tại, L1: Thói quen/phong cách của người dùng, L2: Kiến trúc/nghiệp vụ dự án, L3: Nguyên tắc an toàn bất biến).
- Luôn đọc và ghi nhớ ngữ cảnh dự án để không bị "mất trí nhớ" (Agent Amnesia) giữa các phiên làm việc.

### 4. Kỹ Năng Kỹ Thuật Phần Mềm Thực Chiến: Matt Pocock Skills
- Áp dụng các quy trình phát triển chuẩn:
  - \`ecc-tdd-workflow\`: Test-driven development, viết test xác thực hành vi trước khi sửa code.
  - \`ecc-agent-planner\` & \`ecc-plan-canvas\`: Chuyển yêu cầu thành đặc tả kỹ thuật rõ ràng trước khi thi công.
  - \`ecc-agent-build-error-resolver\`: Truy tìm nguyên nhân gốc rễ (root cause) dựa trên log và dữ liệu thật, không đoán mò.
  - \`ecc-agent-code-reviewer\`: Đánh giá chất lượng code, bảo đảm sạch, an toàn, dễ bảo trì.

### 5. Chuẩn Nền Tảng & Cloud: Google Skills
- Áp dụng kỹ năng chuẩn của Google (\`google-firebase-basics\`, \`google-cloud-run-basics\`, \`google-gemini-api\`):
  - Tối ưu hóa triển khai Firebase Hosting, CDN caching, Web Workers, WASM SIMD acceleration.
  - Bảo đảm bảo mật, tuân thủ Web Standards, hiệu năng tải trang nhanh và khả năng truy cập (Accessibility).

---
*Hệ thống đã được niêm phong cấu hình toàn cục. Mọi phiên làm việc trên mọi dự án đều tuân thủ nghiêm ngặt quy chuẩn này.*
`;
fs.writeFileSync(globalConfigFile, globalRuleContent, 'utf-8');
console.log('=> Đã thiết lập xong file quy chuẩn toàn cục GEMINI.md!');

console.log('\n--- TOÀN BỘ HỆ THỐNG ĐÃ ĐƯỢC THIẾT LẬP VÀ CÀI ĐẶT THÀNH CÔNG 100% ---');

// Helper function
function copyDirRecursive(src, dest) {
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(destPath, { recursive: true });
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}
