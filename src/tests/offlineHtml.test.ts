import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createDemoSeedData } from '../data/demoSeed';
import { injectPreloadIntoHtml } from '../storage/backup';

const OFFLINE_HTML_PATH = path.resolve(
  process.cwd(),
  'public/downloads/ECU_硬件工程工作台_V26_离线单文件.html'
);

test('injectPreloadIntoHtml preserves entire inlined bundle.js and strips proxy iframe script in <head>', () => {
  const baseHtml = fs.readFileSync(OFFLINE_HTML_PATH, 'utf8');
  const seed = createDemoSeedData();

  // Simulate Cloud Run preview proxy injecting _aistudio-iframe.js into <head>
  const withProxyScript = baseHtml.replace(
    '<head>',
    '<head>\n<script src="/_aistudio-iframe.js"></script>\n'
  );

  const embeddedOnce = injectPreloadIntoHtml(withProxyScript, seed);
  assert.ok(
    embeddedOnce.length > baseHtml.length,
    'Embedded HTML must be strictly larger than base HTML (bundle.js must not be truncated)'
  );
  assert.ok(
    !embeddedOnce.includes('_aistudio-iframe.js'),
    'Proxy-injected _aistudio-iframe.js must be stripped from downloaded offline HTML'
  );
  assert.ok(
    embeddedOnce.includes('window.__ECU_V26_PRELOAD__='),
    'Preload payload must be injected'
  );
  assert.ok(
    embeddedOnce.indexOf('window.__ECU_V26_PRELOAD__=') < embeddedOnce.indexOf('</head>'),
    'Preload payload must live inside <head> before </head>'
  );
  assert.ok(
    embeddedOnce.trimEnd().endsWith('</script>\n</body>\n</html>') ||
      embeddedOnce.trimEnd().endsWith('</script>\n</body></html>'),
    'Inlined bundle.js closing </script> and </body></html> must remain completely intact'
  );

  // Re-injecting (e.g. downloading again from an already-embedded HTML) must replace preload cleanly without touching <body>
  const embeddedTwice = injectPreloadIntoHtml(embeddedOnce, seed);
  const headOnly = embeddedTwice.slice(0, embeddedTwice.indexOf('</head>'));
  const preloadCountInHead = headOnly.split('id="ecu-v26-preload"').length - 1;
  assert.equal(
    preloadCountInHead,
    1,
    'Re-embedding must replace existing preload tag in <head> rather than duplicating'
  );
  assert.equal(
    embeddedTwice.slice(embeddedTwice.indexOf('</head>')),
    baseHtml.slice(baseHtml.indexOf('</head>')),
    'Body (including inlined bundle.js) must be byte-for-byte identical to baseHtml'
  );
});
