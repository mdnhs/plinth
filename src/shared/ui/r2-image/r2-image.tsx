// client: next/image needs the R2 loader function, which cannot cross from a server component to a client one.
"use client";

import Image, { type ImageProps } from "next/image";
import { r2ImageLoader } from "@/shared/lib/r2-image-loader";

/** `next/image` with the R2 variant loader (`PRO-013`), safe to render from server components. */
export function R2Image({ alt, ...props }: Omit<ImageProps, "loader">) {
  return <Image {...props} alt={alt} loader={r2ImageLoader} />;
}
