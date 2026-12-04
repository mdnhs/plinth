export type ImageVariantSource = {
  width: number;
  src: string;
};

/** A displayable image with its intrinsic size and optional pre-built R2 variants (`PRO-013`). */
export type ImageSource = {
  src: string;
  width: number;
  height: number;
  alt: string;
  variants?: ImageVariantSource[];
};
