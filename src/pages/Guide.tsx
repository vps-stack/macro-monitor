import { Link } from "react-router-dom";
import Navigation from "../components/Organisms/Navigation";
import styles from "./Guide.module.scss";

export default function Guide() {
   return (
      <main className={styles.guide}>
         <Navigation />
         <div className={styles.content}>
            <h1>Guide</h1>
            <Link to="/products">Back to Products</Link>
         </div>
      </main>
   );
}
