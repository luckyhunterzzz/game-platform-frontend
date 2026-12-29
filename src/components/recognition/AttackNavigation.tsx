import { useMemo, useState } from 'react';
import type { Draft } from './AttackTable';
import type { VisualBatch } from './VisualBatch';
import { Original } from './ColumnPicker';
import { screenshotIndex } from './screenshotIndex';

export type Screenshots = {
  data:VisualBatch; files:File[]; original?:number; open:(index?:number)=>void; skip:boolean;
};

function Position({ru, value, setValue, count, jump, insert}:{
  ru:boolean; value:string; setValue:(value:string)=>void; count:number; jump:(i:number)=>void; insert:(i:number)=>void;
}) {
  const n = Number(value);
  const valid = Number.isInteger(n) && n >= 1 && n <= count+1;
  return <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
    <label>{ru?'Атака №':'Attack #'} <input type="number" min={1} max={count+1} value={value}
      className="w-20 rounded-lg border border-[var(--border)] bg-[var(--input-bg)] p-2"
      onChange={event=>setValue(event.target.value)} /></label>
    <button type="button" className="p-1 text-[var(--accent-text)] disabled:opacity-40"
      disabled={!valid || n>count} onClick={()=>jump(n-1)}>{ru?'Перейти':'Go to'}</button>
    <button type="button" className="rounded-lg bg-blue-600 px-3 py-2 text-white disabled:opacity-40"
      disabled={!valid} onClick={()=>insert(n-1)}>{ru?'+ Вставить':'+ Insert'} {valid && '№'+n}</button>
  </div>;
}

export default function AttackNavigation({ru, screenshots, rows, jump, insert, disabled}:{
  ru:boolean; screenshots?:Screenshots; rows:Draft[]; jump:(i:number)=>void; insert:(i:number)=>void; disabled:boolean;
}) {
  const [selected,setSelected] = useState(0);
  const [picked,setPicked] = useState<string>();
  const data = screenshots?.data, skip = screenshots?.skip;
  const pages = useMemo(()=>data ? screenshotIndex(data,rows,!!skip) : [],[data,rows,skip]);
  const current = screenshots?.original ?? selected;
  const page = pages[current];
  const file = screenshots?.files[current];
  const position = picked ?? String(page?.target ?? pages.slice(current+1).find(p=>p.first)?.first ?? rows.length+1);
  function close() {
    setPicked(undefined);
    setSelected(current);
    screenshots?.open(undefined);
  }
  const actions = <Position ru={ru} value={position} setValue={setPicked} count={rows.length}
    jump={i=>{close();jump(i);}} insert={i=>{close();insert(i);}}/>;
  return <fieldset disabled={disabled} className="flex min-w-0 flex-wrap items-center justify-center gap-2 border-b border-[var(--border)] p-2 text-sm">
    {screenshots && page && <>
      <select aria-label={ru?'Скриншоты и номера атак':'Screenshots and attack numbers'} value={current}
        className="max-w-full rounded-lg bg-[var(--input-bg)] p-2"
        onChange={e=>{setSelected(Number(e.target.value));setPicked(undefined);}}>
        {pages.map((p,i)=><option key={i} value={i}>
          {p.warning?'⚠ ':''}{ru?'Скрин':'Image'} {i+1} · {p.first ? '№'+p.first+'–'+p.last : '—'} ({p.marks.length})
        </option>)}
      </select>
      <button type="button" className="p-1 font-semibold text-[var(--accent-text)]"
        onClick={()=>screenshots.open(current)}>{ru?'Оригинал':'Original'}</button>
    </>}
    {actions}
    {screenshots?.original != null && page && file && <Original file={file} close={close} ru={ru}
      toolbar={<>
        <div className="mb-2 flex items-center justify-center gap-3">
          <button type="button" disabled={!current} className="px-3 disabled:opacity-30"
            onClick={()=>{setPicked(undefined);screenshots.open(current-1);}}>←</button>
          <span>{current+1} / {pages.length}</span>
          <button type="button" disabled={current===pages.length-1} className="px-3 disabled:opacity-30"
            onClick={()=>{setPicked(undefined);screenshots.open(current+1);}}>→</button>
        </div>
        {actions}
        <p className="mt-2 text-center text-xs">{ru?'Нажмите номер на снимке. Вставка сдвинет эту атаку и следующие на одну позицию.':
          'Pick a number on the image. Inserting shifts that attack and all later attacks down one.'}</p>
        {page.warning && <p className="text-center text-xs text-[var(--warning-text)]">
          {page.marks.some(m=>m.gap) ? (ru?'Возможный пропуск перед отмеченной строкой':'Possible gap before the marked row') :
            (ru?'Проверьте края снимка и номера атак':'Check image edges and attack numbers')}</p>}
      </>}>
      {page.marks.map(mark=><button type="button" key={mark.position} style={{top:mark.top+'%'}}
        onClick={()=>setPicked(String(mark.position))}
        className={'absolute left-0 -translate-y-1/2 rounded-r px-1 text-xs font-bold text-white sm:px-2 sm:py-0.5 '+
          (mark.gap || mark.partial?'bg-amber-800':'bg-blue-800')+(Number(position)===mark.position?' ring-2 ring-white':'')}>
        {mark.gap?'⚠ ':''}{mark.position}
      </button>)}
    </Original>}
  </fieldset>;
}
