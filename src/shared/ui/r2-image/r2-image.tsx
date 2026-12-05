// client: next/image needs the R2 loader function, which cannot cross from a server component to a client one.
"use client";

import Image, { type ImageProps } from "next/image";
import { useMemo } from "react";
import { PROFILE_AVATAR_WIDTHS, r2LoaderFor } from "@/shared/lib/r2-image-loader";

type R2ImageProps = Omit<ImageProps, "loader"> & {
  /** The generated variant widths of this image (serialisable, so a server component may pass it). Default: avatar. */
  widths?: readonly number[];
};

/** `next/image` with the R2 variant loader (`PRO-013`, `EXP-065`), safe to render from server components. */
export function R2Image({ alt, widths = PROFILE_AVATAR_WIDTHS, ...props }: R2ImageProps) {
  const key = widths.join(",");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by the width list's value, not its identity
  const loader = useMemo(() => r2LoaderFor(widths), [key]);
  return <Image {...props} alt={alt} loader={loader} />;
}
