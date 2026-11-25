# Storage driver (R2): spec

Feature code `MED` (driver part only). Source: design spec 8b. Upload UI, sharp variants, the `next/image` loader and the Storage settings screen come with the media slice and Phase 3.

**Status: in progress**

- **MED-001** `StorageDriver` interface: `presignPut({ key, contentType, maxBytes }) -> { url, headers }`, `get(key)`, `put(key, body, contentType)`, `delete(key)`, `publicUrl(key)`, `test()`.
- **MED-002** `getStorage()` builds the R2 driver from settings plus the decrypted secret access key; when anything is missing it throws `StorageNotConfiguredError` and API routes turn it into 409 `storage_not_configured` with a clear message; nothing is written.
- **MED-003** Wrong credentials make `test()` return `{ ok: false, reason }` with a human-readable reason (`bad_credentials`, `bucket_not_found`, `network`) and never throw or leak the secret.
- **MED-004** `POST /api/admin/storage/test` (owner only) runs `test()` and returns that result; `POST /api/admin/storage/presign` validates content type (jpeg, png, webp, avif, svg is rejected) and size (max 10 MB) and returns a presigned PUT; key names are server generated (`uploads/<yyyy>/<uuid>.<ext>`), never from the client.
- **MED-005** The exact CORS rule for the bucket is generated from `NEXT_PUBLIC_SITE_URL` and returned by `GET /api/admin/storage/cors-rule`.
- **MED-006** Tests use an in-memory fake driver; one optional live test (skipped without credentials in the test database) round-trips an object.
