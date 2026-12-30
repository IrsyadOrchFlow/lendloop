const MAX_REPLAY_WINDOW_SECONDS = 300; // 5 minutes

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i += 1) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

async function computeHmacHex(message: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sigBuffer = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return toHex(sigBuffer);
}

export async function signHmacWebCrypto(
  payload: string,
  secret: string,
  timestampSeconds: string = String(Math.floor(Date.now() / 1000)),
): Promise<{ signature: string; timestamp: string }> {
  const signature = await computeHmacHex(`${timestampSeconds}.${payload}`, secret);
  return { signature, timestamp: timestampSeconds };
}

export async function verifyHmacWebCrypto(params: {
  payload: string;
  signatureHeader: string | null;
  timestampHeader: string | null;
  secret: string;
}): Promise<{ valid: boolean; reason?: string }> {
  const { payload, signatureHeader, timestampHeader, secret } = params;
  if (!secret) {
    return { valid: false, reason: "HMAC_SHARED_SECRET is not configured." };
  }
  if (!signatureHeader || !timestampHeader) {
    return { valid: false, reason: "Missing x-lendloop-signature or x-lendloop-timestamp header." };
  }

  const normalizedSig = signatureHeader.startsWith("sha256=")
    ? signatureHeader.slice("sha256=".length).trim().toLowerCase()
    : signatureHeader.trim().toLowerCase();

  if (!/^[a-f0-9]{64}$/.test(normalizedSig)) {
    return { valid: false, reason: "Malformed signature header." };
  }

  if (!/^\d{9,13}$/.test(timestampHeader.trim())) {
    return { valid: false, reason: "Malformed timestamp header." };
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const tsSeconds = Number(timestampHeader.trim());
  if (Math.abs(nowSeconds - tsSeconds) > MAX_REPLAY_WINDOW_SECONDS) {
    return { valid: false, reason: "Timestamp outside 5-minute replay window." };
  }

  const expected = await computeHmacHex(`${timestampHeader.trim()}.${payload}`, secret);
  if (!timingSafeEqualHex(normalizedSig, expected)) {
    return { valid: false, reason: "Invalid HMAC signature." };
  }

  return { valid: true };
}
