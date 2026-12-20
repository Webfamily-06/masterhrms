import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');

function walkTsFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkTsFiles(full));
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      results.push(full);
    }
  }
  return results;
}

test('UX Law #5 guard: app/ and components/ have 0 decorative LinearGradient/RadialGradient usages', () => {
  const files = [
    ...walkTsFiles(path.join(MOBILE_ROOT, 'app')),
    ...walkTsFiles(path.join(MOBILE_ROOT, 'components')),
  ];
  const gradientHits = [];
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    if (src.includes('LinearGradient') || src.includes('RadialGradient')) {
      gradientHits.push(path.relative(MOBILE_ROOT, file));
    }
  }
  assert.deepEqual(gradientHits, []);
});

test('UX Law #5 guard: only reduced-motion-gated SkeletonBox uses infinite withRepeat', () => {
  const files = [
    ...walkTsFiles(path.join(MOBILE_ROOT, 'app')),
    ...walkTsFiles(path.join(MOBILE_ROOT, 'components')),
  ];
  const repeatHits = [];
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    if (src.includes('withRepeat(')) {
      repeatHits.push(path.relative(MOBILE_ROOT, file));
    }
  }
  assert.deepEqual(repeatHits, ['components/ui/skeletons.tsx']);

  const skeletonSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'components/ui/skeletons.tsx'), 'utf8');
  assert.equal(skeletonSrc.includes('useReducedMotion'), true);
});
