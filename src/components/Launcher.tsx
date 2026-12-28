/** Opens a page's own form. */
export function Launcher({ title, onOpen }: { title: string; onOpen: () => void }) {
  return (
    <button type="button" className="launcher" data-compose onClick={onOpen}>
      <b aria-hidden>+</b>
      <span>{title}</span>
    </button>
  );
}
