import crypto from 'node:crypto';

export const SIGNATURE_HEADER = 'x-lendloop-signature';
export const TIMESTAMP_HEADER = 'x-lendloop-timestamp';
export const MAX_REPLAY_WINDOW_SECONDS = 300; // 5 minutes

/**
 * Computes an HMAC-SHA256 hex digest over `<timestamp>.<payload>`.
 * Binding the timestamp into the signed message prevents replay attacks.
 */
export function signHmacPayload(
  payload: string,
  secret: string,
  timestampSeconds: string = String(Math.floor(Date.now() / 1000)),
): { signature: string; timestamp: string } {
  const signingInput = `${timestampSeconds}.${payload}`;
  const signature = crypto
    .createHmac('sha256', secret)
    .update(signingInput, 'utf8')
    .digest('hex');

  return { signature, timestamp: timestampSeconds };
}

/**
 * Verifies an incoming `x-lendloop-signature` header using constant-time comparison.
 * Supports both timestamp-bound signatures (`<timestamp>.<payload>`) and legacy raw-body signatures
 * when timestamp is omitted in non-replay-checked checks, while requiring valid hex length.
 */
export function verifyHmacSignature(options: {
  payload: string;
  signatureHeader: string | undefined;
  timestampHeader?: string | undefined;
  secret: string;
  nowSeconds?: number;
  requireTimestamp?: boolean;
}): { valid: boolean; reason?: string } {
  const {
    payload,
    signatureHeader,
    timestampHeader,
    secret,
    nowSeconds = Math.floor(Date.now() / 1000),
    requireTimestamp = true,
  } = options;

  if (!secret) {
    return { valid: false, reason: 'HMAC secret is not configured.' };
  }

  if (!signatureHeader || typeof signatureHeader !== 'string') {
    return { valid: false, reason: 'Missing x-lendloop-signature header.' };
  }

  const normalizedSig = signatureHeader.startsWith('sha256=')
    ? signatureHeader.slice('sha256='.length).trim().toLowerCase()
    : signatureHeader.trim().toLowerCase();

  if (!/^[a-f0-9]{64}$/.test(normalizedSig)) {
    return { valid: false, reason: 'Malformed signature format.' };
  }

  let signingInput = payload;
  if (requireTimestamp) {
    if (!timestampHeader || !/^\d{9,13}$/.test(timestampHeader.trim())) {
      return { valid: false, reason: 'Missing or malformed x-lendloop-timestamp header.' };
    }
    const tsNum = Number(timestampHeader.trim());
    if (Math.abs(nowSeconds - tsNum) > MAX_REPLAY_WINDOW_SECONDS) {
      return { valid: false, reason: 'Signature timestamp outside allowed replay window.' };
    }
    signingInput = `${timestampHeader.trim()}.${payload}`;
  } else if (timestampHeader) {
    signingInput = `${timestampHeader.trim()}.${payload}`;
  }

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(signingInput, 'utf8')
    .digest('hex');

  const actualBuf = Buffer.from(normalizedSig, 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');

  if (actualBuf.length !== expectedBuf.length) {
    return { valid: false, reason: 'Signature length mismatch.' };
  }

  const matches = crypto.timingSafeEqual(actualBuf, expectedBuf);
  return matches ? { valid: true } : { valid: false, reason: 'Invalid HMAC signature.' };
}
