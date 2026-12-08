/** Public site origin for tracking links and emails (no trailing slash). */
export function siteBaseUrl(): string {
  return (
    process.env.SITE_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    "https://www.pebec.gov.ng"
  ).replace(/\/$/, "");
}

export function trackingUrlForToken(token: string): string {
  return `${siteBaseUrl()}/track/${token}`;
}
