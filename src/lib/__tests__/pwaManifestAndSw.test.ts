import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

test('public/manifest.webmanifest satisfies PWA installability requirements', () => {
  const manifestPath = path.join(ROOT, 'public/manifest.webmanifest');
  const raw = fs.readFileSync(manifestPath, 'utf8');
  const manifest = JSON.parse(raw) as {
    id: string;
    name: string;
    short_name: string;
    start_url: string;
    scope: string;
    display: string;
    theme_color: string;
    background_color: string;
    icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
    shortcuts?: Array<{ name: string; url: string }>;
  };

  assert.equal(manifest.id, '/');
  assert.ok(manifest.name.length > 0);
  assert.ok(manifest.short_name.length > 0 && manifest.short_name.length <= 12);
  assert.ok(manifest.start_url.startsWith('/'));
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.theme_color);
  assert.ok(manifest.background_color);

  const icon192 = manifest.icons.find((i) => i.sizes === '192x192' && i.purpose === 'any');
  const icon512 = manifest.icons.find((i) => i.sizes === '512x512' && i.purpose === 'any');
  const maskable512 = manifest.icons.find((i) => i.sizes === '512x512' && i.purpose === 'maskable');

  assert.ok(icon192, 'Must provide 192x192 any icon');
  assert.ok(icon512, 'Must provide 512x512 any icon');
  assert.ok(maskable512, 'Must provide separate 512x512 maskable icon');

  for (const icon of manifest.icons) {
    assert.notEqual(icon.purpose, 'any maskable', 'Do not combine any and maskable in one entry');
    const filePath = path.join(ROOT, 'public', icon.src.replace(/^\//, ''));
    assert.ok(fs.existsSync(filePath), `Icon file missing: ${icon.src}`);
  }
});

test('src/sw.js includes single manifest injection point and offline caching handlers', () => {
  const swPath = path.join(ROOT, 'src/sw.js');
  const swCode = fs.readFileSync(swPath, 'utf8');

  const matches = swCode.match(/self\.__WB_MANIFEST/g) || [];
  assert.equal(matches.length, 1, 'src/sw.js must contain self.__WB_MANIFEST exactly once');
  assert.ok(swCode.includes("addEventListener('install'"));
  assert.ok(swCode.includes("addEventListener('activate'"));
  assert.ok(swCode.includes("addEventListener('fetch'"));
  assert.ok(swCode.includes('/offline.html'));
  assert.ok(swCode.includes('/api/'));
});
