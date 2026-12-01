import { useContext, useEffect, useState, type FormEvent } from "react";
import type { LimitValues } from "../../backend/src/models/limitValues";
import Button from "../components/Atoms/Button";
import OptionItem from "../components/Molecules/OptionItem";
import Navigation from "../components/Organisms/Navigation";
import { OptionContext } from "../context/OptionContext";
import { createOptions, getAllOptions, updateOptions } from "../services/api";
import {
   defaultInputs,
   limitsPayload,
   MACRONUTRIENTS,
   macroTotal,
   parseLimitInputs,
   previewGrams,
   savedInputs,
   validateLimits,
} from "./optionsForm";
import styles from "./Options.module.scss";

const macroLabels = {
   carbohydrates: "Carbohydrates",
   fat: "Fat",
   protein: "Protein",
};

type Feedback = { type: "error" | "success"; message: string };

export default function Options() {
   const { options, setOptionsData } = useContext(OptionContext);
   const optionsId = options?._id;
   const [loadStatus, setLoadStatus] = useState<"loading" | "ready" | "error">("loading");
   const [loadAttempt, setLoadAttempt] = useState(0);
   const [draft, setDraft] = useState<ReturnType<typeof savedInputs> | null>(null);
   const [isSaving, setIsSaving] = useState(false);
   const [feedback, setFeedback] = useState<Feedback | null>(null);

   useEffect(() => {
      if (optionsId) return;

      let active = true;
      async function loadOptions() {
         try {
            const [saved] = await getAllOptions();
            if (!active) return;

            if (saved) setOptionsData?.(saved);
            setLoadStatus("ready");
         } catch {
            if (active) setLoadStatus("error");
         }
      }

      void loadOptions();
      return () => { active = false; };
   }, [optionsId, loadAttempt, setOptionsData]);

   const isReady = Boolean(optionsId) || loadStatus === "ready";
   const inputs = draft ?? (options?._id ? savedInputs(options) : defaultInputs);
   const values = parseLimitInputs(inputs);
   const total = macroTotal(values);
   const isComplete = total === 100;

   function handleInputChange(name: keyof LimitValues, value: string) {
      setFeedback(null);
      setDraft((current) => ({ ...(current ?? inputs), [name]: value }));
   }

   function handleResetDefaults() {
      setFeedback(null);
      setDraft(defaultInputs);
   }

   async function handleSave(event: FormEvent<HTMLFormElement>) {
      event.preventDefault();
      if (!isReady || isSaving) return;

      const error = validateLimits(values);
      if (error) {
         setFeedback({ type: "error", message: error });
         return;
      }

      setFeedback(null);
      setIsSaving(true);
      try {
         const id = optionsId || (await getAllOptions())[0]?._id;
         const payload = limitsPayload(values);
         const { data } = id
            ? await updateOptions({ ...payload, id })
            : await createOptions(payload);

         if (!data?._id) throw new Error("Missing saved limit values");
         setOptionsData?.(data);
         setDraft(null);
         setFeedback({ type: "success", message: "Limit values saved." });
      } catch {
         setFeedback({ type: "error", message: "Could not save your limit values. Please try again." });
      } finally {
         setIsSaving(false);
      }
   }

   const fieldProps = { onChange: handleInputChange, disabled: isSaving };

   return (
      <main className={styles.options}>
         <Navigation />
         <h1>Options</h1>
         <div className={styles.content}>
            {!isReady && (
               loadStatus === "error" ? (
                  <div className={styles.loading}>
                     <p className={styles.error} role="alert">Could not load your limit values.</p>
                     <Button
                        label="Try again"
                        type="button"
                        appearance="typeB"
                        onClick={() => {
                           setLoadStatus("loading");
                           setLoadAttempt((attempt) => attempt + 1);
                        }}
                     />
                  </div>
               ) : (
                  <p className={styles.loading} role="status">Loading limit values...</p>
               )
            )}
            {isReady && (
               <form className={styles.form} onSubmit={handleSave} noValidate>
                  <section className={styles.card}>
                     <h2>Daily targets</h2>
                     <OptionItem name="calories" label="Calories" unit="kcal/day" value={inputs.calories} {...fieldProps} />
                     <OptionItem name="salt" label="Salt" unit="g/day" value={inputs.salt} {...fieldProps} />
                  </section>

                  <section className={styles.card}>
                     <h2>Macronutrient split</h2>
                     {MACRONUTRIENTS.map((name) => (
                        <OptionItem
                           key={name}
                           name={name}
                           label={macroLabels[name]}
                           unit="%"
                           value={inputs[name]}
                           dailyGrams={previewGrams(values, name)}
                           {...fieldProps}
                        />
                     ))}
                     <div className={styles.total}>
                        <span>Total</span>
                        <output
                           className={isComplete ? styles.complete : styles.incomplete}
                           htmlFor={MACRONUTRIENTS.map((name) => "limit-" + name).join(" ")}
                           aria-label="Macronutrient total"
                        >
                           {total}%{!isComplete && " / 100%"}
                        </output>
                     </div>
                  </section>

                  <section className={styles.card}>
                     <h2>Saturated fat &amp; sugar</h2>
                     <OptionItem
                        name="saturatedFat"
                        label="Saturated fat"
                        unit="%"
                        value={inputs.saturatedFat}
                        dailyGrams={previewGrams(values, "saturatedFat")}
                        note="Counts toward your fat target."
                        {...fieldProps}
                     />
                     <OptionItem
                        name="sugar"
                        label="Sugar"
                        unit="%"
                        value={inputs.sugar}
                        dailyGrams={previewGrams(values, "sugar")}
                        note="Counts toward your carbohydrate target."
                        {...fieldProps}
                     />
                  </section>

                  <div className={styles.actions}>
                     {feedback && (
                        <p
                           className={styles[feedback.type]}
                           role={feedback.type === "error" ? "alert" : "status"}
                        >
                           {feedback.message}
                        </p>
                     )}
                     <button
                        type="button"
                        className={styles.resetButton}
                        onClick={handleResetDefaults}
                        disabled={isSaving}
                     >
                        Reset to defaults
                     </button>
                     <Button
                        label={isSaving ? "Saving..." : "Save"}
                        type="submit"
                        appearance="typeB"
                        disabled={isSaving}
                     />
                  </div>
               </form>
            )}
         </div>
      </main>
   );
}
