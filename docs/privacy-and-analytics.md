# Datenschutz und Analytics für MacroMonitor

## Datenwege der Anwendung

| Datenweg | Befund |
| --- | --- |
| Browser und Sitzung | `jwt` ist hostgebunden, `HttpOnly`, `SameSite=Strict`, in Produktion `Secure` und läuft nach bis zu sieben Tagen ab. `macromonitor_consent` ist hostgebunden, in HTTPS `Secure`, `SameSite=Lax` und speichert die Auswahl bis zu 182 Tage. Der Vanilla-CookieConsent-Patch verwendet den festen Marker `consent` und übernimmt gültige Altentscheidungen mit unverändertem Ablauf. |
| Barcode-Scanner | `html5-qrcode` legt `HTML5_QRCODE_DATA` bei Aufruf des Scanners in `localStorage` ab. Der Eintrag enthält die zuletzt verwendete Kamera und den gespeicherten Berechtigungsstatus. Er hat im Paket keine Ablaufzeit. Die Kamera verarbeitet Bildmaterial im Browser. An Open Food Facts geht der gelesene Barcode, bei Bildabruf kontaktiert der Browser zusätzlich deren Bilddienst. |
| Name eines Lebensmittels | Die manuell ausgelöste Produktsuche sendet den Suchtext direkt aus dem Browser an USDA FoodData Central. Die vorhandene Bewertung zum API-Schlüssel steht in [MM-03](security/MM-03-usda-key-assessment.md). |
| Produktbilder | Der Express-Server lädt Produktbilder zu Cloudinary hoch. Der Browser lädt sie aus dem konfigurierten öffentlichen CDN. Fotos können persönliche Angaben enthalten. |
| Server und Datenbank | Der Hetzner-Runner hat getrennte Deployments für das statische Frontend und die über `/api` erreichbare Express-Anwendung. Das Backend nutzt MongoDB per `MONGO_URL` und `DATABASE`. Konten, Produkte, Verzehr, Tagesarchive und Ziele sind über Nutzer-IDs zugeordnet. Mengen in Gramm sind Lebensmittelmengen. Das Schema enthält kein Körpergewichtsfeld. Nutzereingaben und Bilder können dennoch Gesundheitsinformationen offenbaren. |
| Schriftdateien | Der Browser lädt CSS und Fonts von Google Fonts. |

## Umami und Produktionsbuild

Die vorgeschlagene Pfadfreigabe umfasst ausschließlich `/`, `/imprint` und `/privacy`. Jeder Versand prüft die exakte HTTPS-Origin, den Produktionsbuild, die Website-ID und den aktuellen gemeinsamen Consent-Cookie. Änderungen an Querystring und Fragment erzeugen keinen zusätzlichen Seitenaufruf. Für die sechs geschützten Routen einschließlich `/guide` gibt es keine Freigabe. Die Entscheidung gilt auch bei clientseitiger Navigation und sofort beim nächsten Seitenaufruf in einem anderen Tab nach Widerruf.

MacroMonitor verwendet `POST https://umami.ewg-online.de/api/send`. Der JSON-Body enthält neben dem für Seitenaufrufe erforderlichen Typ `event` ausschließlich Website-ID, Hostname und den freigegebenen Pfad. Fetch unterdrückt Cookies und den Referer-Header und folgt keinen Weiterleitungen. Die Anwendung verwirft die Collector-Antwort. Die Verbindung selbst übermittelt unter anderem die IP-Adresse und Browserinformationen. [Umami-Collector](https://docs.umami.is/docs/api/sending-stats)

Der Produktionsworkflow übernimmt `VITE_UMAMI_WEBSITE_ID` und `VITE_UMAMI_ENABLED` aus den GitHub-Variablen. Ohne gültige ID oder mit einem fehlenden bzw. anderen Flagwert als `true` ist Analytics aus. Die ID muss dem eigenen, privaten Website-Eintrag für `macromonitor.ewg-online.de` zugeordnet sein. Das Flag bleibt bis zur ausdrücklichen Freigabe unset oder `false`. Der erste aktivierte Produktionsbuild verlangt einen neuen Opt-in. Als Startdatum für die Löschfrist zählt erst die tatsächliche produktive Erfassung.

Die CSP wird beim Build als Meta-Policy vor den Ressourcen eingebettet. Der öffentlich geprüfte Nginx-Stand liefert für das statische Frontend `X-Frame-Options: DENY` und `X-Content-Type-Options: nosniff`. Express setzt Helmet auf den API-Antworten ein. Die neue Frontend-Policy erlaubt Skripte vom eigenen Ursprung und beschränkt externe Schrift-, Bild- und API-Dienste auf die verwendeten Ziele. Ein aktivierter Build erlaubt in `connect-src` zusätzlich nur den Umami-Collectorpfad. Die Meta-Referrer-Policy setzt für das Dokument `no-referrer`; der Umami-Request setzt die Policy zusätzlich direkt. [CSP-Meta-Policy und HTTP-Header](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP)

Die Browserfälle laufen mit `npx playwright install chromium` und `npm run test:consent`. Sie bilden einen aktivierten und einen deaktivierten Produktionsbuild mit einer synthetischen ID nach und fangen externe Requests ab. Die Live-CORS-Vorabfrage für MacroMonitors Origin und `Content-Type` wurde mit `204` beantwortet. Die Funktionsprobe mit der registrierten Website-ID erfolgt nach Freigabe. [Browser-Testfälle](../tests/browser/consent.spec.mjs)

## Vertragsnachweise und Löschung

Die dokumentierte Vertragskette und die bereits geprüften Registerbelege für die gemeinsame Umami-Instanz gelten als Referenz für Netlify (Collector, Ohio, USA) und Neon/Databricks (PostgreSQL, Frankfurt am Main). Die archivierten Fassungen werden über das zugriffsbeschränkte Exlingua-Repository referenziert. [Exlingua-Vertragsarchiv](https://github.com/vps-stack/exlingua-v4/blob/49f62b9917847cb5756f0f9b985daab86cbd5493/docs/compliance/README.md) · [Datenwege der gemeinsamen Umami-Instanz](https://github.com/vps-stack/exlingua-v4/blob/49f62b9917847cb5756f0f9b985daab86cbd5493/docs/operations/umami-production-release.md#datenübermittlungen)

1. Der Betreiber trägt den ersten Termin 23 Kalendermonate nach Erfassungsbeginn oder dem ältesten vorhandenen Datum in den Betriebskalender ein. Die Höchstfrist beträgt 24 Monate einschließlich Neons dokumentiertem Wiederherstellungsfenster von bis zu sechs Stunden.
2. Zum Termin Domain und ID im Dashboard mit dem Betriebsprotokoll abgleichen. **Reset Website** für den MacroMonitor-Eintrag ausführen, anschließend Statistiken und Reset-Datum kontrollieren. UTC-Zeitpunkt, ID, ausführende Person, Ergebnis und nächsten Termin protokollieren. Der nächste Rhythmus von 23 Monaten beginnt mit dem bestätigten Reset.
3. Vor der produktiven Anbindung einer wiederhergestellten Datenbank bereits ausgeführte Resets auf dem wiederhergestellten Stand nachholen und den ältesten verbleibenden Datenstand prüfen. Weitere Sicherungskopien und Exporte fallen ebenfalls unter die Höchstfrist. [Exlinguas Löschablauf und Wiederherstellungen](https://github.com/vps-stack/exlingua-v4/blob/49f62b9917847cb5756f0f9b985daab86cbd5493/docs/operations/umami-operations.md#neon-backups-und-wiederherstellungen)

## Offene Punkte für MacroMonitor

- Verantwortlichenangaben und erreichbaren Datenschutzkontakt in Datenschutzerklärung und Impressum vervollständigen. Prüfen, ob die über Ernährungsangaben oder Fotos verarbeiteten Informationen im konkreten Betrieb unter Art. 9 DSGVO fallen, und die nötige Rechtsgrundlage und Schutzmaßnahmen dokumentieren. [DSGVO, Art. 9 und 13](https://eur-lex.europa.eu/eli/reg/2016/679/oj)
- Produktiven MongoDB-Standort, Sicherungsfristen und Zugriffe sowie die Aufbewahrung in Nginx- und Backend-Protokollen belegen. Mehrere Backend-Fehlerpfade schreiben Fehlerobjekte. Bei Cloudinary die öffentliche Auslieferung von Nutzerbildern, die Fristen und den Umgang mit fehlgeschlagenen Bildlöschungen prüfen. Die bestehende Kontolöschung bestätigt den Erfolg selbst dann, wenn einzelne Cloudinary-Aufrufe fehlschlagen.
- Die dauerhafte Speicherung der letzten Kamera auf ihre Erforderlichkeit prüfen. Die bestehende Scanner-Bibliothek schreibt beim Öffnen des Scanners auch bei deaktiviertem Wiedererkennen einen lokalen Datensatz.
- Eigene Website-ID im Umami-Dashboard zuordnen und Produktionsfreigabe abwarten. Die Liste der öffentlichen Pfade und die deaktivierte Konfiguration nach der ersten Auslieferung verifizieren.
