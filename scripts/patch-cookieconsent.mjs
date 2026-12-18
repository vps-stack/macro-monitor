import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

const packageJson = new URL("../node_modules/vanilla-cookieconsent/package.json", import.meta.url);
const { version, exports } = JSON.parse(await readFile(packageJson, "utf8"));
const esmEntry = "./dist/cookieconsent.mjs";
const upstreamHash = "237ee6d0011323e8a22bf8d5a62c2114b25ba685975bfee281129cc845a4331a";
const patchedHash = "cfeb143a871ecf5d0bd6b975dc1ab78e293709c799b159c6b2c73ea16fe26bda";

if (version !== "3.3.1" || exports?.["."]?.import !== esmEntry) {
   throw new Error("Review the consent marker patch for the installed Vanilla CookieConsent version.");
}

const bundle = new URL(esmEntry, packageJson);
const source = await readFile(bundle, "utf8");
const sha256 = (contents) => createHash("sha256").update(contents).digest("hex");
const sourceHash = sha256(source);

if (sourceHash !== patchedHash) {
   if (sourceHash !== upstreamHash) {
      throw new Error("Vanilla CookieConsent has an unexpected ESM bundle. Reinstall or review the patch.");
   }

   // Patch the npm bundle at its write and restore paths. Upstream v3.3.1:
   // src/utils/cookies.js (choice serialization and setCookie), src/core/api.js (retrieveState).
   const changes = [
      // Always use the same marker for new or changed choices.
      ["o.M||(o.M=Ge())", "o.M='consent'"],
      // Let the library's cookie writer reuse the original expiry during migration.
      [
         "Fe=e=>{const{hostname:t,protocol:o}=location",
         "Fe=(e,originalExpiry)=>{const{hostname:t,protocol:o}=location",
      ],
      [
         "d.setTime(d.getTime()+l),m.o.p.expirationTime=d.getTime()",
         "d.setTime(originalExpiry??d.getTime()+l),m.o.p.expirationTime=d.getTime()",
      ],
      // Migrate a still-valid legacy choice after validation and before callbacks.
      // Keep its categories, revision, timestamps and original expiry.
      [
         "else{for(const t of e.O){const o=s&&s[t],n=v(e.X[t]);",
         "else{if(c!=='consent'&&Number.isFinite(n.expirationTime)&&n.expirationTime>Date.now()){e.M=e.p.consentId='consent';Fe(false,n.expirationTime)}for(const t of e.O){const o=s&&s[t],n=v(e.X[t]);",
      ],
   ];
   const patched = changes.reduce((contents, [before, after]) => contents.replace(before, after), source);

   if (sha256(patched) !== patchedHash) {
      throw new Error("Vanilla CookieConsent did not produce the expected consent marker patch.");
   }

   await writeFile(bundle, patched, "utf8");
}
