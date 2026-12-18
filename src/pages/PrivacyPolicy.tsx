import { Link } from "react-router-dom";
import Button from "../components/Atoms/Button";
import { openPrivacySettings } from "../consent/cookieConsent";
import styles from "./LegalPage.module.scss";

export default function PrivacyPolicy() {
  return (
    <div className={styles.legalPage}>
      <div className={styles.header}>
        <Link to="/" className={styles.backLink}>
          Back to Home
        </Link>
      </div>

      <main className={styles.container}>
        <h1>Privacy Policy</h1>
        <p className={styles.lastUpdated}>Last updated 18 December 2026</p>

        <section>
          <h2>Who is responsible for your data</h2>
          <p>
            See the <Link to="/imprint">Imprint</Link> for the MacroMonitor operator. For privacy
            requests, write to [privacy contact email].
          </p>
        </section>

        <section>
          <h2>Your account and nutrition data</h2>
          <p>
            MacroMonitor uses your email address, optional name and password hash to manage your
            account. Your products and images, logged amounts in grams, nutrient totals, daily
            targets and history are associated with your account in MongoDB Atlas. Data is stored
            in the AWS Frankfurt region in Germany with automatic database backups disabled. Nutrition entries
            and images can reveal information about your health. The grams you log represent
            the amount of food consumed.
          </p>
          <p>
            We use account and nutrition data to provide the features you request. The hosting
            and API services process connection data such as IP addresses to respond to requests
            and protect the service. Account and nutrition features rely on Article 6(1)(b) GDPR
            for processing necessary to provide the service. Service security relies on our
            legitimate interest under Article 6(1)(f) GDPR. In Account, you can delete your
            account and its stored nutrition records. MacroMonitor queues your uploaded images
            for deletion and retries failed requests. Cloudinary is also asked to invalidate CDN
            copies. Cache invalidation takes time to reach all locations.
          </p>
        </section>

        <section>
          <h2>Services used to operate MacroMonitor</h2>
          <ul>
            <li>Hetzner hosts the website and its API.</li>
            <li>Cloudinary stores product images you add in the United States and delivers them through public image URLs. Automatic Cloudinary backups are disabled. Avoid uploading images that contain personal or health information.</li>
            <li>Open Food Facts receives the barcode you look up. The browser may also download the public product image.</li>
            <li>USDA FoodData Central receives the terms entered for a food search. Use food names for these searches.</li>
          </ul>
          <p>These providers receive technical connection data when the browser or server contacts them.</p>
        </section>

        <section>
          <h2>Cookies and browser storage</h2>
          <ul>
            <li><code>jwt</code> keeps you signed in for up to seven days. Signing out clears it.</li>
            <li><code>macromonitor_consent</code> remembers your privacy choice for up to 182 days and uses the same fixed marker for everyone.</li>
          </ul>
          <p>These cookies support sign-in and preserve the choice you make in Privacy settings.</p>
          <p>
            When you request camera access for the barcode scanner, your browser manages the
            permission. MacroMonitor keeps the camera selection only while the scanner is open.
            You can clear any camera preference left by an older version using your browser's
            site data controls.
          </p>
        </section>

        <section>
          <h2>Optional website analytics</h2>
          <p>
            When analytics is available and you opt in, MacroMonitor sends pageviews to Umami at
            umami.ewg-online.de so we can understand how often visitors use the public pages.
            Your consent is the legal basis under Article 6(1)(a) GDPR. Each pageview contains only
            the MacroMonitor website ID, hostname and one of three paths (<code>/</code>,{" "}
            <code>/privacy</code> or <code>/imprint</code>). The collector receives your IP address
            and browser information with the connection and uses them to derive visit and device statistics.
          </p>
          <p>
            Analytics excludes account and nutrition data, private pages, URL queries and fragments,
            referrers and custom events. Umami sets no analytics cookies for MacroMonitor.
          </p>
          <p>
            Netlify processes the requests in the United States. The analytics database runs on
            Neon (Databricks) in Frankfurt am Main, Germany. Transfers to certified US providers
            are covered by the EU–US Data Privacy Framework where it applies. Stored analytics
            data is reset every 23 calendar months and retained for at most 24 months, including
            the database recovery window.
          </p>
          <p>
            You can withdraw consent at any time using Privacy settings here, in the home-page
            footer or in Account. Withdrawal stops future pageviews across open tabs and does not
            affect processing before withdrawal.
          </p>
          <Button type="button" appearance="typeB" label="Privacy settings" onClick={openPrivacySettings} />
        </section>

        <section>
          <h2>Your privacy rights</h2>
          <p>
            You can request access, correction, erasure, restriction or portability of your data
            where applicable. You may object to processing based on legitimate interests and
            lodge a complaint with a data protection supervisory authority.
          </p>
        </section>
      </main>
    </div>
  );
}
