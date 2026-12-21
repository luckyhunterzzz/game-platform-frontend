import { useEffect, useRef, useState } from 'react';
import type { PercentCrop } from 'react-image-crop';
import type { Draft } from './AttackTable';
import { missingNumbers, sortFiles, type FileOrder } from './fileOrder';
import type { AttackRow, Review } from './war';

export type Result = { rawText: string; rows: AttackRow[]; review?: Review; processingTimeMs: number; width: number; height: number };
export type Batch = {
  order?: FileOrder;
  files: File[]; index: number; saved: number; skipped: number[];
  crop: PercentCrop; whole: boolean; newest: boolean; prepend: boolean;
  result?: Result; draft?: Draft[]; revision?: string;
};

let connection: Promise<IDBDatabase> | undefined;
function database() {
  return connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('alliance-screenshots', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('queues');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function restoreBatch(key: string): Promise<Batch | null> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('queues');
    const store = tx.objectStore('queues');
    const state = store.get(key);
    const files = store.get(key + ':files');
    files.onsuccess = () => {
      if (!state.result || !files.result) return resolve(null);
      const current = state.result;
      const pending = current.pendingOnly ? files.result : files.result.slice(current.index);
      resolve({ ...current, files: pending, result: undefined, draft: undefined });
    };
    tx.onabort = () => reject(tx.error);
  });
}

export async function persistBatch(key: string, batch: Batch | null, replaceFiles: boolean) {
  const db = await database();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('queues', 'readwrite');
    const store = tx.objectStore('queues');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    if (!batch || !batch.files.length) {
      store.delete(key);
      store.delete(key + ':files');
    } else {
      const { files, index, saved, skipped, crop, whole, newest, prepend, revision } = batch;
      if (replaceFiles) store.put(files, key + ':files');
      store.put({ index, saved, skipped, crop, whole, newest, prepend, revision, order: batch.order, pendingOnly: true }, key);
    }
  });
}

function Thumbnail({ file }: { file: File }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const src = URL.createObjectURL(file);
    if (image.current) image.current.src = src;
    return () => URL.revokeObjectURL(src);
  }, [file]);
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={image} alt="" loading="lazy" className="h-14 w-full rounded-md object-cover" />;
}

export function QueueStrip({ batch, ru, locked, reorder, clear, skip }: {
  batch: Batch; ru: boolean; locked: boolean; reorder: (files: File[], order: FileOrder) => void;
  clear: () => void; skip: () => void;
}) {
  const { files, index } = batch;
  const [drag, setDrag] = useState<number>();
  const move = (from: number, to: number) => {
    if (locked || batch.result || from < 0 || to < 0 || to >= files.length) return;
    const next = [...files];
    next.splice(to, 0, ...next.splice(from, 1));
    reorder(next, 'manual');
  };
  const gaps = missingNumbers(files);
  const active = files[0];
  const total = index + files.length;
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = strip.current;
    if (box) box.scrollLeft = 0;
  }, [index]);
  return <fieldset disabled={locked} className="mb-4 min-w-0 space-y-3 rounded-2xl border border-[var(--border)] p-3 text-sm">
    <div className="flex flex-wrap justify-between gap-2">
      <strong className="text-lg tabular-nums">{ru ? 'Обработано скриншотов' : 'Screenshots saved'} · {index - batch.skipped.length} / {total}</strong>
      <span>{ru ? 'Сохранено атак' : 'Attacks saved'} · {batch.saved} / {ru ? 'Пропущено файлов' : 'Skipped'} · {batch.skipped.length}</span>
    </div>
    <progress className="h-2 w-full accent-blue-500" value={index - batch.skipped.length} max={total} />
    <div className="flex flex-wrap justify-between gap-2">
      <strong className="text-[var(--accent-text)]">{active ? (ru ? 'Сейчас №' : 'Current #') + (index + 1) : (ru ? 'Очередь завершена' : 'Queue complete')}</strong>
      <span>{ru ? 'Осталось в очереди' : 'Remaining'} · {files.length}</span>
    </div>
    <div ref={strip} className="flex gap-2 overflow-x-auto pb-2">
      {files.map((file, i) => <div key={index + i} title={file.name} draggable={!locked && !batch.result}
        onDragStart={() => setDrag(i)} onDragEnd={() => setDrag(undefined)}
        onDragOver={e => e.preventDefault()} onDrop={e => { if (drag != null) { e.stopPropagation(); move(drag, i); } }}
        className={`w-24 shrink-0 rounded-xl border p-1.5 text-xs ${i === 0 ? 'border-blue-500 bg-blue-500/10' : 'border-[var(--border)]'}`}>
        <Thumbnail file={file} />
        <p className="break-all">#{index + i + 1} {file.name}</p>
        {!batch.result && <div className="flex justify-around">
          <button type="button" disabled={i === 0} className="px-2 disabled:opacity-20" onClick={() => move(i, i-1)}>←</button>
          <button type="button" disabled={i === files.length - 1} className="px-2 disabled:opacity-20" onClick={() => move(i, i+1)}>→</button>
        </div>}
      </div>)}
    </div>
    {active && <p className="break-all text-xs">{active.name} · {new Date(active.lastModified).toLocaleString(ru ? 'ru' : 'en')}</p>}
    <div className="flex flex-wrap gap-3 text-[var(--accent-text)]">
      {!batch.result && files.length > 1 && <>
        <button aria-pressed={batch.order === 'name'} className="aria-pressed:underline" onClick={() => reorder(sortFiles(files), 'name')}>{ru ? 'По имени' : 'By name'}</button>
        <button aria-pressed={batch.order === 'date'} className="aria-pressed:underline" onClick={() => reorder(sortFiles(files, 'date'), 'date')}>{ru ? 'По дате изменения' : 'By modification time'}</button>
        <button onClick={() => reorder([...files].reverse(), 'manual')}>{ru ? 'Развернуть' : 'Reverse'}</button>
      </>}
      {active && <button onClick={skip}>{ru ? 'Пропустить' : 'Skip'}</button>}
      <button className="ml-auto text-[var(--danger-text)]" onClick={clear}>{ru ? 'Удалить очередь' : 'Clear queue'}</button>
    </div>
    {!!gaps.length && <p role="status" className="break-words rounded-lg bg-amber-500/10 p-2 text-[var(--warning-text)]">
      {ru ? 'Проверьте очередь. Пропущены номера' : 'Check the queue for missing numbers'} · {gaps.join(', ')}
    </p>}
  </fieldset>;
}
