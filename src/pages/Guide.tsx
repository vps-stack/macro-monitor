import Navigation from "../components/Organisms/Navigation";
import productsIllustration from "../assets/images/guide-products.png";
import balanceIllustration from "../assets/images/guide-balance.png";
import archiveIllustration from "../assets/images/guide-archive.png";
import styles from "./Guide.module.scss";

export default function Guide() {
   return (
      <main className={styles.guide}>
         <Navigation />
         <div className={styles.content}>
            <header className={styles.intro}>
               <h1>Guide</h1>
               <p>
                  MacroMonitor helps you build a list of foods and meals, track the calories and
                  nutrients in the portions you eat, and save daily totals for later.
               </p>
            </header>

            <div className={styles.sections}>
               <section className={styles.card}>
                  <img
                     className={styles.illustration}
                     src={productsIllustration}
                     alt=""
                     width={256}
                     height={256}
                  />
                  <h2>Products</h2>
                  <ol className={styles.steps}>
                     <li>
                        <strong>Add a product.</strong> In <strong>New Food Item</strong>, look up
                        a product by name, scan its barcode, or enter its nutrition values per
                        100 g manually. Check the values and choose <strong>Add to list</strong>.
                     </li>
                     <li>
                        <strong>Create a menu.</strong> Enter the ingredient amounts in the
                        product list's <strong>g</strong> fields. Choose <strong>Create menu</strong>{" "}
                        to fill the form with the combined nutrition values. Name the menu and
                        choose <strong>Add to list</strong> to save it for reuse.
                     </li>
                     <li>
                        <strong>Record what you ate.</strong> Enter the grams you ate next to each
                        product, then choose <strong>+</strong> to send those portions to{" "}
                        <strong>Balance</strong>. For a menu saved with <strong>Create menu</strong>,
                        enter 100 to log the full saved portion or 50 to log half.
                     </li>
                  </ol>
               </section>

               <section className={styles.card}>
                  <img
                     className={styles.illustration}
                     src={balanceIllustration}
                     alt=""
                     width={256}
                     height={256}
                  />
                  <h2>Balance</h2>
                  <p>
                     <strong>Daily intake</strong> shows your total calories and nutrients.{" "}
                     <strong>Consumption</strong> lists the individual portions and their amounts.
                     The percentages compare your calories and salt with their daily limits.
                     The other percentages compare the share of calories from each nutrient with
                     the share set in <strong>Options</strong>.
                  </p>
                  <p>
                     When you finish logging for the day, choose <strong>Archivate</strong> to save
                     the totals. Then choose <strong>Reset</strong> to clear the current log for
                     the next day.
                  </p>
               </section>

               <section className={styles.card}>
                  <img
                     className={styles.illustration}
                     src={archiveIllustration}
                     alt=""
                     width={256}
                     height={256}
                  />
                  <h2>Archive</h2>
                  <p>
                     Browse saved totals by date, including total weight, calories and nutrients.
                     Use <strong>x</strong> on an entry to remove it. <strong>Reset</strong> on this
                     page clears the entire archive.
                  </p>
               </section>

               <section className={styles.card}>
                  <h2>Options</h2>
                  <p>
                     Open <strong>Options</strong> from the menu or use the gear icon on desktop.
                     The daily values you set here are used in <strong>Balance</strong>.
                  </p>
                  <dl className={styles.limits}>
                     <div>
                        <dt>Calories</dt>
                        <dd>Enter your daily energy limit in kcal. The value must be above 100.</dd>
                     </div>
                     <div>
                        <dt>Carbohydrates, Fat and Protein</dt>
                        <dd>
                           Enter each share of your daily calories as a decimal. For example,
                           0.50 means 50%. The three shares must add up to 1.00.
                        </dd>
                     </div>
                     <div>
                        <dt>Saturated fat and Sugar</dt>
                        <dd>
                           Use the same decimal scale. Saturated fat counts within the fat share,
                           and sugar counts within the carbohydrate share. Each can be at most
                           equal to its respective share.
                        </dd>
                     </div>
                     <div>
                        <dt>Salt</dt>
                        <dd>Enter your daily salt limit in grams.</dd>
                     </div>
                  </dl>
                  <p>
                     Fill in all seven fields with positive values and select <strong>Save</strong>.
                     MacroMonitor converts the energy shares to daily amounts in grams.
                  </p>
               </section>
            </div>
         </div>
      </main>
   );
}
