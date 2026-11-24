import { Avatar } from "@/shared/ui/avatar";

// Figma Avatar 115:848: Type=Image 115:836..839 and Type=Initials 115:840, 842, 844, 846 at 24, 32, 40, 48.
// The picture is the local copy of the node's temporary image asset (public/design-system/avatar-owner.png).
const owner = { src: "/design-system/avatar-owner.png", width: 192, height: 192, alt: "" };
const sizes = [24, 32, 40, 48] as const;

export function AvatarEntry() {
  return (
    <div className="flex flex-col items-start gap-space-4">
      {sizes.map((size) => (
        <div key={`i${size}`} data-figma={`avatar-image-${size}`} className="flex w-fit">
          <Avatar src={owner} name="Sourab Ahmed" size={size} />
        </div>
      ))}
      {sizes.map((size) => (
        <div key={`n${size}`} data-figma={`avatar-initials-${size}`} className="flex w-fit">
          <Avatar name="Sourab Ahmed" size={size} />
        </div>
      ))}
    </div>
  );
}
