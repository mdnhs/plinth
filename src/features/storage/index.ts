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
  detectMagicBytes,
  processImageUpload,
  type DetectedFileType,
  type ImageVariantSpec,
  type ProcessImageOptions,
  type ProcessedImage,
  type ProcessedImageVariant,
} from "./server/image-pipeline";
export { LOGO_MAX_BYTES, LOGO_VARIANTS, TESTIMONIAL_AVATAR_VARIANTS } from "./server/media-specs";
export {
  REQUIRED_UPLOAD_KEY_SOURCES,
  isUploadKeyReferencedAnywhere,
  registerUploadKeyReferenceSource,
  type UploadKeyReferenceSource,
} from "./server/key-references";
