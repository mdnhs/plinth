/** A generated WebP variant of an uploaded image (EXP-011); shared by every feature that stores images. */
export type MediaVariant = { key: string; width: number; height: number };

/** One gallery photo, in gallery order (EXP-001): the stored shape of every feature's `gallery` jsonb column. */
export type GalleryItemRow = {
  id: string;
  key: string;
  variants: MediaVariant[];
  width: number;
  height: number;
  caption: string;
};
