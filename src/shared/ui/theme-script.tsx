// Server component (no "use client"): it only renders a blocking inline <script> into the server HTML.

/**
 * Runs synchronously while <head> is parsed, before <body> exists and so before first paint: adds `dark` to
 * <html> when the OS prefers dark and follows later OS changes. Used only for the saved `system` mode (SET-009);
 * light and dark are rendered by the server. No closing tag sequence inside, so it is safe as inline HTML.
 */
export const systemThemeScript =
  '(function(){try{var d=document.documentElement,m=window.matchMedia("(prefers-color-scheme: dark)");' +
  'd.classList.toggle("dark",m.matches);' +
  'm.addEventListener("change",function(e){d.classList.toggle("dark",e.matches)})}catch(e){}})()';

/**
 * CSP source of `systemThemeScript` (sha256 of its exact text). A unit test recomputes it, so editing the script
 * without updating this value fails. Not in the static CSP today (see src/server/security-headers.ts).
 */
export const systemThemeScriptHash = "sha256-/zC7OFXmmgzhO0NMokuFrf2qsTHi7eaGUVvvbiZWxmo=";

export function SystemThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: systemThemeScript }} />;
}
