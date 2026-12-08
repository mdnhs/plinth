import { SOCIAL_PLATFORM_META } from "@/features/profile";
import { Icon } from "@/shared/ui/icon/icon";
import type { LetsTalkSocial } from "../../schemas/contact-settings";

/**
 * Connect (MSG-071, Figma `36:257`, gap 14): the eyebrow and the links (`36:259`): four equal columns from 768 (two
 * by two at 390, as drawn in `65:2268`); each link padding 8/0, gap 8: the 18px platform icon, "/" (Mono/Small
 * `input`) and the handle (Mono/Small `foreground`). Each opens the enabled profile URL in a new tab, `rel="me
 * noopener"`.
 */
export function ConnectLinks({ socials }: { socials: readonly LetsTalkSocial[] }) {
  return (
    <div data-slot="lets-talk-connect" className="flex w-full flex-col gap-space-3-5">
      <h3 className="text-mono-eyebrow text-muted-foreground uppercase">Connect</h3>
      <ul data-slot="lets-talk-socials" className="grid w-full grid-cols-2 gap-y-1 md:grid-cols-4">
        {socials.map((social) => (
          <li key={`${social.platform}-${social.href}`} className="flex min-w-0">
            <a
              href={social.href}
              target="_blank"
              rel="me noopener"
              data-slot="lets-talk-social"
              className="flex min-w-0 items-center gap-space-2 rounded-xs py-space-2 outline-none focus-visible:ring-focus"
            >
              <Icon name={SOCIAL_PLATFORM_META[social.platform].icon} size={18} />
              <span aria-hidden="true" className="text-mono-small text-input">
                /
              </span>
              <span className="truncate text-mono-small text-foreground">{social.handle}</span>
              <span className="sr-only">
                {` on ${SOCIAL_PLATFORM_META[social.platform].label} (opens in a new tab)`}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
