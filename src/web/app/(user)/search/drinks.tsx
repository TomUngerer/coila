import { useQueryClient } from "@tanstack/react-query";
import { router } from "../../../router";
import { DrinkPicker } from "../../../ui/pickers";

/** Pick a coffee for a past visit. */
export default function SearchDrinks() {
  const queryClient = useQueryClient();
  return (
    <div className="page picker">
      <DrinkPicker onPick={(d) => { queryClient.setQueryData(["selected", "drink"], d); router.back(); }} />
    </div>
  );
}
