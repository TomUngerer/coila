import { format } from "date-fns";

/** An opening hour as it comes from the database, "09:00". */
export const time = (hhmm: string) => format(new Date(`1991-06-09T${hhmm}`), "HH:mm");
