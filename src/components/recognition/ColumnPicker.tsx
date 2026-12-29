import { useEffect, useRef, useState } from 'react';
import type { PercentCrop } from 'react-image-crop';
import type { Columns, VisualBatch } from './VisualBatch';

export function ColumnPicker({src,width,crop,columns,update,ru}:{src:string;width:number;crop:PercentCrop;
  columns?:Columns;update:(value?:Columns)=>void;ru:boolean}) {
  const [active,setActive]=useState(1);
  const values:Columns=columns ?? [Math.min(.4,crop.x/100),.471,.529,Math.max(.6,(crop.x+crop.width)/100)];
  const min=Math.ceil(width*Math.max([0,.30,.31,.56][active],(values[active-1]??-.01)+.008));
  const max=Math.floor(width*Math.min([.44,.69,.70,1][active],(values[active+1]??1.01)-.008));
  const current=Math.round(values[active]*width);
  function change(px:number) {
    const next:Columns=[...values];
    next[active]=Math.min(max,Math.max(min,px))/width;
    update(next);
  }
  const labels=ru?['Левый край','До очков','После очков','Правый край']:['Left edge','Before score','After score','Right edge'];
  return <details className="mb-3 rounded-xl border border-[var(--border)] p-3 text-sm">
    <summary className="cursor-pointer font-semibold">{ru?'Границы столбцов':'Column boundaries'} · {columns?(ru?'Вручную':'Manual'):(ru?'Авто':'Auto')}</summary>
    <p className="my-2">{ru?'Выберите линию и сдвиньте её ползунком. Настройки применятся ко всей очереди. В режиме «Авто» центр определяется отдельно на каждом снимке.':
      'Choose a line and adjust it for the entire batch. Auto detects the center separately on each image.'}</p>
    <div className="mx-auto max-w-xl">
      <div className="relative overflow-hidden" style={{aspectRatio:width+' / '+Math.max(1,width*.45)}}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={ru?'Предпросмотр столбцов':'Column preview'} className="absolute w-full" style={{transform:'translateY(-'+crop.y+'%)'}}/>
        {values.map((v,i)=><div key={i} style={{left:v*100+'%'}} className={'absolute inset-y-0 border-l-2 '+(!columns?'border-dashed border-white/60':active===i?'border-yellow-300':'border-sky-300')}/>)}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1 sm:grid-cols-4">
        {labels.map((label,i)=><button type="button" className="rounded border p-2 aria-pressed:bg-blue-500/20" key={label} aria-pressed={i===active}
          onClick={()=>setActive(i)}>{label} · {Math.round(values[i]*width)}</button>)}
      </div>
      <div className="flex items-center gap-2">
        <button type="button" className="size-11 text-xl" onClick={()=>change(current-1)}>−</button>
        <input type="range" className="min-w-0 flex-1" aria-label={labels[active]} min={min} max={max} value={current} onChange={e=>change(Number(e.target.value))}/>
        <button type="button" className="size-11 text-xl" onClick={()=>change(current+1)}>+</button>
        <button type="button" className="p-2 underline" onClick={()=>update(columns?undefined:values)}>
          {columns?(ru?'Авто':'Auto'):(ru?'Применить':'Apply')}</button>
      </div>
    </div>
  </details>;
}

export function Original({file,close,ru,toolbar,children}:{file:File;close:()=>void;ru:boolean;
  toolbar?:React.ReactNode;children?:React.ReactNode}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const image=useRef<HTMLImageElement>(null);
  useEffect(()=>{
    const url=URL.createObjectURL(file);
    if(image.current) image.current.src=url;
    if (!dialog.current?.open) dialog.current?.showModal();
    return ()=>URL.revokeObjectURL(url);
  },[file]);
  return <dialog ref={dialog} aria-label={file.name} onClose={close} className="m-auto max-h-[92svh] max-w-[96vw] overflow-auto rounded-xl bg-[var(--surface)] text-[var(--foreground)] backdrop:bg-black/70">
    <div className="sticky top-0 z-10 bg-[var(--surface)] p-2 text-sm">
      <button type="button" className="w-full break-all p-2" onClick={()=>dialog.current?.close()}>
        × {ru?'Закрыть':'Close'} · {file.name}</button>
      {toolbar}
    </div>
    <div className="relative mx-auto w-fit">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={image} alt={file.name} className={toolbar?'block w-[min(94vw,36rem)]':'block max-h-[80svh]'}/>
      {children}
    </div>
  </dialog>;
}

export function EdgeReview({data,open,ru}:{data:VisualBatch;open:(i:number)=>void;ru:boolean}) {
  const partial=data.rows.filter(r=>r.partial && !r.overlap);
  if(!partial.length && !data.issues.length) return null;
  return <details className="mb-2 rounded-lg bg-amber-500/10 p-3 text-sm text-[var(--warning-text)]">
    <summary className="cursor-pointer">
      {ru?'Обрезанные строки':'Clipped rows'} · {ru?'добавлено для проверки':'included for review'} {partial.length}
      {data.issues.length>0 && (ru?' · не добавлено ':' · omitted ')+data.issues.length}
    </summary>
    <div className="max-h-56 overflow-auto">
      {data.issues.map((v,i)=><div key={i} className="border-b py-2">
        {ru?'Неполная строка не добавлена. При необходимости вставьте её вручную.':'Incomplete row omitted. Insert manually if needed.'}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={v.picture} alt="" className="max-h-10"/>
        <button type="button" className="mr-3 underline" onClick={()=>open(v.file)}>
          {ru?'Снимок':'Image'} №{v.file+1}</button>
      </div>)}
      {partial.map(r=><button key={r.file+r.source} type="button" className="block break-all py-2 underline" onClick={()=>open(r.file)}>
        {ru?'Проверьте обрезанную строку':'Check partial row'} · {r.source}</button>)}
    </div>
  </details>;
}
