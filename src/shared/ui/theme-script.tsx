// Server component (no "use client"): it only renders a blocking inline <script> into the server HTML.

/**
 * Runs synchronously while <head> is parsed, before <body> exists and so before first paint: adds `dark` to
 * <html> when the OS prefers dark and follows later OS changes. Used only for the saved `system` mode (SET-009);
 * light and dark are rendered by the server. No closing tag sequence inside, so it is safe as inline HTML.
 */
export const systemThemeScript =
  '(function(){try{var d=document.documentElement,m=window.matchMedia("(prefers-color-scheme: dark)"),' +
  "r=/(?:^|; )plinth-mode=(dark|light)/,c=document.cookie.match(r);" +
  'd.classList.toggle("dark",c?c[1]==="dark":m.matches);' +
  'm.addEventListener("change",function(e){if(!r.test(document.cookie))d.classList.toggle("dark",e.matches)})}catch(e){}})()';

/**
 * For a saved light or dark mode: applies the visitor's own `plinth-mode` cookie (set by the navbar toggle) before
 * first paint. The server cannot read it (the public layout stays a static shell), so this script does.
 */
export const modeCookieScript =
  "(function(){try{var c=document.cookie.match(/(?:^|; )plinth-mode=(dark|light)/);" +
  'if(c)document.documentElement.classList.toggle("dark",c[1]==="dark")}catch(e){}})()';

/**
 * CSP source of `systemThemeScript` (sha256 of its exact text). A unit test recomputes it, so editing the script
 * without updating this value fails. Not in the static CSP today (see src/server/security-headers.ts).
 */
export const systemThemeScriptHash = "sha256-Dmps9He1DOe5btMBjq8IyC2Oq0dgw0Pun6M94DSUm7s=";

export function ModeCookieScript() {
  return <script dangerouslySetInnerHTML={{ __html: modeCookieScript }} />;
}

export function SystemThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: systemThemeScript }} />;
}
