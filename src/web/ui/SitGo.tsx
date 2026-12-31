import { Segmented } from "./Field";
import Icon from "./Icon";
import { t } from "./i18n";

/** Sitting in or to go, the same two buttons everywhere a coffee is logged. */
export default function SitGo({ toGo, onChange }: { toGo: boolean; onChange: (toGo: boolean) => void }) {
  return (
    <div className="slab sit-go">
      <Segmented<"sit" | "go"> label={t("Sitting in or to go?")} value={toGo ? "go" : "sit"} onChange={(x) => onChange(x === "go")}
        options={[{ value: "sit", label: <><Icon name="coffee-cup" size={17} /> {t("Sitting in")}</> }, { value: "go", label: <><Icon name="takeaway" size={19} /> {t("To go")}</> }]} />
    </div>
  );
}
