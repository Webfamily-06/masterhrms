import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOBILE_LANGUAGE_REGISTRY,
  auditMobileLocaleParity,
  translateMobile,
  resolveMobileLocale,
} from '../utils/i18n.ts';
import { SUPPORTED_SIX_LANGUAGES } from './helpers/mobile-test-fixtures.mjs';

test('CB-5 Mobile Localization: supports all 6 languages (en, ta, hi, ml, te, kn) with 100% key parity', () => {
  const registeredCodes = MOBILE_LANGUAGE_REGISTRY.map((l) => l.code);
  assert.deepEqual(registeredCodes, SUPPORTED_SIX_LANGUAGES);

  const audit = auditMobileLocaleParity();
  assert.equal(audit.allAtFullParity, true);
  assert.ok(audit.canonicalKeyCount >= 30, `Expected >= 30 keys, got ${audit.canonicalKeyCount}`);

  for (const entry of audit.locales) {
    assert.deepEqual(entry.missingKeys, [], `Missing keys in ${entry.code}`);
    assert.equal(entry.coveragePct, 100, `Coverage < 100% for ${entry.code}`);
  }
});

test('CB-5 Mobile Localization: resolves BCP-47 tags, switches languages cleanly, and falls back to English safely', () => {
  for (const code of SUPPORTED_SIX_LANGUAGES) {
    assert.equal(resolveMobileLocale(code), code);
  }
  assert.equal(resolveMobileLocale('fr'), 'en');

  assert.equal(resolveMobileLocale('ta-IN'), 'ta');
  assert.equal(resolveMobileLocale('hi_IN'), 'hi');
  assert.equal(resolveMobileLocale('ml-IN'), 'ml');
  assert.equal(resolveMobileLocale('te-IN'), 'te');
  assert.equal(resolveMobileLocale('kn_IN'), 'kn');
  assert.equal(resolveMobileLocale('de-DE'), 'en');
  assert.equal(resolveMobileLocale(undefined), 'en');

  // Verify real native-script translations across all 6 languages
  const expectedHome = {
    en: 'Home',
    ta: 'முகப்பு',
    hi: 'होम',
    ml: 'ഹോം',
    te: 'హోమ్',
    kn: 'ಮುಖಪುಟ',
  };
  for (const [code, expected] of Object.entries(expectedHome)) {
    assert.equal(translateMobile(code, 'tabs.home'), expected);
  }

  // Unknown key falls back cleanly without throwing
  assert.equal(translateMobile('ta', 'nonexistent.mobile.key', 'Fallback Label'), 'Fallback Label');
  assert.equal(translateMobile('xx', 'tabs.pay'), 'Pay');
});
