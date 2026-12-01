import type { LimitValues } from "../../../backend/src/models/limitValues";
import styles from "./OptionItem.module.scss";

type OptionProps = {
   name: keyof LimitValues;
   label: string;
   unit: "kcal/day" | "g/day" | "%";
   value: string;
   onChange: (name: keyof LimitValues, value: string) => void;
   dailyGrams?: number | null;
   note?: string;
   disabled: boolean;
};

export default function OptionItem({ name, label, unit, value, onChange, dailyGrams, note, disabled }: OptionProps) {
   const id = `limit-${name}`;

   return (
      <div className={styles.row}>
         <div>
            <label htmlFor={id}>{label}</label>
            {note && <p className={styles.note} id={`${id}-note`}>{note}</p>}
         </div>
         <div className={styles.field}>
            <input
               id={id}
               name={name}
               type="number"
               inputMode="decimal"
               min="0"
               step="any"
               value={value}
               onChange={(event) => onChange(name, event.target.value)}
               aria-describedby={`${id}-unit${note ? ` ${id}-note` : ""}`}
               disabled={disabled}
            />
            <span className={styles.unit} id={`${id}-unit`}>{unit}</span>
         </div>
         {dailyGrams !== undefined && (
            <span className={styles.amount}>
               {dailyGrams === null ? "—" : `${dailyGrams.toLocaleString("en-US")} g/day`}
            </span>
         )}
      </div>
   );
}
