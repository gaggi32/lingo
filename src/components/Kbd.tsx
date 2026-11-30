/** A key cap, worn by a control to show the shortcut that also drives it. */
export function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="shrink-0 rounded border border-slate-900/[0.12] px-1 py-0.5 font-sans text-[10px] font-normal leading-none text-slate-400 dark:border-white/[0.14] dark:text-slate-500">
      {children}
    </kbd>
  );
}
