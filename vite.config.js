import { resolve } from 'path';
import { readFileSync, existsSync } from 'node:fs';
import { defineConfig } from 'vite';

// ORT 1.31 dynamic import jsep .mjs voi ?import. File trong /public bi Vite chan
// (500: should not be imported from source code). Middleware nay tra truc tiep
// file .mjs tu public/ort-wasm/ voi text/javascript, bypass Vite transform.
function ortWasmStatic() {
  return {
    name: 'ort-wasm-static',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url) return next();
        const url = req.url.split('?')[0];
        if (url.startsWith('/ort-wasm/') && url.endsWith('.mjs')) {
          const file = resolve(__dirname, 'public', url.slice(1));
          if (existsSync(file)) {
            res.setHeader('Content-Type', 'text/javascript');
            res.end(readFileSync(file));
            return;
          }
        }
        next();
      });
    }
  };
}

function appRouteRewrite() {
  const rewrite = (req, res, next) => {
    if (req.url) {
      const url = req.url.split('?')[0];
      if (url === '/app' || url.startsWith('/app/')) req.url = '/app.html';
      else if (url === '/spa' || url.startsWith('/spa/')) req.url = '/spa.html';
    }
    next();
  };
  return {
    name: 'app-route-rewrite',
    configureServer(server) { server.middlewares.use(rewrite); },
    configurePreviewServer(server) { server.middlewares.use(rewrite); }
  };
}

export default defineConfig({
  plugins: [appRouteRewrite(), ortWasmStatic()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    cors: true,
    watch: {
      ignored: ['**/firmware/**', '**/apk/**', '**/.pio/**', '**/models/**', '**/reports/**']
    }
  },
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        app: resolve(__dirname, 'app.html'),
        spa: resolve(__dirname, 'spa.html')
      },
      output: {
        manualChunks: (id) => {
          if (id.includes('node_modules/three')) return 'vendor-three';
          if (id.includes('node_modules/onnxruntime-web')) return 'vendor-onnx';
          if (id.includes('node_modules/@mediapipe/tasks-vision')) return 'vendor-mediapipe';
          if (id.includes('node_modules/@google/genai')) return 'vendor-genai';
          if (id.includes('node_modules/canvas-confetti')) return 'vendor-confetti';
          return null;
        }
      }
    }
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src')
    }
  },
  optimizeDeps: {
    include: ['@mediapipe/tasks-vision']
  },
  // Vitest chi chay tests/unit + tests/integration; tests/e2e la Playwright, chay rieng bang npx playwright test
  test: {
    exclude: ['tests/e2e/**', '**/node_modules/**', '**/dist/**', '**/cypress/**', '**/.{idea,git,cache,output,temp}/**', '**/{karma,rollup,webpack,vite,vitest,jest,ava,babel,nyc,cypress,tsup,build}.config.*']
  }
});
