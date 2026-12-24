import type { LucideIcon } from "lucide-react";
import { Plus } from "lucide-react";

/** Opens a page's own form. Without onOpen it only says why it can't yet. */
export function Launcher({ icon: Icon, title, hint, onOpen }: { icon: LucideIcon; title: string; hint: string; onOpen?: () => void }) {
  const inside = (
    <>
      <i aria-hidden>
        <Icon size={21} />
      </i>
      <span>
        <b>{title}</b>
        <small>{hint}</small>
      </span>
      {onOpen ? <Plus size={20} aria-hidden /> : null}
    </>
  );
  if (!onOpen) return <div className="launcher">{inside}</div>;
  return (
    <button type="button" className="launcher" data-compose onClick={onOpen}>
      {inside}
    </button>
  );
}
