export function buildTrackingLink(token, href = window.location.href) {
  const url = new URL(href);
  const route = "/track/" + encodeURIComponent(token);
  if (url.protocol === "file:" || url.hash.startsWith("#/")) {
    url.hash = route;
    return url.href;
  }
  return new URL(route, url.origin).href;
}
export function trackingCodeFromInput(input) {
  const raw = input.trim();
  const match = raw.match(/\/track\/([^/?#]+)/);
  return match ? decodeURIComponent(match[1]) : raw;
}
