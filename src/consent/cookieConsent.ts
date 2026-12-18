import { getCookie, reset, run, showPreferences, validConsent } from "vanilla-cookieconsent";
import "vanilla-cookieconsent/dist/cookieconsent.css";
import { trackPageview, websiteId } from "./umami";

const analytics = "analytics";
// Require a fresh choice when optional analytics becomes available.
const revision = websiteId ? 1 : 0;
const legalLinks = '<a href="/privacy">Privacy Policy</a> · <a href="/imprint">Imprint</a>';
const necessaryDescription = "Necessary cookies keep you signed in and remember your privacy settings.";
const analyticsDescription = websiteId
   ? "With your consent, Umami counts visits to the home, privacy and imprint pages."
   : "Optional analytics is currently disabled.";

let initialization: ReturnType<typeof run> | undefined;
let settingsCookie: string;

export function trackCurrentPage() {
   // Read the shared cookie before every pageview so revocation applies to all tabs.
   const cookie = getCookie();
   trackPageview(validConsent() && cookie.consentId === "consent" &&
      cookie.revision === revision && cookie.expirationTime > Date.now() &&
      Array.isArray(cookie.categories) && cookie.categories.includes(analytics));
}

function updateConsent() {
   settingsCookie = JSON.stringify(getCookie());
   trackCurrentPage();
}

export function startCookieConsent() {
   initialization ??= run({
      mode: "opt-in",
      manageScriptTags: false,
      revision,
      cookie: { name: "macromonitor_consent", domain: "", expiresAfterDays: 182 },
      categories: {
         necessary: { enabled: true, readOnly: true },
         ...(websiteId ? { [analytics]: { enabled: false } } : {}),
      },
      guiOptions: {
         consentModal: { layout: "box", position: "bottom right", equalWeightButtons: true },
         preferencesModal: { layout: "box", equalWeightButtons: true },
      },
      language: {
         default: "en",
         translations: {
            en: {
               consentModal: {
                  title: "Privacy settings",
                  description: `${necessaryDescription} ${analyticsDescription}`,
                  acceptAllBtn: "Accept all",
                  acceptNecessaryBtn: "Necessary only",
                  showPreferencesBtn: "Customize settings",
                  footer: legalLinks,
               },
               preferencesModal: {
                  title: "Privacy settings",
                  acceptAllBtn: "Accept all",
                  acceptNecessaryBtn: "Necessary only",
                  savePreferencesBtn: "Save settings",
                  closeIconLabel: "Close privacy settings",
                  sections: [
                     { description: `You can change your choice anytime. ${legalLinks}` },
                     { title: "Necessary", description: necessaryDescription, linkedCategory: "necessary" },
                     { title: "Analytics", description: analyticsDescription, ...(websiteId ? { linkedCategory: analytics } : {}) },
                  ],
               },
            },
         },
      },
      onConsent: updateConsent,
      onChange: updateConsent,
   }).then(() => { settingsCookie = JSON.stringify(getCookie()); });

   return initialization;
}

export async function openPrivacySettings() {
   await startCookieConsent();
   if (settingsCookie !== JSON.stringify(getCookie())) {
      // The settings dialog caches its toggles. Restore the current choice from the shared cookie.
      reset(false);
      initialization = undefined;
      await startCookieConsent();
   }
   showPreferences();
}
