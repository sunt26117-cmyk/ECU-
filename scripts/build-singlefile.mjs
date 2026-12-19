import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { build } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const tempOutDir = path.resolve(rootDir, 'dist-singlefile');
const targetDir = path.resolve(rootDir, 'public/downloads');
const targetFile = path.resolve(targetDir, 'ECU_硬件工程工作台_V26_离线单文件.html');

async function buildSingleFile() {
  fs.rmSync(tempOutDir, { recursive: true, force: true });

  await build({
    root: rootDir,
    configFile: false,
    base: './',
    publicDir: false,
    plugins: [react(), tailwindcss()],
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': rootDir,
      },
    },
    build: {
      outDir: tempOutDir,
      emptyOutDir: true,
      cssCodeSplit: false,
      assetsInlineLimit: 100000000,
      rollupOptions: {
        output: {
          format: 'iife',
          inlineDynamicImports: true,
          entryFileNames: 'bundle.js',
          assetFileNames: 'bundle.[ext]',
        },
      },
    },
  });

  const htmlPath = path.join(tempOutDir, 'index.html');
  const jsPath = path.join(tempOutDir, 'bundle.js');
  const cssPath = path.join(tempOutDir, 'bundle.css');

  if (!fs.existsSync(htmlPath) || !fs.existsSync(jsPath)) {
    throw new Error('Single-file build did not produce index.html and bundle.js');
  }

  let html = fs.readFileSync(htmlPath, 'utf8');
  const jsCode = fs.readFileSync(jsPath, 'utf8');
  const cssCode = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, 'utf8') : '';

  // Remove external stylesheet link and module script tag emitted by Vite
  html = html.replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*>\s*/gi, '');
  html = html.replace(/<script\b[^>]*src=["'][^"']*bundle\.js["'][^>]*><\/script>\s*/gi, '');

  // Inline CSS into <head>
  if (cssCode) {
    html = html.replace('</head>', () => `<style>\n${cssCode}\n</style>\n</head>`);
  }

  // Inline classic IIFE script at the end of <body> so file:// double-click works everywhere
  const safeJs = jsCode.replace(/<\/script/gi, '<\\/script');
  html = html.replace('</body>', () => `<script>\n${safeJs}\n</script>\n</body>`);

  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(targetFile, html, 'utf8');
  fs.rmSync(tempOutDir, { recursive: true, force: true });

  const kb = (fs.statSync(targetFile).size / 1024).toFixed(1);
  console.log(`Built standalone offline single-file HTML: ${targetFile} (${kb} KB)`);
}

buildSingleFile().catch((err) => {
  console.error(err);
  process.exit(1);
});
