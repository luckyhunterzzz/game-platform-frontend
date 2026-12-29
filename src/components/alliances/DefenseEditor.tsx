import { useEffect, useRef, useState } from 'react';
import { useApi } from '@/lib/use-api';
import { ask } from './ask';
import DefenseHeroModal from './DefenseHeroModal';
import { Trash2 } from 'lucide-react';
import ScanProgress, {scanError} from '../recognition/ScanProgress';
import { retryScan, scannerBusy } from '../recognition/retryScan';
import { closest } from '../recognition/NicknameField';
import type { Team } from '../recognition/war';

type Hero = { id: number; slug: string; ru?: string; en?: string; costume: boolean; costumeIndex?: number; url?: string };
type Saved = { name: string; ids: number[]; revision: string | null; ambiguous: boolean };
type Slot = { x:number; y:number; width:number; height:number; matches:{id:number; similarity:number}[] };
type Scan = { nickname:string; signature:string; slots:Slot[]; x:number; y:number; width:number; height:number };
type Draft = { name:string; ids:number[]; scan?:Scan; picture?:string; suggested?:string; target?:string };
type Props = { path:string; team:Team; history:string; names:string[]; ru:boolean; manage:boolean; capacity:number; accountVersion?:number };
const button = 'rounded-lg border border-[var(--border)] px-3 py-2 text-sm hover:border-blue-500 disabled:opacity-50';
const field = 'w-full min-w-0 rounded-lg border border-[var(--border)] bg-[var(--input-bg)] p-2 text-sm';
const normalize = (s:string) => s.normalize('NFKC').toLowerCase().replace(/\s/g,'');
const title = (h:Hero,ru:boolean) => ((ru?h.ru:h.en)||h.en||h.ru||h.slug) +
  (h.costume ? (ru?' · Костюм ':' · Costume ')+(h.costumeIndex??'') : '');

function Portrait({ hero,ru }: {hero?:Hero;ru:boolean}) {
  if (!hero?.url) return <span className="grid size-9 place-items-center rounded bg-slate-500/20">?</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img alt={title(hero,ru)} title={title(hero,ru)} src={hero.url} loading="lazy"
    className="size-9 shrink-0 rounded object-cover" />;
}

export function DefensePortrait({ hero, ru, select }: { hero?: Hero; ru: boolean; select: (slug: string) => void }) {
  if (!hero?.slug) return <Portrait hero={hero} ru={ru}/>;
  return <button type="button" aria-label={title(hero,ru)} aria-haspopup="dialog"
    className="rounded hover:ring-2 hover:ring-blue-400 focus-visible:ring-2 focus-visible:ring-blue-400"
    onClick={() => select(hero.slug)}>
    <Portrait hero={hero} ru={ru}/>
  </button>;
}

export function useDefenses({path,team,history,names,ru,manage,capacity,accountVersion}:Props) {
  const { apiJson,apiPostFormData,apiPostJson,apiPutJson } = useApi();
  const base = path+'/defenses';
  const endpoint = base+'?team='+team;
  const [data,setData] = useState<{ heroes:Hero[]; saved:Saved[] }>();
  const [rows,setRows] = useState<Draft[]>([]);
  const [busy,setBusy] = useState('');
  const [progress,setProgress]=useState<{total:number;done:number}>();
  const [issues,setIssues]=useState<string[]>([]);
  const [retryFiles,setRetryFiles]=useState<File[]>([]);
  const rowNodes=useRef<(HTMLDivElement|null)[]>([]);
  const [errorsOnly,setErrorsOnly]=useState(false);
  const [notice,setNotice] = useState('');
  const [failed,setFailed] = useState(false);
  const [reload,setReload] = useState(0);
  const [pick,setPick] = useState<{row:number;slot:number}>();
  const [query,setQuery] = useState('');
  const request = useRef<AbortController|null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const editor = useRef<HTMLDialogElement>(null);
  const [manual,setManual] = useState<Draft>();
  const [slug,setSlug] = useState('');
  const [dragging,setDragging] = useState(false);
  function openEditor(name:string, saved?:Saved) {
    setNotice('');
    setManual({name,ids:saved?.ids??[0,0,0,0,0],target:saved?.revision??'new'});
    editor.current?.showModal();
  }
  useEffect(()=>{
    if (!history) return;
    const controller = new AbortController();
    const options = {signal:controller.signal,cache:'no-store' as const};
    Promise.all([apiJson<Hero[]>(base+'/heroes',options),apiJson<Saved[]>(endpoint,options)])
      .then(([heroes,saved])=>{if (!controller.signal.aborted) setData({heroes,saved});})
      .catch(()=>{if (!controller.signal.aborted) setFailed(true);});
    return ()=>controller.abort();
  },[apiJson,base,endpoint,history,reload,accountVersion]);
  useEffect(()=>()=>request.current?.abort(),[]);
  const heroes = new Map(data?.heroes.map(h=>[h.id,h] as const));
  const lineups = (name:string) => data?.saved.filter(d=>d.name===name && d.ids.length===5) ?? [];
  const shared = (name:string) => data?.saved.some(d=>d.name===name && d.ambiguous) ||
    lineups(name).length + rows.filter(r=>r.name===name && (r.target==='new' || (!r.target && !lineups(name).length))).length > 1;
  const warning = ru?'Один ник у нескольких аккаунтов. Нельзя определить, какую оборону атаковали, поэтому эти составы не учитываются в общей статистике оборон.'
    :'Multiple accounts share this name. We cannot identify which lineup was attacked, so these lineups are excluded from defense statistics.';
  const valid = names.filter(n=>!/^(unknown|неизвестный|неизвестно|\?{1,3})$/i.test(n));
  const options = [...valid].sort((a,b)=>a.localeCompare(b,ru?'ru':'en',{numeric:true}));
  const used=new Set([...rows.map(r=>r.name),...(data?.saved.filter(s=>s.ids.length).map(s=>s.name)??[])]);
  const unused=options.filter(n=>!used.has(n));
  const playerOptions=<>
    {!!unused.length && <optgroup label={ru?'Без обороны':'Unassigned'}>
      {unused.map(n=><option key={n} value={n}>{n}</option>)}
    </optgroup>}
    {!!unused.length && <option disabled value="__divider__">────────────</option>}
    <optgroup label={ru?'Все игроки':'All players'}>{options.map(n=><option key={n} value={n}>{n}</option>)}</optgroup>
  </>;
  const filled = valid.reduce((sum,n)=>sum+lineups(n).length,0);
  function edit(i:number, patch:Partial<Draft>) {
    setRows(old=>old.map((row,j)=>i===j?{...row,...patch}:row));
  }
  async function scan(files:File[]) {
    if (!files.length || busy || request.current) return;
    const controller = new AbortController();
    const {signal} = controller;
    request.current = controller;
    setProgress({total:0,done:0});
    setIssues([]);
    setRetryFiles([]);
    setNotice('');
    setBusy(ru?'Подготовка портретов…':'Preparing portraits…');
    try {
      let ready = false;
      while (!ready) {
        signal.throwIfAborted();
        const page = await apiPostJson<object,{ready:boolean;loaded:number;skipped:number}>(base+'/prepare',{}, {signal});
        setBusy((ru?'Подготовка превью · ':'Preparing previews · ')+page.loaded);
        ready = page.ready;
        if (ready && page.skipped) setNotice((ru?'Недоступно превью · ':'Unavailable previews · ')+page.skipped);
      }
      const drafts:Draft[] = [];
      const failures:string[]=[];
      for (const [i,file] of files.entries()) {
        signal.throwIfAborted();
        setProgress({total:files.length,done:i});
        setBusy(`${file.name} · ${i+1}/${files.length}`);
        try {
        if(!['image/png','image/jpeg'].includes(file.type)){
          failures.push(file.name+' · '+(ru?'Нужен PNG или JPEG':'Use PNG or JPEG'));
          continue;
        }
        const body = new FormData();
        body.append('file',file);
        const scans = await retryScan(()=>apiPostFormData<Scan[]>(base+'/scan?team='+team,body,{signal}),signal,
          n=>setBusy(n?(ru?'Сканер занят. Автоповтор ':'Scanner busy. Retry ')+n+'/3':file.name));
        if(!scans.length) throw new Error('No defenses');
        const bitmap = await createImageBitmap(file);
        try {
          for (const item of scans) {
            const canvas = document.createElement('canvas');
            const bottom = item.slots[0].y+item.slots[0].height;
            canvas.width = item.width;
            canvas.height = bottom-item.y;
            canvas.getContext('2d')!.drawImage(bitmap,item.x,item.y,item.width,canvas.height,0,0,item.width,canvas.height);
            const exact = valid.filter(n=>normalize(n)===normalize(item.nickname));
            const name = exact.length===1 ? exact[0] : '';
            const ids = item.slots.map(slot=>slot.matches[0]?.id??0);
            drafts.push({name,ids,scan:item,picture:canvas.toDataURL(),
              suggested:!name && item.nickname ? closest(item.nickname,valid) : ''});
          }
        } finally { bitmap.close(); }
        } catch(reason) {
          signal.throwIfAborted();
          failures.push(file.name+' · '+scanError(reason,ru,true));
          if (scannerBusy(reason)) {
            setRetryFiles(files.slice(i));
            break;
          }
        }
      }
      signal.throwIfAborted();
      setIssues(failures);
      setProgress(failures.length?undefined:{total:files.length,done:files.length});
      setErrorsOnly(false);
      setRows(old=>[...old,...drafts]);
    } catch {
      setProgress(undefined);
      if (!signal.aborted) setIssues([ru?'Не удалось подготовить превью героев. Повторите позже.':'Could not prepare hero previews. Try again later.']);
    } finally {request.current=null;setBusy('');}
  }

  async function save(changes:Draft[], operation:'save'|'delete'|'block'='save') {
    if (busy) return;
    if (!manual && (operation!=='save' || changes.some(d=>lineups(d.name).length || shared(d.name)))) {
      const message = operation==='block' ? (ru?'Отметить совпадение ников? Составы сохранятся.':'Mark as shared? Lineups will be kept.')
        : operation==='delete' ? (ru?'Удалить состав или снять отметку?':'Remove this lineup or ambiguity marker?')
        : (ru?'Сохранить выбранные составы?':'Save selected lineups?') +
          (changes.some(d=>shared(d.name))?'\n'+warning:'');
      if (!await ask(ru,message)) return;
    }
    setBusy(ru?'Сохранение…':'Saving…');
    setProgress(undefined);
    setNotice('');
    try {
      const edits = changes.map(d=>({name:d.name,revision:d.target==='new'?null:d.target??null,
        append:d.target==='new'||changes.some(other=>other!==d && other.name===d.name),
        ids:operation==='save'?d.ids:null,ambiguous:operation==='block',signature:d.scan?.signature??null}));
      await apiPutJson<object,void>(endpoint,{history,edits});
      if (manual) {
        editor.current?.close();
        setManual(undefined);
      } else if (operation==='save') setRows([]);
      setData(undefined);
      setReload(n=>n+1);
      setNotice(ru?'Изменения сохранены.':'Changes saved.');
    } catch {setNotice(ru?'Не удалось сохранить. Проверьте ники и актуальность истории.':'Save failed. Check names and history revision.');}
    finally {setBusy('');}
  }

  function problem(d:Draft) {
    const errors:string[]=[];
    if(!valid.includes(d.name)) errors.push(ru?'Выберите игрока':'Choose a player');
    if(!d.target && lineups(d.name).length) errors.push(ru?'Выберите добавление или замену':'Select add or replace');
    if(d.target && d.target!=='new'){
      if(!lineups(d.name).some(s=>s.revision===d.target)) errors.push(ru?'Заново выберите состав':'Select lineup again');
      if(rows.some(r=>r!==d && r.target===d.target)) errors.push(ru?'Этот состав заменяется дважды':'Duplicate replacement');
    }
    const missing=[1,2,3,4,5].filter(n=>!heroes.has(d.ids[n-1]));
    if(missing.length) errors.push((ru?'Выберите героя на позиции ':'Choose a hero in slot ')+missing.join(', '));
    if(d.ids.length!==5) errors.push(ru?'Нужно пять позиций':'Five slots required');
    return errors.join(' · ');
  }
  const problems=rows.map(problem);
  const badCount=problems.filter(Boolean).length;
  const overLimit=rows.length>30 || filled+rows.filter(r=>!r.target||r.target==='new').length>30;
  const choices = pick ? rows[pick.row]?.scan?.slots[pick.slot]?.matches??[] : [];
  function choose(id:number) {
    if (!pick) return;
    if (pick.row===-1 && manual) {
      setManual({...manual,ids:manual.ids.map((v,j)=>j===pick.slot?id:v)});
    } else {
      edit(pick.row,{ids:rows[pick.row].ids.map((v,j)=>j===pick.slot?id:v)});
    }
    dialog.current?.close();
    setPick(undefined);
  }
  const panel = failed ? <button className={button} onClick={()=>{setFailed(false);setReload(n=>n+1);}}>
    {ru?'Повторить загрузку оборон':'Retry defense loading'}</button> : !data ?
    <p>{ru?'Загрузка составов…':'Loading lineups…'}</p> :
    <section data-war-scroll className="@container space-y-3 text-sm">
      {slug && <DefenseHeroModal key={slug+ru} slug={slug} ru={ru} close={()=>setSlug('')} select={setSlug}/>}
      <strong>{team==='BLUE'?(ru?'Наши обороны':'Our defenses'):(ru?'Обороны противника':'Enemy defenses')} · {filled}/{capacity}</strong>
      {manage && <>
        <p>{ru?'Загрузите скриншоты поля до начала атак. Проверьте каждый состав слева направо. Нажмите на портрет для замены.':'Upload map screenshots before attacks. Check each lineup from left to right. Tap a portrait to replace it.'}</p>
        <div className="flex flex-wrap gap-2">
          <label className={'grid w-full cursor-pointer place-items-center rounded-xl border-2 border-dashed p-6 text-center transition focus-within:ring '+(dragging?'border-blue-400 bg-blue-500/15 ring-4 ring-blue-400/25':'border-[var(--border)] hover:border-blue-500')}
            onDragOver={e=>{e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect=busy?'none':'copy';setDragging(!busy);}}
            onDragLeave={e=>{if(!(e.relatedTarget instanceof Node)||!e.currentTarget.contains(e.relatedTarget)) setDragging(false);}}
            onDrop={e=>{e.preventDefault();e.stopPropagation();setDragging(false);void scan(Array.from(e.dataTransfer.files));}}
            onPaste={e=>{if(e.clipboardData.files.length){e.preventDefault();void scan(Array.from(e.clipboardData.files));}}}>
            {dragging?(ru?'Отпустите для распознавания оборон':'Drop to scan defenses'):
              (ru?'Перетащите сюда скриншоты оборон или нажмите для выбора файлов':'Drop defense screenshots here or click to choose files')}
            <input type="file" className="sr-only" multiple accept="image/png,image/jpeg" disabled={!!busy}
              onChange={e=>{void scan(Array.from(e.target.files??[]));e.target.value='';}} />
          </label>
          <button className={button} disabled={!!busy} onClick={()=>openEditor('')}>{ru?'+ Вручную':'+ Manual'}</button>
          {busy && progress && <button className={button} onClick={()=>request.current?.abort()}>{ru?'Остановить':'Stop'}</button>}
        </div>
        {progress && <ScanProgress ru={ru} {...progress} label={busy||(ru?'Обороны распознаны':'Defenses scanned')}/>}
    {!!retryFiles.length && <button className={button} disabled={!!busy} onClick={()=>scan(retryFiles)}>
      {ru?'Повторить с места остановки':'Resume scan'} · {retryFiles.length}</button>}
    {issues.map((message,i)=><p key={i} role="alert" className="break-words text-[var(--danger-text)]">{message}</p>)}
        {!!rows.length && <div className="flex flex-wrap gap-2">
          {[false,true].map(flag=><button key={String(flag)} aria-pressed={flag===(errorsOnly&&badCount>0)}
            className={button+' aria-pressed:bg-blue-600 aria-pressed:text-white'} disabled={flag&&!badCount}
            onClick={()=>setErrorsOnly(flag)}>
            {flag?(ru?'С ошибками':'With errors'):(ru?'Все':'All')} · {flag?badCount:rows.length}
          </button>)}
        </div>}
        {!!rows.length && <div className="hidden grid-cols-[3rem_10rem_minmax(0,1fr)_17rem_2.75rem] items-center gap-4 rounded-t-xl bg-[var(--surface-strong)] px-4 py-3 font-semibold @3xl:grid">
          <span>№</span><span>{ru?'Оригинал':'Original'}</span><span>{ru?'Игрок':'Player'}</span><span>{ru?'Оборона':'Defense'}</span>
        </div>}
        {rows.map((d,i)=>errorsOnly && badCount>0 && !problems[i]?null:<div ref={node=>{rowNodes.current[i]=node;}} tabIndex={-1}
          className="grid scroll-mt-28 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 focus:ring-2 focus:ring-red-400 @3xl:my-0! @3xl:grid-cols-[3rem_10rem_minmax(0,1fr)_17rem_2.75rem] @3xl:gap-4 @3xl:rounded-none @3xl:border-x-0 @3xl:border-t-0 @3xl:px-4" key={i}>
          <strong className="col-start-1 row-start-1 text-[var(--foreground-soft)]">№{i+1}</strong>
          <div className="row-start-2 @3xl:row-start-1 @3xl:col-start-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="w-full max-w-40 rounded" alt={d.scan?.nickname??''} src={d.picture}/>
          </div>
          <div className="col-start-2 row-start-2 min-w-0 [overflow-wrap:anywhere] @3xl:col-start-3 @3xl:row-start-1">
            <select className={field} aria-label={ru?'Игрок':'Player'} disabled={!!busy} value={d.name}
              onChange={e=>edit(i,{name:e.target.value,target:undefined})}>
              <option value="">{ru?'Выберите игрока':'Select player'}</option>
              {playerOptions}
            </select>
            {d.suggested && !d.name && <button className="text-[var(--accent-text)]" onClick={()=>edit(i,{name:d.suggested})}>{ru?'Выбрать':'Use'} {d.suggested}</button>}
            {!!lineups(d.name).length && <select className={field+' mt-2'} disabled={!!busy} value={d.target??''}
              aria-label={ru?'Куда сохранить':'Save as'} onChange={e=>edit(i,{target:e.target.value})}>
              <option value="">{ru?'Выберите действие':'Choose action'}</option>
              <option value="new">{ru?'Добавить ещё одну оборону':'Add another lineup'}</option>
              {lineups(d.name).map((s,j)=><option key={s.revision} value={s.revision!}>{ru?'Заменить состав №':'Replace lineup #'}{j+1}</option>)}
            </select>}
            {d.name && shared(d.name) && <p className="mt-1 max-w-72 text-xs text-[var(--warning-text)]">{warning}</p>}
          </div>
          <div className="col-span-full row-start-3 @3xl:col-span-1 @3xl:col-start-4 @3xl:row-start-1">
          <div className="mx-auto grid max-w-sm grid-cols-5 gap-1.5">{d.ids.map((id,j)=><button key={j}
            className={'relative grid aspect-[3/4] w-full min-w-0 place-items-center rounded-lg border hover:border-blue-500 [&_img]:absolute [&_img]:inset-0 [&_img]:size-full [&_img]:object-contain '+(heroes.has(id)?'border-[var(--border)]':'border-red-500 ring-2 ring-red-500')}
            disabled={!!busy} aria-label={(ru?'Позиция ':'Position ')+(j+1)} onClick={()=>{
              setPick({row:i,slot:j});setQuery('');dialog.current?.showModal();
            }}><Portrait hero={heroes.get(id)} ru={ru}/></button>)}</div>
          {problems[i] && <p className="mt-1 text-center text-xs text-[var(--danger-text)]">{problems[i]}</p>}
          </div>
          <button disabled={!!busy} className="col-start-2 row-start-1 grid size-10 place-items-center justify-self-end rounded-lg text-[var(--foreground-soft)] hover:bg-red-500/10 hover:text-red-500 @3xl:col-start-5" aria-label={(ru?'Убрать состав №':'Discard lineup #')+(i+1)} onClick={()=>setRows(rows.filter(r=>r!==d))}><Trash2 size={17}/></button>
        </div>)}
        {overLimit && <p role="alert" className="text-[var(--danger-text)]">{ru?'Максимум 30 оборон. Уберите лишние строки или выберите замену.':'Maximum 30 defenses. Remove extra rows or replace existing lineups.'}</p>}
        {badCount>0 && <div className="rounded-xl border border-red-500/40 bg-red-500/5 p-3">
          <strong>{ru?'Исправьте составы':'Fix lineups'} · {badCount}/{rows.length}</strong>
          {problems.map((msg,i)=>msg && <button key={i} className="block py-1 text-left underline underline-offset-4" onClick={()=>{
            rowNodes.current[i]?.focus({preventScroll:true});
            rowNodes.current[i]?.scrollIntoView({block:'center'});
          }}>№{i+1} {rows[i].name} — {msg}</button>)}
        </div>}
        {!!rows.length && <div className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-strong)] p-3 shadow-lg">
          <strong>{ru?'Готово':'Ready'} {rows.length-badCount} / {rows.length}</strong>
          {!!badCount && <button className="text-[var(--accent-text)] underline" onClick={()=>rowNodes.current[problems.findIndex(Boolean)]?.scrollIntoView({block:'center'})}>{ru?'К ошибкам':'Go to errors'}</button>}
          <button disabled={!!busy||badCount>0||overLimit} className={button+' w-full bg-blue-600 text-white @lg:w-auto'}
            onClick={()=>save(rows)}>{ru?'Сохранить составы':'Save lineups'}</button>
        </div>}
        <dialog ref={editor} aria-labelledby="lineup-title" onCancel={e=>{if(busy)e.preventDefault();}}
          onClose={()=>setManual(undefined)}
          className="m-auto max-h-[90svh] w-[min(94vw,29rem)] space-y-5 overflow-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-[var(--foreground)] shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm">
          {manual && <>
            <h3 id="lineup-title" className="text-lg font-bold">{manual.target==='new'?(ru?'Добавить оборону':'Add defense'):(ru?'Изменить оборону':'Edit defense')}</h3>
            <select className={field} disabled={!!busy || manual.target!=='new'} value={manual.name}
              aria-label={ru?'Игрок':'Player'} onChange={e=>setManual({...manual,name:e.target.value})}>
              <option value="">{ru?'Выберите игрока':'Select player'}</option>
              {playerOptions}
            </select>
            {manual.name && (shared(manual.name)||(manual.target==='new' && lineups(manual.name).length>0)) &&
              <p className="rounded-lg bg-amber-500/10 p-3 text-sm text-[var(--warning-text)]">{warning}</p>}
            <p className="text-sm">{ru?'Нажмите на позицию, чтобы выбрать героя.':'Tap a slot to choose a hero.'}</p>
            <div className="grid grid-cols-5 gap-2">{manual.ids.map((id,j)=>
              <button key={j} disabled={!!busy} className={'grid aspect-square place-items-center rounded-lg border bg-[var(--surface-strong)] text-xl hover:border-blue-500 [&_img]:size-full '+(heroes.has(id)?'border-[var(--border)]':'border-red-500 ring-2 ring-red-500')}
                aria-label={(ru?'Позиция ':'Slot ')+(j+1)} onClick={()=>{
                  setPick({row:-1,slot:j});setQuery('');dialog.current?.showModal();
                }}>{id?<Portrait hero={heroes.get(id)} ru={ru}/>:'+'}</button>)}</div>
            {problem(manual) && <p className="text-sm text-[var(--danger-text)]">{problem(manual)}</p>}
            {manual.target==='new' && filled>=30 && <p role="alert">{ru?'Уже сохранено 30 оборон.':'30 defenses already saved.'}</p>}
            <p role="status">{busy||notice}</p>
            <div className="flex justify-end gap-2">
              <button className={button} disabled={!!busy} onClick={()=>editor.current?.close()}>{ru?'Отмена':'Cancel'}</button>
              <button className={button+' bg-blue-600 text-white'} disabled={!!busy||!!problem(manual)||(manual.target==='new'&&filled>=30)}
                onClick={()=>save([manual])}>{ru?'Сохранить':'Save'}</button>
            </div>
          </>}
        </dialog>
        <dialog ref={dialog} onClose={()=>setPick(undefined)} className="m-auto max-h-[85svh] w-[min(94vw,36rem)] overflow-auto rounded-2xl bg-[var(--surface)] p-4 text-[var(--foreground)] backdrop:bg-black/60">
          <div className="flex items-center justify-between"><strong>{ru?'Позиция':'Position'} {(pick?.slot??0)+1}</strong>
            <button className={button} onClick={()=>dialog.current?.close()}>{ru?'Закрыть':'Close'}</button></div>
          {choices.map(c=>{const h=heroes.get(c.id);return h && <button key={h.id} className="flex w-full items-center gap-3 p-2 text-left hover:bg-blue-500/10" onClick={()=>choose(h.id)}>
            <Portrait hero={h} ru={ru}/>{title(h,ru)} · {c.similarity.toFixed(3)}</button>;})}
          <input className={field+' my-2'} autoComplete="off" placeholder={ru?'Имя героя или ID':'Hero name or ID'} value={query} onChange={e=>setQuery(e.target.value)}/>
          {data.heroes.filter(h=>normalize([h.ru,h.en,h.id,h.slug].join(' ')).includes(normalize(query))).map(h=>
            <button key={h.id} className="flex w-full items-center gap-3 p-2 text-left hover:bg-blue-500/10" onClick={()=>choose(h.id)}>
              <Portrait hero={h} ru={ru}/>{title(h,ru)} · #{h.id}</button>)}
        </dialog>
      </>}
      <p role="status">{progress?notice:busy||notice}</p>
    </section>;

  function cell(name:string) {
    const list = lineups(name);
    const marker = data?.saved.find(s=>s.name===name && !s.ids.length && s.revision);
    const blocked = !valid.includes(name);
    return <div className="w-full space-y-2 py-2 text-xs md:w-60">
      {blocked && <span>{ru?'Ник неизвестен':'Unknown name'}</span>}
      {data?.saved.some(s=>s.name===name && s.ambiguous) && <p className="rounded-lg bg-amber-500/10 p-2 text-[var(--warning-text)]">{warning}</p>}
      {list.map((d,index)=><div key={d.revision} className="space-y-1">
        {list.length>1 && <strong>{ru?'Состав №':'Lineup #'}{index+1}</strong>}
        <div className="flex gap-1">{d.ids.map((id,i)=>{
        const h=heroes.get(id);
        return h?<DefensePortrait key={i} hero={h} ru={ru} select={setSlug}/>:<span key={i}>#{id}</span>;
        })}</div>
        {manage && !busy && <div className="flex gap-3 text-[var(--accent-text)]">
          <button disabled={rows.some(r=>r.target===d.revision)} onClick={()=>openEditor(name,d)}>{ru?'Изменить':'Edit'}</button>
          <button onClick={()=>save([{name,ids:[],target:d.revision!}],'delete')}>{ru?'Удалить':'Delete'}</button>
        </div>}
      </div>)}
      {manage && data && !busy && <div className="flex w-full gap-3 text-[var(--accent-text)]">
        {!blocked && <button onClick={()=>openEditor(name)}>{ru?'+ Оборона':'+ Lineup'}</button>}
        {marker && <button onClick={()=>save([{name,ids:[],target:marker.revision!}],'delete')}>{ru?'Снять отметку':'Unmark'}</button>}
        {team==='RED' && !blocked && !marker && list.length<2 && <button onClick={()=>save([{name,ids:[]}],'block')}>{ru?'Общий ник':'Shared name'}</button>}
      </div>}
    </div>;
  }
  return {panel,cell};
}
