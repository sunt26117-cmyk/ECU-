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
const targetHtmlFile = path.resolve(targetDir, 'ECU_硬件工程工作台_V26_离线单文件.html');
const targetTemplateFile = path.resolve(targetDir, 'ecu-v26-offline-bundle.txt');

async function buildSingleFile() {
  process.env.NODE_ENV = 'production';
  fs.rmSync(tempOutDir, { recursive: true, force: true });

  await build({
    root: rootDir,
    mode: 'production',
    configFile: false,
    base: './',
    publicDir: false,
    define: {
      'process.env.NODE_ENV': '"production"',
    },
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

  if (!html.includes('id="root"') || !html.includes('</script>\n</body>')) {
    throw new Error('Single-file HTML post-check failed');
  }

  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(targetHtmlFile, html, 'utf8');
  fs.writeFileSync(targetTemplateFile, html, 'utf8');
  fs.rmSync(tempOutDir, { recursive: true, force: true });

  const kb = (fs.statSync(targetHtmlFile).size / 1024).toFixed(1);
  console.log(`Built standalone offline single-file HTML: ${targetHtmlFile} (${kb} KB)`);
  console.log(`Built proxy-safe offline template: ${targetTemplateFile} (${kb} KB)`);
}

buildSingleFile().catch((err) => {
  console.error(err);
  process.exit(1);
});
