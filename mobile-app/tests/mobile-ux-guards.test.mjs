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
    const rel = path.relative(MOBILE_ROOT, file).replace(/\\/g, '/');
    // Bklit Skia data-visualization chart engine uses Skia shader fills inside components/charts/
    if (rel.startsWith('components/charts/')) continue;
    const src = fs.readFileSync(file, 'utf8');
    if (src.includes('LinearGradient') || src.includes('RadialGradient')) {
      gradientHits.push(rel);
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
    const rel = path.relative(MOBILE_ROOT, file).replace(/\\/g, '/');
    if (rel === 'components/charts/live-line.tsx') continue;
    const src = fs.readFileSync(file, 'utf8');
    if (src.includes('withRepeat(')) {
      repeatHits.push(rel);
    }
  }
  assert.deepEqual(repeatHits, ['components/ui/skeletons.tsx']);

  const skeletonSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'components/ui/skeletons.tsx'), 'utf8');
  assert.equal(skeletonSrc.includes('useReducedMotion'), true);
});

test('Native iOS HIG #1-#4 + PEEK 5-tab Sunlit White iOS 26 Liquid Glass capsule architecture', () => {
  const tabsSrc = fs.readFileSync(
    path.join(MOBILE_ROOT, 'components/navigation/workspace-tabs.ts'),
    'utf8'
  );
  const empBlock = tabsSrc.match(/export const EMPLOYEE_TABS[\s\S]*?\] as const;/)?.[0] || '';
  const hrBlock = tabsSrc.match(/export const HR_TABS[\s\S]*?\] as const;/)?.[0] || '';
  const empCount = (empBlock.match(/href:\s*'\/\(tabs\)\//g) || []).length;
  const hrCount = (hrBlock.match(/href:\s*'\/\(tabs\)\//g) || []).length;
  assert.equal(empCount, 5, 'EMPLOYEE_TABS must define the 5 focused Phase 3 capsule tabs (Home, Time, Pay, Copilot, More)');
  assert.equal(hrCount, 5, 'HR_TABS must define the 5 focused Phase 3 capsule tabs (Home, Time, Pay, Copilot, More)');
  assert.equal(tabsSrc.includes("name: 'pay'"), true);
  assert.equal(tabsSrc.includes("name: 'copilot'"), true);
  assert.equal(tabsSrc.includes('orderTabsByCustomOrder'), true);

  const tabLayoutSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'app/(tabs)/_layout.tsx'), 'utf8');
  assert.equal(tabLayoutSrc.includes('useSafeAreaInsets'), true);
  assert.equal(tabLayoutSrc.includes('name="pay"'), true);
  assert.equal(tabLayoutSrc.includes('name="copilot"'), true);
  assert.equal(tabLayoutSrc.includes('name="saved"'), true);
  assert.equal(tabLayoutSrc.includes('name="requests" options={{ href: null'), true);
  assert.equal(tabLayoutSrc.includes('name="apps" options={{ href: null'), true);
  assert.equal(tabLayoutSrc.includes('name="search" options={{ href: null'), true);
  assert.equal(tabLayoutSrc.includes('name="saved" options={{ href: null'), true);

  // Strict reportee privacy guard: 1:1 mobile ESS view must never render managerPrivateNotes
  const oneOnOneSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'app/one-on-ones.tsx'), 'utf8');
  assert.equal(oneOnOneSrc.includes('managerPrivateNotes'), false);

  const dockSrc = fs.readFileSync(
    path.join(MOBILE_ROOT, 'components/ui/floating-status-dock.tsx'),
    'utf8'
  );
  assert.equal(dockSrc.includes('useSafeAreaInsets'), true);

  const tabBarSrc = fs.readFileSync(
    path.join(MOBILE_ROOT, 'components/navigation/liquid-glass-tab-bar.tsx'),
    'utf8'
  );
  assert.equal(tabBarSrc.includes('PEEK_LENS_SPRING'), true);
  assert.equal(tabBarSrc.includes('computeLensSquashStretch'), true);
  assert.equal(tabBarSrc.includes('inbox-parked-draft-badge'), true);
  assert.equal(tabBarSrc.includes('liquid-split-pill'), true);

  const tokensSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'theme/tokens.ts'), 'utf8');
  assert.equal(tokensSrc.includes("bgCanvas: '#FAF8F4'"), true);
  assert.equal(tokensSrc.includes("textPrimary: '#171512'"), true);
  assert.equal(tokensSrc.includes("cobalt: '#007AFF'"), true);

  const layoutSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'app/_layout.tsx'), 'utf8');
  assert.equal(layoutSrc.includes('<PeekGestureOverlay />'), true);
  assert.equal(layoutSrc.includes('0.945'), true);
});

test('Native iOS HIG #7, #10, #11: zero raw UI icon emojis, zero nested AppCard wrappers, concentric radius formula', () => {
  const files = [
    ...walkTsFiles(path.join(MOBILE_ROOT, 'app')),
    ...walkTsFiles(path.join(MOBILE_ROOT, 'components')),
  ];

  // Raw UI icon emojis banned outside chat reaction pickers
  const reactionAllowlist = new Set([
    'app/chat/attachment-viewer.tsx',
    'components/chat/message-context-sheets.tsx',
  ]);
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const emojiViolations = [];
  const nestedCardViolations = [];

  for (const file of files) {
    const rel = path.relative(MOBILE_ROOT, file).replace(/\\/g, '/');
    const src = fs.readFileSync(file, 'utf8');

    if (!reactionAllowlist.has(rel) && emojiRe.test(src)) {
      emojiViolations.push(rel);
    }

    const tokens = src.match(/<\/?AppCard\b[^>]*>/g) || [];
    let depth = 0;
    let maxDepth = 0;
    for (const tok of tokens) {
      if (tok.startsWith('</')) depth = Math.max(0, depth - 1);
      else if (!tok.endsWith('/>')) {
        depth += 1;
        maxDepth = Math.max(maxDepth, depth);
      }
    }
    if (maxDepth > 1) nestedCardViolations.push(rel);
  }

  assert.deepEqual(emojiViolations, []);
  assert.deepEqual(nestedCardViolations, []);

  const tokensSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'theme/tokens.ts'), 'utf8');
  assert.equal(tokensSrc.includes('export function concentricRadius('), true);
  assert.equal(tokensSrc.includes('Math.max(6, Math.round(outerRadius - padding))'), true);
});

test('Native iOS HIG #9, #16, #18, #19, #20: 44pt targets, 3D recessed sheets, in-place emerald morph, zero blocking Alert modals, Live Activity capsule', () => {
  const segSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'components/ui/segmented-control.tsx'), 'utf8');
  assert.equal(segSrc.includes('minHeight: 44'), true);

  const motionSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'components/ui/motion-primitives.tsx'), 'utf8');
  assert.equal(motionSrc.includes('minHeight: 44'), true);

  const sheetSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'components/ui/bottom-sheet-frame.tsx'), 'utf8');
  assert.equal(sheetSrc.includes('useSpatialSheetStore'), true);
  assert.equal(sheetSrc.includes('useSafeAreaInsets'), true);

  const layoutSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'app/_layout.tsx'), 'utf8');
  assert.equal(layoutSrc.includes('useSpatialSheetStore'), true);
  assert.equal(layoutSrc.includes('<FloatingStatusDock />'), true);

  const slideSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'components/ui/slide-to-punch.tsx'), 'utf8');
  assert.equal(slideSrc.includes('Processing Punch...'), false);
  assert.equal(slideSrc.includes('concentricRadius('), true);
  assert.equal(slideSrc.includes('emeraldMorph'), true);

  const islandSrc = fs.readFileSync(
    path.join(MOBILE_ROOT, 'components/dynamic-island/DynamicIslandHost.tsx'),
    'utf8'
  );
  assert.equal(islandSrc.includes('dynamic-island-live-capsule'), true);
  assert.equal(islandSrc.includes('useSafeAreaInsets'), true);

  // Zero blocking Alert.alert popups outside the Wave-6 test-guarded disconnect confirm
  const files = [
    ...walkTsFiles(path.join(MOBILE_ROOT, 'app')),
    ...walkTsFiles(path.join(MOBILE_ROOT, 'components')),
  ];
  const alertViolations = [];
  for (const file of files) {
    const rel = path.relative(MOBILE_ROOT, file).replace(/\\/g, '/');
    if (rel === 'components/calendar/external-calendar-sync-sheet.tsx') continue;
    const src = fs.readFileSync(file, 'utf8');
    if (src.includes('Alert.alert(')) alertViolations.push(rel);
  }
  assert.deepEqual(alertViolations, []);
});

test('Designing For Attention 7-Principle Guard: 0.7s ease-out, tighter headings, 4 font sizes, single Emerald accent, unified LayoutGrid', () => {
  const tokensSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'theme/tokens.ts'), 'utf8');
  assert.equal(tokensSrc.includes('revealDuration: 700'), true);
  assert.equal(tokensSrc.includes('easeOutBezier: [0.16, 1, 0.3, 1]'), true);
  assert.equal(tokensSrc.includes('letterSpacing: -0.98'), true);
  assert.equal(tokensSrc.includes("brandPrimary: '#059669'"), true);
  assert.equal(tokensSrc.includes('export const LayoutGrid ='), true);

  // Extract all Typography fontSize values and assert strictly 4 unique sizes (28, 20, 16, 13)
  const typoBlock = tokensSrc.match(/export const Typography = \{[\s\S]*?\} as const/)?.[0] || '';
  const uniqueSizes = new Set(
    Array.from(typoBlock.matchAll(/fontSize:\s*(\d+)/g)).map((m) => Number(m[1]))
  );
  assert.equal(uniqueSizes.size, 4, `Expected strictly 4 font sizes, found: ${Array.from(uniqueSizes).join(', ')}`);
});

test('Wave M-0 react-native-skills performance & Indian statutory guards: 0 RN Image, 0 FlatList, 0 TouchableOpacity, 0 US payroll terms, theme-aware AppInput v2', () => {
  const files = [
    ...walkTsFiles(path.join(MOBILE_ROOT, 'app')),
    ...walkTsFiles(path.join(MOBILE_ROOT, 'components')),
  ];

  const rnImageViolations = [];
  const flatListViolations = [];
  const touchableOpacityViolations = [];
  const usPayrollViolations = [];

  const rnImageRe = /import\s+\{[^}]*\bImage\b[^}]*\}\s+from\s+['"]react-native['"]/;
  const usPayrollRe = /\b(401\(k\)|W-2|FICA)\b/;

  for (const file of files) {
    const rel = path.relative(MOBILE_ROOT, file).replace(/\\/g, '/');
    const src = fs.readFileSync(file, 'utf8');

    if (rnImageRe.test(src)) rnImageViolations.push(rel);
    if (src.includes('<FlatList')) flatListViolations.push(rel);
    if (src.includes('<TouchableOpacity')) touchableOpacityViolations.push(rel);
    if (
      rel !== 'components/payroll-ui/CurrencyFormat.ts' &&
      (rel.includes('pay') || rel.includes('ess/') || rel.includes('finance')) &&
      usPayrollRe.test(src)
    ) {
      usPayrollViolations.push(rel);
    }
  }

  assert.deepEqual(rnImageViolations, [], 'All images must use expo-image (ui-expo-image)');
  assert.deepEqual(flatListViolations, [], 'All virtualized lists must use @shopify/flash-list (list-performance-virtualize)');
  assert.deepEqual(touchableOpacityViolations, [], 'All pressables must use Pressable / SpringPressable (ui-pressable)');
  assert.deepEqual(usPayrollViolations, [], 'ESS/Payroll screens must use Indian statutory terms, never US 401(k)/W-2/FICA');

  const appInputSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'components/ui/app-input.tsx'), 'utf8');
  assert.equal(appInputSrc.includes('useAppTheme'), true);
  assert.equal(appInputSrc.includes('useReducedMotion'), true);
  assert.equal(appInputSrc.includes('minHeight: 48'), true);
  assert.equal(appInputSrc.includes('fontSize: 16'), true);

  const tokensSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'theme/tokens.ts'), 'utf8');
  assert.equal(tokensSrc.includes("bgAiSoft: '#F3F0FF'"), true);
  assert.equal(tokensSrc.includes("aiAccent: '#6D28D9'"), true);
  assert.equal(tokensSrc.includes("aiAccent: '#A78BFA'"), true);
});
