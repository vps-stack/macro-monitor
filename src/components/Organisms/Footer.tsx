import Logo from "../Atoms/Logo";
import styles from "./Footer.module.scss";
import { Link } from "react-router-dom";
import { openPrivacySettings } from "../../consent/cookieConsent";

export default function Footer() {
  function getYear(){
    return new Date().getFullYear();
  }
  return (
    <footer className={styles.footer}>
      <div className={styles.container}>
        <div className={styles.grid}>
          <div className={styles.brand}>
            <Logo />
            <p className={styles.tagline}>
              Your personal nutrition tracking companion
            </p>
          </div>

          <div className={styles.links}>
            <h4>Product</h4>
            <ul>
              <li>Features</li>
              <li>How It Works</li>
              <li>Pricing</li>
              <li>FAQ</li>
            </ul>
          </div>

          {/* <div className={styles.links}>
            <h4>Company</h4>
            <ul>
              <li>About Us</li>
              <li>Blog</li>
              <li>Careers</li>
              <li>Contact</li>
            </ul>
          </div> */}

          <div className={styles.links}>
            <h4>Legal</h4>
            <ul>
              <li><Link to="/imprint">Imprint</Link></li>
              <li><Link to="/privacy">Privacy Policy</Link></li>
              <li><button type="button" onClick={openPrivacySettings}>Privacy settings</button></li>
            </ul>
          </div>
        </div>

        <div className={styles.bottom}>
          <p>&copy; {getYear()} MacroMonitor. All rights reserved.</p>
          <div className={styles.social}>
          </div>
        </div>
      </div>
    </footer>
  );
}
