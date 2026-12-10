import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = resolve(rootDir, 'node_modules/@mediapipe/tasks-vision/wasm');
const destDir = resolve(rootDir, 'public/mediapipe/wasm');

if (!existsSync(srcDir)) {
  console.error(`MediaPipe WASM directory not found at ${srcDir}`);
  process.exit(1);
}

mkdirSync(destDir, { recursive: true });
cpSync(srcDir, destDir, { recursive: true, force: true });
