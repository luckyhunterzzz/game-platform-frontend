export default function HeroBetaBadge({ className = '', compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span
      className={`pointer-events-none inline-flex shrink-0 items-center rounded-md border border-amber-100/70 bg-amber-400 font-extrabold leading-none tracking-wide text-amber-950 shadow-sm ${compact ? 'px-1 py-0.5 text-[9px]' : 'px-2 py-1 text-[11px]'} ${className}`}
    >
      BETA
    </span>
  );
}
