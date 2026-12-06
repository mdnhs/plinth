// client: the admin gallery tile takes event handlers (caption input, Retry).
"use client";

import { GalleryItem } from "@/features/content-editor/client";

// Figma `Admin / Gallery Item` 152:6663: Default 152:6406, Hover 152:6584, Dragging 152:6612 (exported with its
// tilt and shadow bleed at 291x263; the tile sits at 39/15.5 inside that frame, tilted 2°), Uploading 152:6630, Error 152:6644.
// The thumbnail photo is a stand-in: the visual layer masks the image.
const thumb = "/design-system/project-screenshot.png";
const noop = () => {};
const handle = { pressed: false, onKeyDown: noop, onPointerDown: noop };

export function ExperienceGalleryItemEntry() {
  return (
    <div className="flex flex-wrap items-start gap-space-6">
      <div data-figma="experience-gallery-item-default" className="w-[212px]">
        <GalleryItem
          state="default"
          position={2}
          total={7}
          thumbUrl={thumb}
          caption="Desk setup"
          handle={handle}
        />
      </div>
      <div data-figma="experience-gallery-item-hover" className="w-[212px]">
        <GalleryItem
          state="default"
          position={2}
          total={7}
          thumbUrl={thumb}
          caption="Desk setup"
          handle={handle}
        />
      </div>
      <div data-figma="experience-gallery-item-dragging" className="relative h-[263px] w-[291px]">
        <div className="absolute top-[15.5px] left-[39px]">
          <GalleryItem
            state="dragging"
            position={2}
            total={7}
            thumbUrl={thumb}
            caption="Desk setup"
            handle={{ ...handle, pressed: true }}
          />
        </div>
      </div>
      <div data-figma="experience-gallery-item-uploading" className="w-[212px]">
        <GalleryItem
          state="uploading"
          position={2}
          total={7}
          caption=""
          fileName="Desk setup"
          progress={0.64}
        />
      </div>
      <div data-figma="experience-gallery-item-error" className="w-[212px]">
        <GalleryItem
          state="error"
          position={2}
          total={7}
          caption=""
          errorTitle="Upload failed · 8.2 MB"
          errorMessage="Max 5 MB — try a smaller file"
          onRetry={noop}
        />
      </div>
    </div>
  );
}
