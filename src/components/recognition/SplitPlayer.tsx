import { useState } from 'react';
import { opposite, type Team } from './war';
import type { Draft } from './AttackTable';

export default function SplitPlayer({rows,ru,apply}:{rows:Draft[];ru:boolean;apply:(rows:Draft[])=>void}) {
  const [team,setTeam]=useState<Team>('BLUE');
  const [name,setName]=useState('');
  const [next,setNext]=useState('');
  const [selected,setSelected]=useState<number[]>([]);
  function field(row:Draft) { return row.team===team ? 'leftName' : 'rightName'; }
  const names=[...new Set(rows.filter(r=>r.team).map(r=>r[field(r)].trim()).filter(Boolean))].sort();
  const target=next.trim();
  const matches=rows.flatMap((r,i)=>r.team && name && r[field(r)].trim()===name ? [i] : []);
  const control='min-w-0 max-w-full rounded-lg border border-[var(--border)] bg-[var(--input-bg)] p-2';
  return <div className="space-y-2 p-3 text-sm">
    <div className="grid gap-2 sm:grid-cols-3">
      <select className={control} value={team} aria-label={ru?'Альянс':'Team'} onChange={()=>{
        setTeam(opposite(team));setName('');setSelected([]);
      }}>
        <option value="BLUE">{ru?'Наш альянс':'Our team'}</option>
        <option value="RED">{ru?'Соперник':'Opponent'}</option>
      </select>
      <select className={control} aria-label={ru?'Исходный ник':'Original name'} value={name}
        onChange={e=>{setName(e.target.value);setSelected([]);}}>
        <option value="">{ru?'Выберите ник':'Choose player'}</option>
        {names.map(n=><option key={n}>{n}</option>)}
      </select>
      <input className={control} maxLength={128} placeholder={ru?'Новый ник':'New name'} value={next}
        onChange={e=>setNext(e.target.value)}/>
    </div>
    {target && names.includes(target) && <p role="alert">{ru?'Этот ник уже есть в команде.':'Name already in use.'}</p>}
    {matches.map(i=>{
      const r=rows[i];
      return <label key={i} className="flex items-center gap-2 border-b border-[var(--border)] py-2">
        <input type="checkbox" checked={selected.includes(i)}
          onChange={e=>setSelected(e.target.checked?[...selected,i]:selected.filter(j=>j!==i))}/>
        <span className="break-all">#{i+1} · {r.team===team?(ru?'Атака':'Attack'):(ru?'Оборона':'Defense')} · <bdi>{r.leftName}</bdi> → {r.score} → <bdi>{r.rightName}</bdi></span>
      </label>;
    })}
    <p>{ru?'Выберите записи для переноса. Изменения вступят в силу после сохранения таблицы.':'Select records to transfer. Save the table to confirm.'}</p>
    <button type="button" className="rounded-lg bg-blue-600 px-3 py-2 text-white disabled:opacity-40"
      disabled={!target || names.includes(target) || !selected.length || selected.length===matches.length}
      onClick={()=>apply(rows.map((r,i)=>selected.includes(i)?{...r,[field(r)]:target,
        [field(r)==='leftName'?'leftPattern':'rightPattern']:null}:r))}>
      {ru?'Перенести':'Move'} · {selected.length}
    </button>
  </div>;
}
