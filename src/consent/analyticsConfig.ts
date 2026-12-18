export const PRODUCTION_ORIGIN = "https://macromonitor.ewg-online.de";
export const UMAMI_ENDPOINT = "https://umami.ewg-online.de/api/send";

export function getAnalyticsWebsiteId(flag?: string, websiteId?: string) {
   const id = websiteId?.trim();
   if (flag === "true" && id && /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(id)) {
      return id;
   }
}
