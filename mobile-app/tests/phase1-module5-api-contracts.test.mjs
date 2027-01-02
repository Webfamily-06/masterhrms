import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');

function readMobileFile(relPath) {
  return fs.readFileSync(path.join(MOBILE_ROOT, relPath), 'utf8').replace(/\r\n/g, '\n');
}

test('P1-API-010: uploadPersonalFile reads sessionId/fileId, resolves relative uploadUrl against getApiBaseUrl(), and sends real file size', () => {
  const src = readMobileFile('services/hrms-api.ts');
  const start = src.indexOf('async uploadPersonalFile(');
  assert.ok(start !== -1, 'uploadPersonalFile must exist in hrms-api.ts');
  const block = src.slice(start, start + 2200);

  assert.ok(
    block.includes('session.sessionId || session.fileId || session.uploadId || session.id'),
    'uploadPersonalFile must prioritize session.sessionId and session.fileId before legacy uploadId/id'
  );
  assert.ok(
    block.includes('getApiBaseUrl()'),
    'uploadPersonalFile must resolve relative uploadUrl against getApiBaseUrl()'
  );
  assert.ok(
    block.includes('file.sizeBytes') && block.includes('file.size') && block.includes('resolvedBlob.size'),
    'uploadPersonalFile must resolve real file size before falling back'
  );
});

test('P1-API-010: api.ts persists cryptographic Idempotency-Key across 401 refresh retry, exports tryRefreshAuthToken, and injects tenant headers in apiUpload', () => {
  const apiSrc = readMobileFile('services/api.ts');

  assert.ok(
    apiSrc.includes("import * as Crypto from 'expo-crypto'"),
    'api.ts must import expo-crypto for cryptographic Idempotency-Key generation'
  );
  assert.equal(
    apiSrc.includes('Math.random()'),
    false,
    'api.ts must NOT use Math.random() to generate Idempotency-Key'
  );
  assert.ok(
    apiSrc.includes('export async function tryRefreshAuthToken'),
    'api.ts must export tryRefreshAuthToken for authenticated file downloads'
  );

  // Verify 401 retry preserves resolvedIdempotencyKey
  const retryIdx = apiSrc.indexOf('if (response.status === 401');
  assert.ok(retryIdx !== -1, 'apiRequest 401 retry block must exist');
  const retryBlock = apiSrc.slice(retryIdx, retryIdx + 550);
  assert.ok(
    retryBlock.includes("'Idempotency-Key': resolvedIdempotencyKey"),
    '401 refresh-and-retry MUST reuse the exact same resolvedIdempotencyKey'
  );

  // Verify getAuthHeaders (used by apiUpload) injects tenant headers
  const authHeadersIdx = apiSrc.indexOf('export async function getAuthHeaders');
  assert.ok(authHeadersIdx !== -1, 'getAuthHeaders must exist');
  const authHeadersBlock = apiSrc.slice(authHeadersIdx, authHeadersIdx + 1200);
  assert.ok(authHeadersBlock.includes('STORAGE_KEYS.TENANT_INFO'), 'getAuthHeaders must read TENANT_INFO');
  assert.ok(authHeadersBlock.includes("'x-tenant-slug'"), 'getAuthHeaders must inject x-tenant-slug');
  assert.ok(authHeadersBlock.includes("'x-tenant-id'"), 'getAuthHeaders must inject x-tenant-id');
});

test('GAP-M011 & GAP-M012: createMyAssetRequest & createMyDocumentRequest emit canonical backend payload fields', () => {
  const src = readMobileFile('services/hrms-api.ts');

  const docStart = src.indexOf('async createMyDocumentRequest(');
  assert.ok(docStart !== -1);
  const docBlock = src.slice(docStart, docStart + 900);
  assert.ok(docBlock.includes('letterType'), 'createMyDocumentRequest must send letterType');
  assert.ok(docBlock.includes('purpose,'), 'createMyDocumentRequest must send canonical purpose');
  assert.ok(docBlock.includes("'Employee Request'"), 'createMyDocumentRequest must provide safe purpose fallback');

  const assetStart = src.indexOf('async createMyAssetRequest(');
  assert.ok(assetStart !== -1);
  const assetBlock = src.slice(assetStart, assetStart + 1100);
  assert.ok(assetBlock.includes('categoryName,'), 'createMyAssetRequest must send categoryName');
  assert.ok(assetBlock.includes('itemName,'), 'createMyAssetRequest must send itemName');
  assert.ok(assetBlock.includes('purpose,'), 'createMyAssetRequest must send purpose');
  assert.ok(assetBlock.includes('priority,'), 'createMyAssetRequest must send priority');
  assert.ok(assetBlock.includes('urgency:'), 'createMyAssetRequest must retain urgency alias');
});

test('GAP-M013: Suggestion Box categories endpoint, submitMyFeedback categoryId/isAnonymous, EssFeedbackPanel picker & entitlement gate', () => {
  const apiSrc = readMobileFile('services/hrms-api.ts');
  assert.ok(apiSrc.includes('async getSuggestionBoxCategories()'), 'hrms-api must expose getSuggestionBoxCategories');
  assert.ok(apiSrc.includes("'/api/suggestion-box/categories'"), 'getSuggestionBoxCategories must call GET /api/suggestion-box/categories');

  const subIdx = apiSrc.indexOf('async submitMyFeedback(');
  assert.ok(subIdx !== -1);
  const subBlock = apiSrc.slice(subIdx, subIdx + 600);
  assert.ok(subBlock.includes('categoryId: payload.categoryId'), 'submitMyFeedback must send categoryId');
  assert.ok(subBlock.includes('isAnonymous: Boolean(payload.isAnonymous)'), 'submitMyFeedback must send isAnonymous');

  const permsSrc = readMobileFile('utils/permissions.ts');
  assert.ok(permsSrc.includes("feedback: 'suggestion-box'"), 'permissions.ts must gate ESS feedback on suggestion-box add-on');

  const panelSrc = readMobileFile('components/ess/ess-parity-panels.tsx');
  const fbIdx = panelSrc.indexOf('export function EssFeedbackPanel()');
  assert.ok(fbIdx !== -1);
  const fbEnd = panelSrc.indexOf('const styles = StyleSheet.create', fbIdx);
  const fbBlock = panelSrc.slice(fbIdx, fbEnd !== -1 ? fbEnd : undefined);
  assert.ok(fbBlock.includes("isAddonEnabled(user, 'suggestion-box')"), 'EssFeedbackPanel must check suggestion-box entitlement');
  assert.ok(fbBlock.includes('hrmsApi.getSuggestionBoxCategories()'), 'EssFeedbackPanel must fetch suggestion categories');
  assert.ok(fbBlock.includes('categoryId: effectiveCategoryId'), 'EssFeedbackPanel must pass selected categoryId');
  assert.ok(fbBlock.includes('Submit Anonymously'), 'EssFeedbackPanel must provide anonymous toggle');
  assert.ok(fbBlock.includes('minHeight: 44'), 'EssFeedbackPanel interactive controls must meet 44pt tap target');
});

test('GAP-M014: HrPlantOpsPanel collects validated phone & purpose and surfaces inline onError feedback', () => {
  const panelSrc = readMobileFile('components/hr/enterprise-addon-panels.tsx');
  const start = panelSrc.indexOf('export function HrPlantOpsPanel()');
  assert.ok(start !== -1);
  const block = panelSrc.slice(start, start + 4200);

  assert.ok(block.includes('const [phone, setPhone]'), 'HrPlantOpsPanel must manage phone state');
  assert.ok(block.includes('const [purpose, setPurpose]'), 'HrPlantOpsPanel must manage purpose state');
  assert.ok(block.includes('phone: cleanPhone'), 'HrPlantOpsPanel must submit phone to checkinHrVisitor');
  assert.ok(block.includes('purpose: cleanPurpose'), 'HrPlantOpsPanel must submit purpose to checkinHrVisitor');
  assert.ok(block.includes('onError:'), 'HrPlantOpsPanel mutation must handle onError');
  assert.ok(block.includes('checkinError'), 'HrPlantOpsPanel must render inline error banner');
});

test('GAP-M017: bug-report.tsx uses apiUpload, validates 5MB & image MIME, and invalidates my-bug-reports cache', () => {
  const src = readMobileFile('app/sheets/bug-report.tsx');
  assert.ok(src.includes("import { apiUpload } from '@/services/api'"), 'bug-report.tsx must import apiUpload');
  assert.ok(
    src.includes("apiUpload<{ data?: { screenshotUrl?: string }; error?: string }>(\n        '/api/v1/common/bug-reports/upload-screenshot'"),
    'bug-report.tsx must upload screenshots through apiUpload'
  );
  assert.equal(
    src.includes('/api/v1/common/bug-reports/upload-screenshot`,'),
    false,
    'bug-report.tsx must NOT use raw fetch for screenshot multipart upload'
  );
  assert.ok(src.includes('MAX_BUG_SCREENSHOT_BYTES = 5 * 1024 * 1024'), 'bug-report.tsx must enforce 5 MB screenshot limit');
  assert.ok(src.includes('ALLOWED_SCREENSHOT_MIMES'), 'bug-report.tsx must validate screenshot MIME types');
  assert.ok(
    src.includes("queryClient.invalidateQueries({ queryKey: ['my-bug-reports'] })"),
    'bug-report.tsx must invalidate my-bug-reports on successful submission'
  );
});

test('GAP-M018: attachment-picker.ts uses expo-file-system/legacy, MIME allowlist, 10MB guard before base64, and media-library permission', () => {
  const src = readMobileFile('utils/attachment-picker.ts');
  assert.ok(src.includes("from 'expo-file-system/legacy'"), 'attachment-picker must import expo-file-system/legacy');
  assert.equal(src.includes("type: '*/*'"), false, 'DocumentPicker must NOT use unrestricted */* MIME type');
  assert.ok(src.includes('ALLOWED_DOCUMENT_MIME_TYPES'), 'attachment-picker must define safe document MIME allowlist');
  assert.ok(src.includes('MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024'), 'attachment-picker must enforce 10 MB limit');
  assert.ok(
    src.includes('requestMediaLibraryPermissionsAsync()'),
    'attachment-picker must request media-library permission before launchImageLibraryAsync'
  );
  const sizeCheckIdx = src.indexOf('assertSafeAttachment(name, mime, fileSize)');
  const readB64Idx = src.indexOf('FileSystem.readAsStringAsync(');
  assert.ok(
    sizeCheckIdx !== -1 && readB64Idx !== -1 && sizeCheckIdx < readB64Idx,
    '10 MB size & MIME guard MUST run BEFORE FileSystem.readAsStringAsync base64 read'
  );
});

test('GAP-M057: file-download.ts refreshes auth token on 401 and confirm-action.tsx preserves callback on failure', () => {
  const dlSrc = readMobileFile('utils/file-download.ts');
  assert.ok(dlSrc.includes("import { tryRefreshAuthToken } from '@/services/api'"), 'file-download.ts must import tryRefreshAuthToken');
  assert.ok(dlSrc.includes('if (resp.status === 401)'), 'file-download.ts must refresh on 401 for web');
  assert.ok(dlSrc.includes('if (res.status === 401)'), 'file-download.ts must refresh on 401 for native');
  assert.ok(dlSrc.includes('await tryRefreshAuthToken(baseUrl)'), 'file-download.ts must call tryRefreshAuthToken(baseUrl)');

  const confirmSrc = readMobileFile('app/sheets/confirm-action.tsx');
  const awaitIdx = confirmSrc.indexOf('await cb();');
  const clearIdx = confirmSrc.indexOf('setConfirmAction(null);', confirmSrc.indexOf('const handleConfirm'));
  assert.ok(
    awaitIdx !== -1 && clearIdx !== -1 && awaitIdx < clearIdx,
    'confirm-action.tsx MUST await cb() before calling setConfirmAction(null) so failed actions remain retryable'
  );
});
