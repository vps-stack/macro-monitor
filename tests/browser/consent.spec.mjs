import { expect, test as base } from "@playwright/test";
import { activeServer, cookieName, disabledServer, preview, production, umami, websiteId } from "./settings.mjs";

const banner = (page) => page.locator("#cc-main .cm");
const preferences = (page) => page.locator("#cc-main .pm");
const acceptAll = (modal) => modal.getByRole("button", { name: "Accept all" });
const necessaryOnly = (modal) => modal.getByRole("button", { name: "Necessary only" });
const privacySettings = (page) => page.getByRole("button", { name: "Privacy settings", exact: true });
const pageview = (url) => ({ type: "event", payload: { website: websiteId, hostname: new URL(production).hostname, url } });
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };

const test = base.extend({
   site: async ({ context }, use) => {
      const site = { hits: [], unexpectedUmamiRequests: [], violations: [], searches: [], fonts: [], externalFonts: [], products: [], images: [], disabled: false };
      await context.exposeBinding("recordPolicyViolation", (_, directive) => site.violations.push(directive));
      await context.addInitScript(() => {
         // Exercise the visitor banner without changing the app's bot-detection settings.
         Object.defineProperty(navigator, "webdriver", { get: () => false });
         document.addEventListener("securitypolicyviolation", (event) => window.recordPolicyViolation(event.violatedDirective));
      });
      await context.route("**/*", async (route) => {
         const request = route.request();
         const url = new URL(request.url());
         if (url.origin === umami) {
            if (request.method() === "OPTIONS" && url.pathname === "/api/send") {
               return route.fulfill({ status: 204, headers: cors });
            }
            if (request.method() === "POST" && url.pathname === "/api/send") {
               site.hits.push({ body: request.postDataJSON(), headers: await request.allHeaders() });
               return route.fulfill({ json: {}, headers: cors });
            }
            site.unexpectedUmamiRequests.push(request.url());
            return route.abort();
         }
         if ([production, preview].includes(url.origin)) {
            if (request.resourceType() === "font") site.fonts.push(url.pathname);
            if (url.pathname === "/api/profile") {
               const signedIn = (await request.allHeaders()).cookie?.includes("jwt=fixture-session");
               return signedIn
                  ? route.fulfill({ json: { user: { id: "fixture-account", email: "fixture@example.test" } } })
                  : route.fulfill({ status: 401, json: {} });
            }
            if (url.pathname === "/api/food") return route.fulfill({ json: site.products });
            if (url.pathname.startsWith("/api/")) return route.fulfill({ json: [] });
            const server = site.disabled ? disabledServer : activeServer;
            const response = await context.request.get(new URL(url.pathname + url.search, server).href);
            return route.fulfill({ response });
         }
         if (url.origin === "https://res.cloudinary.com" && url.pathname.startsWith("/macromonitor-fixture/")) {
            site.images.push({ path: url.pathname, cookie: (await request.allHeaders()).cookie });
            return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>' });
         }
         if (["fonts.googleapis.com", "fonts.gstatic.com"].includes(url.hostname)) {
            site.externalFonts.push(url.href);
            return route.abort();
         }
         if (url.origin === "https://api.nal.usda.gov") {
            site.searches.push(url.searchParams.get("query"));
            return route.fulfill({ json: { foods: [] }, headers: { "Access-Control-Allow-Origin": "*" } });
         }
         return route.abort();
      });
      await use(site);
      expect(site.unexpectedUmamiRequests).toEqual([]);
      expect(site.externalFonts).toEqual([]);
   },
});

async function readConsent(context) {
   const cookie = (await context.cookies(production)).find(({ name }) => name === cookieName);
   return cookie && JSON.parse(decodeURIComponent(cookie.value));
}

async function saveConsent(context, choice) {
   await context.addCookies([{
      name: cookieName, value: encodeURIComponent(JSON.stringify(choice)), url: production,
      expires: Math.floor(choice.expirationTime / 1000), secure: true, sameSite: "Lax",
   }]);
}

async function signIn(context) {
   await context.addCookies([{ name: "jwt", value: "fixture-session", url: production, secure: true, httpOnly: true, sameSite: "Strict" }]);
}

test("equal choices fit a mobile viewport and nothing is stored or sent before a choice", async ({ page, context, site }) => {
   await page.setViewportSize({ width: 375, height: 660 });
   await page.goto(`${production}/privacy`);
   await expect(acceptAll(banner(page))).toBeInViewport();
   await expect(necessaryOnly(banner(page))).toBeInViewport();
   const background = await acceptAll(banner(page)).evaluate((button) => getComputedStyle(button).backgroundColor);
   await expect(necessaryOnly(banner(page))).toHaveCSS("background-color", background);
   expect(await context.cookies()).toEqual([]);
   expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
   expect(site.hits).toEqual([]);
   expect(site.violations).toEqual([]);
});

test("refusal persists and a later opt-in enables only public pageviews", async ({ page, context, site }) => {
   await page.goto(`${production}/`);
   await banner(page).getByRole("button", { name: "Customize settings" }).click();
   await expect(preferences(page).getByRole("checkbox", { name: "Analytics" })).not.toBeChecked();
   await preferences(page).getByRole("button", { name: "Save settings" }).click();
   await expect.poll(() => readConsent(context)).toMatchObject({ consentId: "consent", categories: ["necessary"] });
   await page.reload();
   await expect(privacySettings(page)).toBeVisible();
   await expect(banner(page)).toBeHidden();
   expect(site.hits).toEqual([]);

   await privacySettings(page).click();
   await preferences(page).getByRole("checkbox", { name: "Analytics" }).check();
   await preferences(page).getByRole("button", { name: "Save settings" }).click();
   await expect.poll(() => site.hits.map(({ body }) => body)).toEqual([pageview("/")]);
   await page.reload();
   await expect.poll(() => site.hits.map(({ body }) => body)).toEqual([pageview("/"), pageview("/")]);
   await expect(banner(page)).toBeHidden();
});

for (const categories of [["necessary"], ["necessary", "analytics"]]) {
   test(`legacy ${categories.join(" + ")} choice keeps its timestamps and expiry`, async ({ page, context, site }) => {
      const then = Date.now() - 3_600_000;
      const choice = {
         categories, revision: 1, consentId: "230e4567-e89b-42d3-a456-426614174000",
         consentTimestamp: new Date(then - 60_000).toISOString(), lastConsentTimestamp: new Date(then).toISOString(),
         languageCode: "en", services: { necessary: [], analytics: [] }, expirationTime: then + 182 * 86_400_000,
      };
      await saveConsent(context, choice);
      await page.goto(`${production}/privacy`);
      await expect.poll(() => readConsent(context)).toEqual({ ...choice, consentId: "consent" });
      await expect(banner(page)).toBeHidden();
      const cookie = (await context.cookies(production)).find(({ name }) => name === cookieName);
      expect(cookie).toMatchObject({ expires: Math.floor(choice.expirationTime / 1000), secure: true, sameSite: "Lax", path: "/" });
      await expect.poll(() => site.hits.length).toBe(categories.length - 1);
   });
}

test("disabled builds and preview stay off, and enabling requires a fresh choice", async ({ context, page, site }) => {
   site.disabled = true;
   await page.goto(`${production}/privacy`);
   await expect(banner(page)).toContainText("Optional analytics is currently disabled");
   expect(await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content")).not.toContain(umami);
   await acceptAll(banner(page)).click();
   await expect.poll(() => readConsent(context)).toMatchObject({ revision: 0, categories: ["necessary"] });
   expect(site.hits).toEqual([]);

   site.disabled = false;
   await page.reload();
   await expect(banner(page)).toBeVisible();
   await expect(banner(page)).toContainText("With your consent");
   expect(site.hits).toEqual([]);

   await page.goto(`${preview}/privacy`);
   await expect(banner(page)).toContainText("Optional analytics is currently disabled");
   await acceptAll(banner(page)).click();
   await expect(banner(page)).toBeHidden();
   expect(site.hits).toEqual([]);
});

test("an incomplete consent cookie cannot enable analytics", async ({ context, page, site }) => {
   await saveConsent(context, {
      categories: ["necessary", "analytics"], revision: 1, consentId: "consent",
      expirationTime: Date.now() + 86_400_000,
   });
   await page.goto(`${production}/privacy`);
   await expect(banner(page)).toBeVisible();
   expect(site.hits).toEqual([]);
});

test("revocation takes effect across tabs and preserves sign-in", async ({ page, context, site }) => {
   await signIn(context);
   await page.goto(`${production}/privacy`);
   await acceptAll(banner(page)).click();
   await expect.poll(() => site.hits.length).toBe(1);
   const accepted = await readConsent(context);

   const other = await context.newPage();
   await other.goto(`${production}/privacy`);
   await expect.poll(() => site.hits.length).toBe(2);
   await privacySettings(page).click();
   await necessaryOnly(preferences(page)).click();
   await expect.poll(() => readConsent(context)).toMatchObject({
      consentId: "consent", revision: 1, categories: ["necessary"], consentTimestamp: accepted.consentTimestamp,
   });

   await other.getByRole("link", { name: "Imprint", exact: true }).click();
   await expect(other).toHaveURL(`${production}/imprint`);
   await other.getByRole("link", { name: "Back to Home" }).click();
   await privacySettings(other).click();
   await expect(preferences(other).getByRole("checkbox", { name: "Analytics" })).not.toBeChecked();
   expect(site.hits).toHaveLength(2);
   expect((await context.cookies(production)).find(({ name }) => name === "jwt")).toMatchObject({ httpOnly: true, secure: true });
});

test("payload and HTTP metadata contain no private content or referrers", async ({ page, context, site }) => {
   await signIn(context);
   await context.addCookies([{ name: "shared-domain-fixture", value: "private", domain: ".ewg-online.de", path: "/", secure: true }]);
   await page.goto(`${production}/privacy?email=fixture%40example.test#private`, { referer: `${production}/archive?food=private` });
   await page.evaluate(() => { document.title = "Private nutrition data"; });
   await acceptAll(banner(page)).click();
   await expect.poll(() => site.hits.map(({ body }) => body)).toEqual([pageview("/privacy")]);
   await page.getByRole("link", { name: "Imprint", exact: true }).click();
   await expect.poll(() => site.hits.map(({ body }) => body)).toEqual([pageview("/privacy"), pageview("/imprint")]);
   for (const { headers } of site.hits) {
      expect(headers.referer).toBeUndefined();
      expect(headers.cookie).toBeUndefined();
   }
   expect(await page.evaluate(() => Boolean(window.umami))).toBe(false);
   expect(site.violations).toEqual([]);
});

test("opting in on a private page and visiting protected paths sends nothing", async ({ page, context, site }) => {
   await signIn(context);
   await page.goto(`${production}/account?weight=75#private`);
   await expect(privacySettings(page)).toBeVisible();
   await acceptAll(banner(page)).click();
   await expect.poll(() => readConsent(context)).toMatchObject({ categories: ["necessary", "analytics"] });

   for (const path of ["/balance", "/products", "/archive", "/options", "/guide"]) {
      await page.goto(`${production}${path}?food=private#meal`);
      await expect(page).toHaveURL(`${production}${path}?food=private#meal`);
   }
   expect(site.hits).toEqual([]);
});

test("the production CSP permits only the collector endpoint and blocks inline scripts", async ({ page, site }) => {
   await page.goto(`${production}/privacy`);
   const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
   expect(policy).toContain("script-src 'self';");
   expect(policy.split(";").map((part) => part.trim()).find((part) => part.startsWith("connect-src "))).toContain(`${umami}/api/send`);
   await acceptAll(banner(page)).click();
   await expect.poll(() => site.hits.length).toBe(1);
   expect(site.violations).toEqual([]);
   await page.evaluate((umamiOrigin) => {
      const inline = document.createElement("script");
      inline.textContent = "window.inlineFixtureRan = true";
      document.head.append(inline);
      void fetch(`${umamiOrigin}/api/other`).catch(() => {});
   }, umami);
   await expect.poll(() => site.violations).toContain("script-src-elem");
   await expect.poll(() => site.violations).toContain("connect-src");
   expect(await page.evaluate(() => window.inlineFixtureRan)).toBeUndefined();
});

test("food search and camera scanning work with necessary cookies and no stored camera preferences", async ({ page, context, site }) => {
   await signIn(context);
   await context.grantPermissions(["camera"], { origin: production });
   await page.goto(`${production}/products`);
   await necessaryOnly(banner(page)).click();
   await page.locator('input[name="name"]').fill("Fixture apple");
   await page.getByRole("button", { name: "Search product database" }).click();
   await expect.poll(() => site.searches).toEqual(["Fixture apple"]);
   await page.getByRole("button", { name: "Scan barcode", exact: true }).click();
   const scanner = page.getByRole("dialog", { name: "Scan Barcode" });
   await scanner.getByRole("button", { name: "Request camera access" }).click();
   await expect(scanner.getByLabel("Camera", { exact: true })).toBeVisible();
   await scanner.getByRole("button", { name: "Start camera" }).click();
   const video = scanner.locator("video");
   await expect.poll(() => video.evaluate((element) => element.srcObject?.getVideoTracks()[0]?.readyState)).toBe("live");
   await video.evaluate((element) => { window.fixtureCameraTrack = element.srcObject.getVideoTracks()[0]; });
   await scanner.getByRole("button", { name: "Stop camera" }).click();
   await expect.poll(() => page.evaluate(() => window.fixtureCameraTrack.readyState)).toBe("ended");
   await page.getByRole("button", { name: "Close scanner" }).click();
   await page.getByRole("button", { name: "Scan barcode", exact: true }).click();
   await expect(scanner.getByRole("button", { name: "Request camera access" })).toBeVisible();
   expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
   expect(site.hits).toEqual([]);
   expect(site.violations).toEqual([]);
});

test("Merriweather Sans and Medula One load from the MacroMonitor origin", async ({ page, context, site }) => {
   await signIn(context);
   await page.goto(`${production}/options`);
   await expect.poll(() => site.fonts.some((asset) => asset.includes("merriweather-sans"))).toBe(true);
   await expect.poll(() => site.fonts.some((asset) => asset.includes("medula-one"))).toBe(true);
   const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
   expect(policy).toContain("font-src 'self';");
   expect(policy).not.toContain("fonts.googleapis.com");
   expect(await page.locator('link[href*="fonts.googleapis.com"], link[href*="fonts.gstatic.com"]').count()).toBe(0);
   expect(site.violations).toEqual([]);
});

test("product images with folder IDs use Cloudinary's v1 path without sending the session cookie", async ({ page, context, site }) => {
   await signIn(context);
   site.products.push({
      _id: "fixture-product", name: "Fixture product", image: "products/old-image",
      calories: 1, carbohydrates: 1, fat: 1, protein: 1, saturatedFat: 1, sugar: 1, salt: 1,
   });
   await page.goto(`${production}/products`);
   await necessaryOnly(banner(page)).click();
   await expect(page.getByText("Fixture product", { exact: true })).toBeVisible();
   await expect.poll(() => site.images).toContainEqual({
      path: "/macromonitor-fixture/image/upload/v1/products/old-image", cookie: undefined,
   });
   expect(site.hits).toEqual([]);
   expect(site.violations).toEqual([]);
});
