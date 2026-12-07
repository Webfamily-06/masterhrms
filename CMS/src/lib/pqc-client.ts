'use client';

import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';

export interface PqcHandshakeInfo {
  protocol: string;
  kem: string;
  sig: string;
  kdf: string;
  cipher: string;
  keyId: string;
  kemPublicKeyB64: string;
  dsaPublicKeyB64: string;
  maxSkewSeconds: number;
  issuedAt: string;
}

export interface PqcAuthEnvelopePayload {
  v: 1;
  alg: 'ML-KEM-768-AES-256-GCM';
  keyId: string;
  encapsulatedKeyB64: string;
  ivB64: string;
  ciphertextB64: string;
  authTagB64: string;
  issuedAt: number;
  nonce: string;
}

export interface PqcProofMetadata {
  alg: string;
  keyId: string;
  signatureB64u: string;
  tokenDigest: string;
  sigHash: string;
}

let cachedHandshake: { info: PqcHandshakeInfo; fetchedAt: number } | null = null;
const HANDSHAKE_CACHE_TTL_MS = 5 * 60 * 1000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(view: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy.buffer;
}

export function clearPqcHandshakeCache(): void {
  cachedHandshake = null;
}

export async function fetchPqcHandshake(forceRefresh = false): Promise<PqcHandshakeInfo | null> {
  if (typeof window === 'undefined') return null;

  if (
    !forceRefresh &&
    cachedHandshake &&
    Date.now() - cachedHandshake.fetchedAt < HANDSHAKE_CACHE_TTL_MS
  ) {
    return cachedHandshake.info;
  }

  try {
    const res = await fetch('/api/auth/pqc/handshake', {
      method: 'GET',
      cache: 'no-store',
    });
    if (res.ok) {
      const info = (await res.json()) as PqcHandshakeInfo;
      if (info?.kemPublicKeyB64 && info?.keyId) {
        cachedHandshake = { info, fetchedAt: Date.now() };
        return info;
      }
    }
  } catch {
    // Fallback to direct API URL if configured
  }

  const publicApiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (publicApiUrl) {
    try {
      const cleanBase = publicApiUrl.trim().replace(/\/+$/, '');
      const url = cleanBase.endsWith('/api')
        ? `${cleanBase}/auth/pqc/handshake`
        : `${cleanBase}/api/auth/pqc/handshake`;
      const res = await fetch(url, { method: 'GET', cache: 'no-store' });
      if (res.ok) {
        const info = (await res.json()) as PqcHandshakeInfo;
        if (info?.kemPublicKeyB64 && info?.keyId) {
          cachedHandshake = { info, fetchedAt: Date.now() };
          return info;
        }
      }
    } catch {
      // Non-fatal fallback
    }
  }

  return null;
}

/**
 * Encapsulates sensitive login/signup/2FA credentials inside an ML-KEM-768 + AES-256-GCM
 * post-quantum envelope before transmitting over HTTPS.
 */
export async function sealPqcAuthPayload<T extends Record<string, unknown>>(
  payload: T
): Promise<{
  pqcEnvelope: PqcAuthEnvelopePayload | null;
  handshake: PqcHandshakeInfo | null;
}> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    return { pqcEnvelope: null, handshake: null };
  }

  const handshake = await fetchPqcHandshake();
  if (!handshake) {
    return { pqcEnvelope: null, handshake: null };
  }

  try {
    const kemPublicKey = base64ToBytes(handshake.kemPublicKeyB64);
    const { cipherText, sharedSecret } = ml_kem768.encapsulate(kemPublicKey);

    const encoder = new TextEncoder();
    const hkdfKey = await window.crypto.subtle.importKey(
      'raw',
      toArrayBuffer(sharedSecret),
      'HKDF',
      false,
      ['deriveKey']
    );

    const aesKey = await window.crypto.subtle.deriveKey(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: toArrayBuffer(cipherText),
        info: toArrayBuffer(encoder.encode(`masterhrms-pqc-aes256gcm:${handshake.keyId}`)),
      },
      hkdfKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt']
    );

    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const plaintext = encoder.encode(JSON.stringify(payload));
    const encryptedBuf = await window.crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: toArrayBuffer(iv),
        additionalData: toArrayBuffer(encoder.encode(`masterhrms-pqc-v1:${handshake.keyId}`)),
        tagLength: 128,
      },
      aesKey,
      toArrayBuffer(plaintext)
    );

    const encryptedBytes = new Uint8Array(encryptedBuf);
    const ciphertextBytes = encryptedBytes.subarray(0, encryptedBytes.length - 16);
    const authTagBytes = encryptedBytes.subarray(encryptedBytes.length - 16);
    const nonceBytes = window.crypto.getRandomValues(new Uint8Array(12));

    return {
      handshake,
      pqcEnvelope: {
        v: 1,
        alg: 'ML-KEM-768-AES-256-GCM',
        keyId: handshake.keyId,
        encapsulatedKeyB64: bytesToBase64(cipherText),
        ivB64: bytesToBase64(iv),
        ciphertextB64: bytesToBase64(ciphertextBytes),
        authTagB64: bytesToBase64(authTagBytes),
        issuedAt: Date.now(),
        nonce: bytesToBase64(nonceBytes),
      },
    };
  } catch {
    clearPqcHandshakeCache();
    return { pqcEnvelope: null, handshake };
  }
}
