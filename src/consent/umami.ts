import { getAnalyticsWebsiteId, PRODUCTION_ORIGIN, UMAMI_ENDPOINT } from "./analyticsConfig";

const approvedPaths = new Set(["/", "/imprint", "/privacy"]);
const hostname = new URL(PRODUCTION_ORIGIN).hostname;

export const websiteId = import.meta.env.PROD && import.meta.env.MODE === "production" &&
   window.location.origin === PRODUCTION_ORIGIN
   ? getAnalyticsWebsiteId(import.meta.env.VITE_UMAMI_ENABLED, import.meta.env.VITE_UMAMI_WEBSITE_ID)
   : undefined;

let lastTrackedPath: string | undefined;

export function trackPageview(hasConsent: boolean) {
   const path = window.location.pathname;
   if (!websiteId || !hasConsent || !approvedPaths.has(path)) {
      lastTrackedPath = undefined;
      return;
   }
   if (lastTrackedPath === path) return;
   lastTrackedPath = path;

   // Use the collector directly so the tracker cannot inspect the SPA or its history.
   void fetch(UMAMI_ENDPOINT, {
      method: "POST",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "event", payload: { website: websiteId, hostname, url: path } }),
   }).catch(() => {
      // Analytics is best-effort. The app works independently of the collector.
   });
}
