import { useId, useState } from 'react';

export type RosterEntry = { name: string; accounts: number; attacks: number; limit: number; aliases: string[] };

function key(name: string) {
  return name.normalize('NFKC').toLowerCase().replace(/\s/g, '').replace(/[асеорху]/g,
    letter => 'aceopxy'['асеорху'.indexOf(letter)]);
}

function distance(a: string, b: string) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row.push(Math.min(row[j - 1] + 1, prev[j] + 1, prev[j - 1] + Number(a[i - 1] !== b[j - 1])));
    }
    prev = row;
  }
  return prev[b.length];
}

export function closest(name: string, names: string[]) {
  const text = key(name);
  let best = Math.min(3, Math.ceil(text.length / 4));
  let match = '';
  for (const candidate of names) {
    const other = key(candidate);
    if (Math.abs(other.length - text.length) > best) continue;
    const diff = distance(text, other);
    if (diff > best) continue;
    if (match && diff === best) continue;
    best = diff;
    match = candidate;
  }
  return match;
}

export default function NicknameField({ value, names, onChange, label, ru, className, title, known }: {
  known?: string[];
  value: string; names: string[]; onChange: (value: string, selected?: boolean) => void; label: string;
  ru: boolean; className: string; title: string;
}) {
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const id = useId();
  const [typing,setTyping] = useState(false);
  const query = typing ? key(value) : '';
  const sorted = (items:string[]) => open ? [...new Set(items)].filter(name => name && key(name).includes(query))
    .sort((a, b) => a.localeCompare(b, ru ? 'ru' : 'en', { sensitivity: 'base', numeric: true })) : [];
  const first = sorted(known ?? []);
  const options = [...first,...sorted(names).filter(n => !first.includes(n))];
  if (open && !options.length && value) {
    const similar = closest(value, names);
    if (similar) options.push(similar);
  }
  function choose(name: string) {
    onChange(name, true);
    setOpen(false);
  }
  return <div className="min-w-0 flex-1">
    <input role="combobox" aria-expanded={open && !!options.length} aria-controls={id} aria-label={label}
      aria-autocomplete="list" aria-activedescendant={options[cursor] ? id + cursor : undefined}
      autoComplete="off" spellCheck={false} value={value} maxLength={128} title={title}
      className={className} placeholder={ru ? 'Введите имя' : 'Enter name'}
      onFocus={e => { setTyping(false); setOpen(true); setCursor(0); e.currentTarget.select(); }}
      onClick={() => setOpen(true)} onBlur={() => setOpen(false)}
      onChange={e => { setTyping(true); setCursor(0); setOpen(true); onChange(e.target.value); }}
      onKeyDown={e => {
        if (e.key === 'Escape') setOpen(false);
        if (e.key === 'Enter' && options[cursor]) { e.preventDefault(); choose(options[cursor]); }
        if (options.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
          e.preventDefault();
          const next = (cursor + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
          setCursor(next);
          document.getElementById(id + next)?.scrollIntoView({ block: 'nearest' });
        }
      }} />
    {open && options.length > 0 && <div role="listbox" id={id} className="mt-1 max-h-36 overflow-auto rounded-xl border border-[var(--border)] bg-[var(--surface-strong)] p-1 shadow-lg">
      {options.map((name, i) => <div key={name}>
        {known && (i === 0 || i === first.length) && <div className="border-t border-[var(--border)] p-2 text-xs opacity-70">
          {i < first.length ? (ru?'Альянс':'Alliance') : (ru?'Текущая война':'Current war')}
        </div>}
        <button type="button" tabIndex={-1} role="option" id={id + i}
        aria-selected={i === cursor} onMouseDown={e => e.preventDefault()} onClick={() => choose(name)}
        className="block w-full rounded-lg px-2 py-1.5 text-left text-xs [overflow-wrap:anywhere] hover:bg-blue-500/15 aria-selected:bg-blue-500/15"><bdi>{name}</bdi></button></div>)}
    </div>}
  </div>;
}
