import { registerOverviewSource } from "@/features/admin-shell";
import { getDb, type Db } from "@/server/db/client";
import { readPublishedProfile } from "./queries";

/** Registers Profile & Hero checklist & attention signals with the Overview registry (`PRO-043`). */
export function registerProfileOverview(resolveDb: () => Db = getDb): void {
  registerOverviewSource({
    id: "profile",
    attention: async () => {
      const profile = await readPublishedProfile(resolveDb());
      const items = [];
      if (!profile?.avatarKey || profile.bio.trim().length < 20) {
        items.push({
          id: "profile-photo-bio",
          title: "Complete your hero profile",
          detail: !profile?.avatarKey
            ? "Upload a square profile photo so visitors see your face."
            : "Add a short bio introducing your work.",
          actionLabel: "Edit profile",
          href: "/admin/profile",
          icon: "user" as const,
          tone: "brand" as const,
        });
      }
      if (!profile?.resumeKey) {
        items.push({
          id: "profile-resume",
          title: "Upload your resume PDF",
          detail: "The secondary CTA in your hero links directly to your PDF.",
          actionLabel: "Upload",
          href: "/admin/profile",
          icon: "file-01" as const,
        });
      }
      return items;
    },
    checklist: async () => {
      const profile = await readPublishedProfile(resolveDb());
      return [
        {
          id: "profile-photo-bio",
          label: "Profile photo & short bio added",
          done: Boolean(profile?.avatarKey) && (profile?.bio.trim().length ?? 0) >= 20,
          href: "/admin/profile",
        },
        {
          id: "profile-resume",
          label: "Resume PDF uploaded",
          done: Boolean(profile?.resumeKey),
          href: "/admin/profile",
        },
      ];
    },
  });
}

