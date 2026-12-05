# Storage driver (R2): spec

Feature code `MED` (driver part only). Source: design spec 8b. Upload UI, sharp variants, the `next/image` loader and the Storage settings screen come with the media slice and Phase 3.

**Status: in progress**

**Delivered: MED-001..MED-006**

- Phase 2 scope delivered: the `StorageDriver` interface, the R2 driver, not-configured handling, the connection test, presign, the CORS rule endpoint and the in-memory fake (MED-001..006, enforced through the Delivered line).
- Remaining for the media slice and Phase 3: the upload UI, the post-upload size and type check, sharp variants, the `next/image` loader and the Storage settings screen.

- **MED-001** `StorageDriver` interface: `presignPut({ key, contentType, maxBytes }) -> { url, headers }`, `get(key)`, `put(key, body, contentType)`, `delete(key)`, `publicUrl(key)`, `test()`.
- **MED-002** `getStorage()` builds the R2 driver from settings (read uncached, like the secret, so a stale cached copy on another instance can never pair an old bucket or access key id with a new secret) plus the decrypted secret access key; when anything is missing it throws `StorageNotConfiguredError` and API routes turn it into 409 `storage_not_configured` with a clear message; nothing is written.
- **MED-003** Wrong credentials make `test()` return `{ ok: false, reason }` with a human-readable reason (`bad_credentials`, `bucket_not_found`, `network`) and never throw or leak the secret.
- **MED-004** `POST /api/admin/storage/test` (owner only) runs `test()` and returns that result; `POST /api/admin/storage/presign` validates content type (jpeg, png, webp, avif; svg is rejected for every upload: the server never parses or rasterises SVG, and an SVG company logo is rasterised to PNG in the admin browser before upload, see EXP-010) and size (max 10 MB) and returns a presigned PUT; key names are server generated (`uploads/<yyyy>/<uuid>.<ext>`), never from the client.
- **MED-005** The exact CORS policy for the bucket is generated from `NEXT_PUBLIC_SITE_URL` and returned by `GET /api/admin/storage/cors-rule` as a bare JSON array that pastes into the R2 dashboard CORS box: one rule with `AllowedOrigins` (the site origin), `AllowedMethods` `["PUT"]`, `AllowedHeaders` `["Content-Type"]`, `ExposeHeaders` `["ETag"]`, `MaxAgeSeconds` 3600.
- **MED-006** Tests use an in-memory fake driver; one optional live test (skipped without credentials in the test database) round-trips an object.

## Notes
- R2 presigned URLs cannot enforce a maximum size. The route validates the client-declared `size` (1 byte to 10 MB) and signs it as the exact `Content-Length` (with `Content-Type`), so a differing upload is rejected by R2. A post-upload size and type check (HEAD plus magic bytes) belongs to the media slice.
- The live test (`[MED-006]`, `R2_LIVE_TEST=1` plus `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`) is manual and runs against a scratch bucket only.
- Signing `Content-Type` and `Content-Length` (`signableHeaders`) and `requestChecksumCalculation: "WHEN_REQUIRED"` are AWS SDK v3 behaviour, not in the Cloudflare docs; the unit test asserts the resulting URL. Presign resolves the driver before the rate limit, so a 409 does not use the upload budget. An unreadable stored secret maps to 409 `storage_not_configured` asking to re-enter it. S3 calls use a 5 s connect and 10 s request timeout and 2 attempts; unmapped failures report `network`.
