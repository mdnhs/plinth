import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { StorageDriver, StorageTestResult } from "./driver";

export type R2Config = {
  accountId: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl: string;
  /** Presigned URL lifetime in seconds. */
  expiresIn?: number;
  /** Injected in tests. */
  client?: Pick<S3Client, "send">;
};

/**
 * Maps an SDK error to a test failure reason from its status and name only (messages could echo input).
 * Any status or error not listed (500s, timeouts, DNS, resets) is reported as "network": the bucket could not be reached.
 */
export function mapR2Error(error: unknown): "bad_credentials" | "bucket_not_found" | "network" {
  const e = error as { name?: string; code?: string; $metadata?: { httpStatusCode?: number }; cause?: { code?: string } };
  const status = e?.$metadata?.httpStatusCode;
  const name = e?.name ?? "";
  if (status === 404 || name === "NotFound" || name === "NoSuchBucket") return "bucket_not_found";
  if (
    status === 401 ||
    status === 403 ||
    ["InvalidAccessKeyId", "SignatureDoesNotMatch", "AccessDenied", "Forbidden", "CredentialsProviderError"].includes(name)
  )
    return "bad_credentials";
  return "network";
}

export function createR2Driver(config: R2Config): StorageDriver {
  const client =
    config.client ??
    new S3Client({
      region: "auto",
      // AWS SDK v3 behaviour (not in the Cloudflare docs; asserted by the unit test): presigned PUTs must not carry a
      // checksum of the empty signing-time body.
      maxAttempts: 2,
      // Bounded waits so test() and uploads never hang on a dead network.
      requestHandler: { connectionTimeout: 5000, requestTimeout: 10_000 },
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    });
  const Bucket = config.bucket;
  const base = config.publicBaseUrl.replace(/\/+$/, "");
  return {
    async presignPut({ key, contentType, maxBytes }) {
      // R2 presigned URLs cannot enforce a maximum size, so the declared size is signed as the exact Content-Length.
      const command = new PutObjectCommand({ Bucket, Key: key, ContentType: contentType, ContentLength: maxBytes });
      const url = await getSignedUrl(client as S3Client, command, {
        expiresIn: config.expiresIn ?? 600,
        signableHeaders: new Set(["content-type", "content-length"]),
      });
      return { url, headers: { "Content-Type": contentType } };
    },
    async get(key) {
      try {
        const res = await client.send(new GetObjectCommand({ Bucket, Key: key }));
        const body = await res.Body?.transformToByteArray();
        return body ? { body, contentType: res.ContentType ?? "application/octet-stream" } : null;
      } catch (error) {
        if ((error as { name?: string }).name === "NoSuchKey") return null;
        throw error;
      }
    },
    async put(key, body, contentType) {
      await client.send(new PutObjectCommand({ Bucket, Key: key, Body: body, ContentType: contentType }));
    },
    async delete(key) {
      await client.send(new DeleteObjectCommand({ Bucket, Key: key }));
    },
    publicUrl: (key) => `${base}/${key.split("/").map(encodeURIComponent).join("/")}`,
    async test(): Promise<StorageTestResult> {
      try {
        await client.send(new HeadBucketCommand({ Bucket }));
        return { ok: true };
      } catch (error) {
        return { ok: false, reason: mapR2Error(error) };
      }
    },
  };
}
