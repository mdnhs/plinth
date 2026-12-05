export type {
  StorageDriver,
  StorageTestResult,
  PresignPutInput,
  PresignedPut,
} from "./server/driver";
export { StorageNotConfiguredError } from "./server/driver";
export { getStorage } from "./server/get-storage";
export { createR2Driver } from "./server/r2-driver";
export { buildCorsRule } from "./server/cors-rule";
export {
  MAX_SVG_UPLOAD_BYTES,
  MAX_UPLOAD_BYTES,
  adminStorageRoutes,
  allowedContentTypes,
  generateKey,
  presignBodySchema,
  type StorageDeps,
} from "./api/storage-routes";
export {
  InvalidMediaError,
  MAX_IMAGE_INPUT_PIXELS,
  MAX_SVG_BYTES,
  detectMagicBytes,
  processImageUpload,
  type DetectedFileType,
  type ImageVariantSpec,
  type ProcessImageOptions,
  type ProcessedImage,
  type ProcessedImageVariant,
} from "./server/image-pipeline";
export { SVG_LIMITS, sanitizeSvg, type SanitizedSvg } from "./server/svg-sanitize";
export {
  REQUIRED_UPLOAD_KEY_SOURCES,
  isUploadKeyReferencedAnywhere,
  registerUploadKeyReferenceSource,
  type UploadKeyReferenceSource,
} from "./server/key-references";
