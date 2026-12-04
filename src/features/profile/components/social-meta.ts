import type { SocialPlatform } from "@/server/db/schema";
import type { IconName } from "@/shared/ui/icon/icons";

export const SOCIAL_PLATFORM_META: Record<
  SocialPlatform,
  { label: string; icon: IconName; placeholder: string }
> = {
  github: { label: "GitHub", icon: "github", placeholder: "https://github.com/username" },
  linkedin: {
    label: "LinkedIn",
    icon: "linkedin",
    placeholder: "https://linkedin.com/in/username",
  },
  facebook: {
    label: "Facebook",
    icon: "facebook-01",
    placeholder: "https://facebook.com/username",
  },
  x: { label: "X / Twitter", icon: "link-01", placeholder: "https://x.com/username" },
  website: { label: "Website", icon: "globe-02", placeholder: "https://example.com" },
  email: { label: "Email", icon: "mail-01", placeholder: "hello@example.com" },
};

