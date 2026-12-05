import { createHash, generateKeyPairSync, randomBytes, sign, type KeyObject } from "node:crypto";

/**
 * A software WebAuthn authenticator for server tests (ES256, `none` attestation): it answers the options our
 * endpoints return with real attestation / assertion objects that @simplewebauthn/server verifies. Flags,
 * origin, rpID and the signer can be changed per call to build bypass attempts.
 */

const b64url = (bytes: Uint8Array | Buffer) => Buffer.from(bytes).toString("base64url");

// Minimal CBOR encoder: unsigned/negative ints, byte strings, text strings and maps (all the formats need).
function cborHead(major: number, value: number): Buffer {
  if (value < 24) return Buffer.from([(major << 5) | value]);
  if (value < 256) return Buffer.from([(major << 5) | 24, value]);
  if (value < 65536) {
    const b = Buffer.alloc(3);
    b[0] = (major << 5) | 25;
    b.writeUInt16BE(value, 1);
    return b;
  }
  const b = Buffer.alloc(5);
  b[0] = (major << 5) | 26;
  b.writeUInt32BE(value, 1);
  return b;
}
type Cbor = number | string | Uint8Array | Map<Cbor, Cbor>;
function cbor(value: Cbor): Buffer {
  if (typeof value === "number") {
    return value >= 0 ? cborHead(0, value) : cborHead(1, -1 - value);
  }
  if (typeof value === "string") {
    const bytes = Buffer.from(value, "utf8");
    return Buffer.concat([cborHead(3, bytes.length), bytes]);
  }
  if (value instanceof Uint8Array) return Buffer.concat([cborHead(2, value.length), value]);
  const parts: Buffer[] = [cborHead(5, value.size)];
  for (const [k, v] of value) parts.push(cbor(k), cbor(v));
  return Buffer.concat(parts);
}

export type SoftCredential = {
  id: Buffer;
  privateKey: KeyObject;
  counter: number;
};

export type CeremonyOptions = {
  origin: string;
  rpID?: string;
  /** User verification flag (default true). */
  uv?: boolean;
  /** Overrides the challenge in clientDataJSON. */
  challenge?: string;
};

function authData(rpID: string, flags: number, counter: number, attested?: Buffer): Buffer {
  const count = Buffer.alloc(4);
  count.writeUInt32BE(counter);
  return Buffer.concat([
    createHash("sha256").update(rpID).digest(),
    Buffer.from([flags]),
    count,
    ...(attested ? [attested] : []),
  ]);
}

export function newSoftCredential(): SoftCredential {
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  return { id: randomBytes(32), privateKey, counter: 0 };
}

/** A registration response for `options` (from POST /api/admin/security/passkeys/options). */
export function attest(
  cred: SoftCredential,
  options: { challenge: string; rp: { id?: string } },
  { origin, rpID = options.rp.id ?? "localhost", uv = true, challenge }: CeremonyOptions,
) {
  const jwk = cred.privateKey.export({ format: "jwk" });
  const cose = new Map<Cbor, Cbor>([
    [1, 2],
    [3, -7],
    [-1, 1],
    [-2, Buffer.from(jwk.x!, "base64url")],
    [-3, Buffer.from(jwk.y!, "base64url")],
  ]);
  const idLen = Buffer.alloc(2);
  idLen.writeUInt16BE(cred.id.length);
  const attested = Buffer.concat([Buffer.alloc(16), idLen, cred.id, cbor(cose)]);
  const flags = 0x01 | (uv ? 0x04 : 0) | 0x40;
  const data = authData(rpID, flags, cred.counter, attested);
  const clientDataJSON = Buffer.from(
    JSON.stringify({ type: "webauthn.create", challenge: challenge ?? options.challenge, origin }),
  );
  const attestationObject = cbor(
    new Map<Cbor, Cbor>([
      ["fmt", "none"],
      ["attStmt", new Map()],
      ["authData", data],
    ]),
  );
  return {
    id: b64url(cred.id),
    rawId: b64url(cred.id),
    type: "public-key" as const,
    response: {
      clientDataJSON: b64url(clientDataJSON),
      attestationObject: b64url(attestationObject),
      transports: ["internal"],
    },
    clientExtensionResults: {},
  };
}

/** An assertion for `options` (from POST /api/auth/two-factor/passkey/options), signed by `cred`. */
export function assertion(
  cred: SoftCredential,
  options: { challenge: string; rpId?: string },
  { origin, rpID = options.rpId ?? "localhost", uv = true, challenge }: CeremonyOptions,
  signer: KeyObject = cred.privateKey,
) {
  cred.counter += 1;
  const data = authData(rpID, 0x01 | (uv ? 0x04 : 0), cred.counter);
  const clientDataJSON = Buffer.from(
    JSON.stringify({ type: "webauthn.get", challenge: challenge ?? options.challenge, origin }),
  );
  const signature = sign(
    "sha256",
    Buffer.concat([data, createHash("sha256").update(clientDataJSON).digest()]),
    signer,
  );
  return {
    id: b64url(cred.id),
    rawId: b64url(cred.id),
    type: "public-key" as const,
    response: {
      clientDataJSON: b64url(clientDataJSON),
      authenticatorData: b64url(data),
      signature: b64url(signature),
    },
    clientExtensionResults: {},
  };
}
