/**
 * Download VRM humanoid model from working sources
 * Usage: node scripts/data/download-vrm-model.mjs
 */

import https from 'https';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VRM_DIR = path.join(__dirname, '..', '..', 'public', 'models', 'avatar', 'vrm');
const VRM_PATH = path.join(VRM_DIR, 'base.vrm');

// Verified working VRM humanoid model URLs (correct GitHub raw paths)
const VRM_SOURCES = {
  // VRM Consortium - correct raw path
  alicia_github_raw: 'https://raw.githubusercontent.com/vrm-c/vrm-spec/main/examples/alicia_solid.vrm',
  // Three-vrm example - correct path
  alicia_three_github: 'https://raw.githubusercontent.com/pixiv/three-vrm/main/packages/three-vrm/examples/models/AliciaSolid_1_0.vrm',
  // VRM spec - correct branch
  alicia_spec_main: 'https://raw.githubusercontent.com/vrm-c/vrm-spec/main/examples/alicia_solid.vrm',
};

async function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    console.log(`Downloading from ${url}...`);
    const protocol = url.startsWith('https') ? https : http;
    const file = fs.createWriteStream(destPath);
    
    const request = protocol.get(url, (response) => {
      if (response.statusCode === 302 || response.statusCode === 301) {
        const redirectUrl = response.headers.location;
        console.log(`Redirecting to ${redirectUrl}`);
        file.close();
        fs.unlink(destPath, () => {});
        downloadFile(redirectUrl, destPath).then(resolve).catch(reject);
        return;
      }
      
      if (response.statusCode !== 200) {
        reject(new Error(`HTTP ${response.statusCode}: ${response.statusMessage}`));
        return;
      }
      
      const total = parseInt(response.headers['content-length'] || '0', 10);
      let downloaded = 0;
      
      response.on('data', (chunk) => {
        downloaded += chunk.length;
        if (total > 0) {
          const percent = ((downloaded / total) * 100).toFixed(1);
          process.stdout.write(`\rProgress: ${percent}% (${(downloaded / 1024 / 1024).toFixed(1)} MB / ${(total / 1024 / 1024).toFixed(1)} MB)`);
        }
      });
      
      response.pipe(file);
      
      file.on('finish', () => {
        file.close();
        console.log('\nDownload complete');
        resolve();
      });
      
      file.on('error', (err) => {
        fs.unlink(destPath, () => {});
        reject(err);
      });
    }).on('error', reject);
  });
}

async function tryDownloadVRM() {
  for (const [name, url] of Object.entries(VRM_SOURCES)) {
    try {
      console.log(`\nTrying ${name}: ${url}`);
      await downloadFile(url, VRM_PATH);
      console.log(`✅ Downloaded ${name} as VRM`);
      return true;
    } catch (error) {
      console.warn(`❌ ${name} failed: ${error.message}`);
    }
  }
  return false;
}

async function main() {
  try {
    if (!fs.existsSync(VRM_DIR)) {
      fs.mkdirSync(VRM_DIR, { recursive: true });
    }
    
    const success = await tryDownloadVRM();
    
    if (!success) {
      throw new Error('All VRM downloads failed');
    }
    
    const stats = fs.statSync(VRM_PATH);
    const sizeMB = (stats.size / 1024 / 1024).toFixed(2);
    console.log(`\n✅ VRM model ready: ${VRM_PATH} (${sizeMB} MB)`);
    
    if (stats.size > 4 * 1024 * 1024) {
      console.warn('⚠️ Model > 4MB - consider Draco compression for Android');
    }
    
  } catch (error) {
    console.error('❌ Failed:', error.message);
    process.exit(1);
  }
}

main();