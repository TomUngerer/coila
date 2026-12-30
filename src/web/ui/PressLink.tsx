import { useRef, type ComponentProps } from "react";
import { usePress } from "./usePress";

/** A link out of Coilà (maps, a website, a phone number) drawn as a button: it finishes its press before leaving. */
export default function PressLink({ href, ...rest }: Omit<ComponentProps<"a">, "ref" | "onClick" | "onPointerDown">) {
  const ref = useRef<HTMLAnchorElement>(null);
  const going = useRef(false);
  // The press over, the link is clicked again, for real this time: the browser opens it as it would any other.
  const press = usePress(() => { going.current = true; ref.current?.click(); going.current = false; });
  return (
    <a ref={ref} href={href} {...rest} data-down={press["data-down"]} onPointerDown={press.onPointerDown}
      onClick={(e) => {
        if (going.current || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        press.onClick();
      }} />
  );
}
