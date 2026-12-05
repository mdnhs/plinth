import { z } from "zod";

/**
 * The only object keys the app stores (MED-004): the storage presign route generates
 * `uploads/<yyyy>/<uuid>.<ext>`, and the image pipeline derives WebP variants from it: avatars and logos
 * `-w<128|256|512>` (PRO-012, EXP-011), gallery photos `-w<480|960|1600>` and share images `-og` (EXP-011).
 * Anything else (dot segments, free-form names, other prefixes) is rejected, so a client can never point a stored
 * key, or a processing or delete request, at an object the server did not create.
 */
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const ORIGINAL_UPLOAD_KEY = new RegExp(`^uploads/\\d{4}/${UUID}\\.(?:jpg|png|webp|avif|pdf)$`);
const VARIANT_KEY = new RegExp(
  `^uploads/\\d{4}/${UUID}-(?:w(?:128|256|512|480|960|1600)|og)\\.webp$`,
);
/** An SVG logo upload (EXP-010, OD-94): only ever an input to rasterise, never a stored key. */
const SVG_UPLOAD_KEY = new RegExp(`^uploads/\\d{4}/${UUID}\\.svg$`);

/** A key exactly as the presign route generates it (an upload that may be processed). */
export const originalUploadKeySchema = z
  .string()
  .regex(ORIGINAL_UPLOAD_KEY, "Invalid uploaded object key");

/**
 * An uploaded SVG logo waiting to be rasterised (EXP-010). Accepted only by the experience logo processing input;
 * no stored field accepts it, so raw SVG is never stored or served.
 */
export const svgUploadKeySchema = z.string().regex(SVG_UPLOAD_KEY, "Invalid uploaded object key");

/** A generated WebP variant only (EXP-011): what experience image fields store, never an unprocessed original. */
export const processedImageKeySchema = z.string().regex(VARIANT_KEY, "Invalid processed image key");

/** A key the app may store: a generated upload or one of its generated WebP variants. */
export const uploadKeySchema = z
  .string()
  .refine(
    (key) => ORIGINAL_UPLOAD_KEY.test(key) || VARIANT_KEY.test(key),
    "Invalid uploaded object key",
  );
