/**
 * True once if the page was opened with ?ask=voice (the voice panel's "Sign in
 * to keep talking" comes back that way); the parameter is removed from the address.
 */
export function takeResumeVoice(): boolean {
  const url = new URL(window.location.href);
  if (url.searchParams.get("ask") !== "voice") return false;
  url.searchParams.delete("ask");
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  return true;
}
