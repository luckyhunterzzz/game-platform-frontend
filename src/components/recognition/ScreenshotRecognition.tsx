'use client';

import { ImageUp, LoaderCircle, RotateCcw, ScanText, TextAlignStart, ZoomIn, ZoomOut } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { ask } from '../alliances/ask';
import { QueueStrip, persistBatch, restoreBatch, type Batch } from './queue';
import { sortFiles } from './fileOrder';
import type { Draft } from './AttackTable';
import type { Preview } from './preview';
import type { RosterEntry } from './NicknameField';
import ReactCrop, { type PercentCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { useI18n } from '@/lib/i18n/i18n-context';
import { ApiError, useApi } from '@/lib/use-api';
import { cropScreenshot, pixelBounds, type ImageSize } from './cropScreenshot';
import AttackTable from './AttackTable';
import { GroupReview, scanBatch, newCache, type Columns, type NameReview, type VisualBatch } from './VisualBatch';
import { ColumnPicker, Original, EdgeReview } from './ColumnPicker';
import WarSummary from './WarSummary';
import WarLedger from '../alliances/WarLedger';
import ScanProgress, {scanError} from './ScanProgress';
import { roster, type Attack, type AttackRow, type War, type Review, type Team } from './war';
import { chooseDuplicates, Completeness, counts, type Sizes } from './WarChecks';

const HISTORY = '/api/v1/admin/recognition/history';
const INITIAL_CROP: PercentCrop = { unit: '%', x: 7, y: 33, width: 86, height: 37 };
const MAX_FILE_SIZE = 5 * 1024 * 1024;

async function repeatedFiles(previous: File[], incoming: File[]) {
  const seen = [...previous];
  const repeated: File[] = [];
  for (const file of incoming) {
    let bytes: Uint8Array | undefined;
    for (const other of seen) {
      if (other.size !== file.size) continue;
      bytes ??= new Uint8Array(await file.arrayBuffer());
      const candidate = new Uint8Array(await other.arrayBuffer());
      if (bytes.every((value, i) => value === candidate[i])) {
        repeated.push(file);
        break;
      }
    }
    seen.push(file);
  }
  return repeated;
}

type ScanResult = {
  visual?: VisualBatch;
  preview?: Preview;
  prepend?: boolean;
  review?: Review;
  rawText: string;
  rows: AttackRow[];
  processingTimeMs: number;
  width: number;
  height: number;
};

export default function ScreenshotRecognition({ warPath, readOnly = false, onBack, sizes }: {
  sizes?: Sizes;
  warPath?: string;
  readOnly?: boolean;
  onBack?: () => void;
}) {
  const historyPath = warPath ? warPath + '/attacks' : HISTORY;
  const scanPath = warPath ? warPath + '/scan' : '/api/v1/admin/recognition/scan';
  const [editing, setEditing] = useState(false);
  const [showScanner, setShowScanner] = useState(!warPath);
  const [stale, setStale] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const { locale } = useI18n();
  const ru = locale === 'ru';
  const { apiPostFormData, apiJson, apiPutJson, apiPostJson } = useApi();
  const [newest, setNewest] = useState(false);
  const [prepend, setPrepend] = useState(false);
  const [war, setWar] = useState<War | null>(null);
  const [saving, setSaving] = useState(false);
  const [added, setAdded] = useState(0);
  const [historyError, setHistoryError] = useState('');
  const teams = useMemo(() => roster(war?.attacks ?? []), [war]);
  const [players, setPlayers] = useState<RosterEntry[]>([]);
  const [rosterFailed, setRosterFailed] = useState(false);
  const [rosterRefresh, setRosterRefresh] = useState(0);
  useEffect(() => {
    if (!warPath || !war) return;
    const controller = new AbortController();
    apiJson<RosterEntry[]>(warPath + '/roster', { signal: controller.signal, cache: 'no-store' }).then(list => {
      if (!controller.signal.aborted) { setPlayers(list); setRosterFailed(false); }
    }).catch(() => { if (!controller.signal.aborted) setRosterFailed(true); });
    return () => controller.abort();
  }, [apiJson, warPath, war, rosterRefresh]);
  const input = useRef<HTMLInputElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  const [source, setSource] = useState<{ file: File; url: string } | null>(null);
  const [size, setSize] = useState<ImageSize | null>(null);
  const [crop, setCrop] = useState(INITIAL_CROP);
  const [whole, setWhole] = useState(false);
  const region:PercentCrop = !whole ? crop : size && size.height>size.width*1.35
    ? INITIAL_CROP : {unit:'%',x:0,y:0,width:100,height:100};
  const [zoomed, setZoomed] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanNumber, setScanNumber] = useState(0);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState('');
  const bounds = size && !whole ? pixelBounds(crop, size) : null;
  const area = bounds ?? size;
  const { userId } = useAuth();
  const key = warPath && userId && !readOnly ? userId + ':' + warPath : '';
  const [batch, setBatch] = useState<Batch | null>(null);
  const [ready, setReady] = useState(!key);
  const [storageError, setStorageError] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [progress,setProgress] = useState(0);
  const canDrop = !!key && ready && !editing && !saving && !scanning && !result?.visual;
  const [draft, setDraft] = useState<Draft[]>();
  const [namesReview,setNamesReview]=useState<NameReview>();
  const [backToNames,setBackToNames]=useState(false);
  const [original,setOriginal]=useState<number>();
  const [columns,setColumns]=useState<Columns>();
  const cache=useRef(newCache());
  const [waiting,setWaiting]=useState(0);
  const [retry,setRetry]=useState(false);
  function acceptNames(rows:Draft[],review:NameReview) {
    if (draft && namesReview) {
      // Respect names already corrected by hand on individual attacks.
      setDraft(draft.map(row=>{
        const v=row.visual;
        if (!v) return row;
        return {...row,
          leftName:row.leftName===namesReview.names[v.left]?review.names[v.left]:row.leftName,
          rightName:row.rightName===namesReview.names[v.right]?review.names[v.right]:row.rightName};
      }));
    } else setDraft(rows);
    setNamesReview(review);
    setBackToNames(false);
  }
  const lastFiles = useRef<File[] | undefined>(undefined);
  const restored = useRef<Batch | null>(null);
  const unsaved = !!warPath && (editing || !!result);
  const saveDraft = useCallback((rows: Draft[]) => setDraft(rows), []);

  function openFile(file?: File) {
    setNamesReview(undefined);
    setBackToNames(false);
    setOriginal(undefined);
    setRetry(false);
    if (!file) cache.current=newCache();
    setSize(null);
    setError('');
    setResult(null);
    setDraft(undefined);
    setSource(file ? { file, url: URL.createObjectURL(file) } : null);
  }

  useEffect(() => {
    if (!key) return;
    let active = true;
    restoreBatch(key).then(saved => {
      if (!active || !saved) return;
      restored.current = saved;
      setBatch(saved);
      setShowScanner(true);
      openFile(saved.files[0]);
      setCrop(saved.crop);
      setWhole(saved.whole);
      setNewest(saved.newest);
      setPrepend(saved.prepend);
    }).catch(() => { if (active) setStorageError(true); })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [key]);

  useEffect(() => {
    if (!key || !ready || !batch || !war) return;
    const changed = lastFiles.current !== batch.files;
    lastFiles.current = batch.files;
    void persistBatch(key, { ...batch, crop, whole, newest, prepend, revision: batch.revision ?? war.revision }, changed)
      .catch(() => { lastFiles.current = undefined; setStorageError(true); });
  }, [batch, key, ready, war, crop, whole, newest, prepend]);

  async function advance(count: number, revision = war?.revision, consumed = 1) {
    if (!batch) return;
    const index = batch.index + consumed;
    const remaining = { ...batch, files: batch.files.slice(consumed), index, saved: batch.saved + count,
      crop, whole, newest, prepend, revision, draft: undefined, result: undefined,
      skipped: count ? batch.skipped : [...batch.skipped, ...Array.from({length:consumed},(_,i)=>batch.index+i)] };
    setBatch(remaining);
    openFile(remaining.files[0]);
    try {
      lastFiles.current = remaining.files;
      await persistBatch(key, remaining, true);
    } catch {
      setStorageError(true);
      lastFiles.current = undefined;
      await persistBatch(key, null, false).catch(() => undefined);
    }
  }

  async function enqueue(files: File[]) {
    if (!files.length || !ready || scanning || saving || editing || readOnly || result?.visual) return;
    if (!key) { selectFile(files[0]); return; }
    if (files.some(f => !['image/png', 'image/jpeg'].includes(f.type) || !f.size || f.size > MAX_FILE_SIZE)) {
      setError(ru ? 'Выберите PNG или JPEG до 5 МБ каждый.' : 'Choose PNG or JPEG files up to 5 MB each.');
      setShowScanner(true);
      return;
    }
    const sorted = sortFiles(files);
    let repeated: File[];
    try {
      repeated = await repeatedFiles(batch?.files ?? [], sorted);
    } catch {
      setShowScanner(true);
      setError(ru ? 'Не удалось прочитать файл. Выберите скриншоты повторно.' : 'Cannot read file. Select screenshots again.');
      return;
    }
    if (repeated.length && !await ask(ru, (ru ? 'Эти скриншоты уже есть в очереди. Добавить повторно?\n' : 'These screenshots are already in the queue. Add again?\n') +
        repeated.slice(0, 5).map(f => f.name).join('\n'))) return;
    const base = batch ?? { files: [], index: 0, saved: 0, skipped: [], newest, prepend, crop, whole };
    const order = !base.files.length ? 'name' : batch?.order ?? 'manual';
    const all = sortFiles([...base.files, ...sorted], result ? 'manual' : order);
    setBatch({ ...base, files: all, order: result ? 'manual' : order });
    setShowScanner(true);
    if (base.files[0] !== all[0]) { openFile(all[0]); setAdded(0); }
  }

  useEffect(() => {
    if (!key || !ready || editing) return;
    function paste(event: ClipboardEvent) {
      if (event.defaultPrevented || document.querySelector('dialog[open]')) return;
      const files = Array.from(event.clipboardData?.files ?? []);
      if (files.length) { event.preventDefault(); void enqueue(files); }
    }
    document.addEventListener('paste', paste);
    return () => document.removeEventListener('paste', paste);
  });

  useEffect(() => {
    if (!unsaved && !(warPath && saving)) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved, warPath, saving]);

  async function canDiscard() {
    return !unsaved || await ask(ru, ru ? 'Отменить несохранённые изменения в атаках?' : 'Discard unsaved attack changes?');
  }

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    apiJson<War>(historyPath, { signal: controller.signal, cache: 'no-store' }).then(history => {
      if (!controller.signal.aborted) {
        setWar(history);
        const saved = restored.current;
        restored.current = null;
        setNewest(saved?.newest ?? !!history.newestFirst);
        if (saved?.revision && saved.revision !== history.revision) {
          setHistoryError(ru ? 'История изменилась. Перед сканированием проверьте, не сохранён ли уже первый файл очереди.' : 'History changed. Check whether the first file has already been saved.');
        }
      }
    }).catch(reason => {
      if (!controller.signal.aborted) setHistoryError(reason.message);
    });
    return () => controller.abort();
  }, [apiJson, historyPath, refresh, ready, ru]);

  async function rename(name: string, team: Team) {
    const next = (await ask(ru, ru ? 'Изменить ник во всей войне' : 'Rename player throughout this war', name))?.trim();
    if (!war || !next || next === name) return;
    if (next.length > 128) {
      setHistoryError(ru ? 'Максимум 128 символов в нике.' : 'Maximum 128 characters per name.');
      return;
    }
    if (teams[team].has(next) && !await ask(ru, ru ? 'Объединить этих игроков в войне?' : 'Merge these players in this war?')) return;
    void saveHistory(war.attacks.map(row => {
      const field = row.team === team ? 'leftName' : 'rightName';
      return row[field] === name ? { ...row, [field]: next } : row;
    }));
  }

  async function saveHistory(attacks: Attack[], append = false) {
    if (!war || saving || readOnly || stale) return;
    if (attacks.length > 2000) {
      setHistoryError(ru ? 'В одной войне может быть до 2000 атак.' : 'Up to 2,000 attacks per war.');
      return;
    }
    if (warPath && !attacks.length && !await ask(ru, ru ? 'Удалить все атаки этой войны?' : 'Remove all attacks from this war?')) return;
    setSaving(true);
    setHistoryError('');
    try {
      if (warPath && append) {
        const report = await apiPostJson<War, Review>(historyPath + '/review', { revision: war.revision, attacks });
        if (report.revision !== war.revision) {
          setStale(true);
          setHistoryError(ru?'История изменилась. Обновите её.':'History changed. Reload it.');
          return;
        }
        const matches = report.findings.filter(f => f.savedRow != null);
        const excluded = new Set<number>();
        if (matches.length) {
          const choice = await chooseDuplicates(ru,attacks,matches);
          if (choice==='cancel') return;
          if (choice==='skip') matches.forEach(f=>excluded.add(f.row));
        }
        const repeats=report.findings.filter(f=>f.earlierRow!=null && !excluded.has(f.row) && !excluded.has(f.earlierRow));
        if (repeats.length && !await ask(ru,(ru?'Возможные повторы внутри загрузки. Сохранить их?':'Possible repeats within this upload. Keep them?')+
          '\n'+repeats.map(f=>'#'+(f.row+1)+' → #'+(f.earlierRow!+1)).join(', '))) return;
        attacks=attacks.filter((_,i)=>!excluded.has(i));
        if (!attacks.length) {
          setResult(null);
          setDraft(undefined);
          if (batch) await advance(0,war.revision,result?.visual?.count ?? 1);
          setHistoryError(ru?'Все совпадения пропущены. История не изменилась.':'All matches skipped. History unchanged.');
          return;
        }
      }
      const combined = append ? (prepend ? [...attacks, ...war.attacks] : [...war.attacks, ...attacks]) : attacks;
      if (combined.length>2000) {
        setHistoryError(ru?'В одной войне может быть до 2000 атак.':'Up to 2,000 attacks per war.');
        return;
      }
      if (warPath) {
        const canonical = new Map(players.flatMap(p => p.aliases.map(alias => [alias, p.name] as const)));
        const known = new Set([...teams.BLUE.keys(), ...players.map(p => p.name)]);
        const fresh = new Set<string>();
        const hitCounts = new Map<string, number>();
        const limits = new Map(players.map(p => [p.name, p.limit] as const));
        const previousCounts = new Map<string, number>();
        for (const [raw, player] of teams.BLUE) {
          const name = canonical.get(raw) ?? raw;
          previousCounts.set(name, (previousCounts.get(name) ?? 0) + player.attacks);
        }
        for (const row of attacks) {
          const raw = row.team === 'BLUE' ? row.leftName : row.rightName;
          const name = canonical.get(raw) ?? raw;
          if (!known.has(name)) fresh.add(name);
          if (row.team === 'BLUE') hitCounts.set(name, (hitCounts.get(name) ?? 0) + 1);
        }
        const alerts: string[] = [];
        if (fresh.size) alerts.push((ru ? 'Новые ники альянса' : 'New alliance names') + ' · ' + [...fresh].join(', '));
        for (const [name, count] of hitCounts) {
          const previous = previousCounts.get(name) ?? 0;
          const total = count + (append ? previous : 0);
          const limit = limits.get(name) ?? 6;
          if (total > limit && total > previous) alerts.push(name + ' · ' + total + ' / ' + limit + (ru ? ' атак. Проверьте повторы и число аккаунтов.' : ' hits. Check duplicates and account count.'));
        }
        if (sizes && (append || editing)) {
          const check=counts(combined,sizes,players,ru);
          for (const x of check) {
            if (x.status) alerts.push(x.label+' · '+x.actual+' / '+x.expected+' · '+x.status);
            if (x.participants>x.size) alerts.push(x.label+' · '+(ru?'Участников с учётом аккаунтов':'Players including accounts')+' '+x.participants+' / '+x.size);
          }
          if (check.some(x=>x.participants>x.size)) alerts.push(ru?
            'Проверьте похожие ники. Используйте полноэкранные скриншоты без обрезки и сжатия.':
            'Check similar names. Use full screenshots without cropping or compression.');
          if (check.some(x=>x.status)) alerts.push(ru?'Сверьте стыки, неполные строки и повторы. Можно сохранить историю частично.':
            'Check overlaps, clipped rows and duplicates. Partial history can be saved.');
        }
        if (alerts.length && !await ask(ru, alerts.join('\n\n'), undefined, ru ? 'Сохранить' : 'Save')) return;
      }
      if (key && batch && append) {
        await persistBatch(key, { ...batch, crop, whole, newest, prepend, revision: war.revision }, true)
          .catch(() => setStorageError(true));
      }
      const visual = append && result?.visual;
      const updated = await apiPutJson<War, War>(visual ? historyPath + '?learn=true' : historyPath, {
        revision: war.revision,
        ...(warPath ? { newestFirst: newest } : {}),
        attacks: combined.map(row => {
          const clean = { ...row };
          delete clean.estimate;
          delete clean.outcome;
          if (warPath) {
            clean.leftOcr = clean.rightOcr = null;
            if (!visual) clean.leftPattern = clean.rightPattern = null;
            else if (clean.team === 'BLUE') clean.rightPattern = null;
            else clean.leftPattern = null;
          }
          return clean;
        }),
      });
      setWar(updated);
      setEditing(false);
      setAdded(append ? attacks.length : 0);
      if (append) {
        setResult(null);
        if (batch) await advance(attacks.length, updated.revision, visual ? visual.count : 1);
        else if (warPath) {
          setSource(null);
          setSize(null);
        }
      }
    } catch (reason) {
      if (warPath && reason instanceof ApiError && reason.status === 400) {
        setHistoryError(ru ? 'Проверьте ники и очки. Допустимо до 128 символов в нике и от 0 до 1500 очков.' : 'Check names and scores. Use up to 128 characters and 0–1500 points.');
      } else if (warPath && reason instanceof ApiError && reason.status === 409) {
        setStale(true);
        setHistoryError(ru ? 'История изменилась. Ваши правки не сохранены. Обновите историю перед продолжением.'
          : 'History changed. Your edits were not saved. Reload history to continue.');
      } else {
        setHistoryError(reason instanceof ApiError ? reason.message : ru ? 'Не удалось сохранить историю.' : 'Could not save history.');
      }
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => () => {
    request.current?.abort();
    if (source) URL.revokeObjectURL(source.url);
  }, [source]);

  function changeArea(next: PercentCrop, full = false) {
    if (request.current || saving || (warPath && result)) return;
    setRetry(false);
    setColumns(undefined);
    setCrop(next);
    setAdded(0);
    setWhole(full);
    setResult(null);
    setError('');
  }

  function toggleZoom() {
    setZoomed(!zoomed);
    requestAnimationFrame(() => {
      const box = viewport.current;
      if (!box) return;
      const centerY = whole ? 0.5 : (crop.y + crop.height / 2) / 100;
      const centerX = whole ? 0.5 : (crop.x + crop.width / 2) / 100;
      box.scrollTop = centerY * box.scrollHeight - box.clientHeight / 2;
      box.scrollLeft = centerX * box.scrollWidth - box.clientWidth / 2;
    });
  }

  async function selectFile(file: File) {
    if (!await canDiscard()) return;
    setResult(null);
    setCrop(INITIAL_CROP);
    setWhole(false);
    setAdded(0);
    setError('');
    setZoomed(false);
    setSize(null);
    if (!['image/png', 'image/jpeg'].includes(file.type) || !file.size || file.size > MAX_FILE_SIZE) {
      setSource(null);
      setError(ru ? 'Выберите PNG или JPEG размером до 5 МБ.' : 'Choose a PNG or JPEG up to 5 MB.');
      return;
    }
    setSource({ file, url: URL.createObjectURL(file) });
  }

  async function processQueue() {
    if (!batch || !warPath || !size || request.current || result) return;
    setRetry(false);
    setNamesReview(undefined);
    setBackToNames(false);
    const controller = new AbortController();
    request.current = controller;
    setScanning(true);
    setError('');
    setAdded(0);
    const start = performance.now();
    let page = 1;
    try {
      const visual = await scanBatch(batch.files, warPath, region, apiPostFormData, apiPostJson,
        controller.signal, n => { page = n; setProgress(n); },cache.current,columns,setWaiting);
      cache.current=newCache();
      setDraft(undefined);
      setScanNumber(n => n+1);
      setResult({ ...size, visual, rawText: '', rows: [], processingTimeMs: Math.round(performance.now()-start) });
    } catch (reason) {
      setRetry(true);
      if (!controller.signal.aborted) setError((batch.files[page-1]?.name ?? (ru ? 'Ники' : 'Names')) + ' · ' +
        scanError(reason,ru));
    } finally {
      request.current = null;
      setProgress(0);
      setWaiting(0);
      setScanning(false);
    }
  }

  async function scan() {
    if (!source || !image.current || !area?.width || !area.height || request.current) return;
    if (!await canDiscard()) return;
    const controller = new AbortController();
    request.current = controller;
    setScanning(true);
    setAdded(0);
    setError('');
    const body = new FormData();
    try {
      if (area.width > 8192 || area.height > 8192 || area.width * area.height > 12_000_000) {
        setError(ru ? 'Уменьшите область до 12 Мп и 8192 пикселей по каждой стороне.' : 'Select up to 12 MP and 8192 pixels per side.');
        return;
      }
      if (bounds) {
        const fragment = await cropScreenshot(image.current, bounds);
        if (controller.signal.aborted) return;
        if (fragment.size > MAX_FILE_SIZE) {
          setError(ru ? 'Фрагмент PNG больше 5 МБ. Уменьшите область.' : 'The PNG is over 5 MB. Select a smaller area.');
          return;
        }
        body.append('file', fragment, 'selection.png');
      } else {
        body.append('file', source.file);
      }
      const url = warPath ? scanPath + `?newestFirst=${newest}&prepend=${prepend}` : scanPath;
      const response = await apiPostFormData<ScanResult>(url, body, {
        signal: controller.signal,
      });
      if (typeof response?.rawText !== 'string') throw new Error('Invalid OCR response');
      setDraft(undefined);
      setScanNumber(n => n + 1);
      setResult({ ...response, prepend });
    } catch (reason) {
      if (!controller.signal.aborted) {
        if (warPath && reason instanceof ApiError && reason.status === 409) {
          setStale(true);
          setHistoryError(ru ? 'История изменилась во время сканирования. Обновите её и повторите сканирование.'
            : 'History changed during scanning. Reload it and scan again.');
        } else if (warPath && reason instanceof ApiError && reason.status === 503) {
          setError(ru ? 'Сканер занят или недоступен. Повторите попытку позже.' : 'Scanner busy or unavailable. Try again later.');
        } else {
          setError(reason instanceof ApiError ? reason.message : ru ? 'Не удалось распознать текст.' : 'Could not scan the image.');
        }
      }
    } finally {
      request.current = null;
      setScanning(false);
    }
  }

  const zoomLabel = zoomed ? (ru ? 'Показать целиком' : 'Fit image') : (ru ? 'Увеличить' : 'Zoom in');
  const resetLabel = ru ? 'Сбросить рамку' : 'Reset selection';
  const iconButton = 'rounded-lg p-2 text-[var(--foreground-soft)] hover:bg-[var(--surface-hover)] disabled:opacity-40';
  const panel = 'h-[44svh] min-h-64 md:h-[62svh] md:min-h-96';

  return (
    <section data-war-scroll className={warPath ? 'relative w-full rounded-2xl' : 'mx-auto w-full max-w-7xl px-4'}
      onDragOver={e=>{if(e.dataTransfer.types.includes('Files')) e.preventDefault();}}
      onDrop={e=>e.preventDefault()}>
      <div className="relative"
      onDragOver={event => {
        if (!key || !event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = canDrop ? 'copy' : 'none';
        setDragging(canDrop);
      }}
      onDragLeave={event => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false);
      }}
      onDrop={event => {
        setDragging(false);
        if (!key) return;
        event.preventDefault();
        if (canDrop) void enqueue(Array.from(event.dataTransfer.files));
      }}>
      {dragging && canDrop && <div className="pointer-events-none absolute inset-0 z-30 rounded-2xl border-2 border-dashed border-blue-400 bg-blue-500/15 ring-4 ring-blue-400/25">
        <div className="sticky top-20 mx-auto mt-3 flex w-fit items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white shadow-xl">
          <ImageUp size={20}/>{ru ? 'Отпустите, чтобы добавить скриншоты' : 'Drop to add screenshots'}
        </div>
      </div>}
      {onBack && <button type="button" className="mb-4 mr-4 text-sm font-semibold text-[var(--accent-text)] disabled:opacity-40"
        disabled={saving || scanning} onClick={async () => { if (await canDiscard()) onBack(); }}>
        ← {ru ? 'История войн' : 'War history'}
      </button>}
      {warPath && !war && !historyError && <p role="status">{ru ? 'Загрузка атак…' : 'Loading attacks…'}</p>}
      {war && sizes && <Completeness data={counts(war.attacks,sizes,players,ru)} ru={ru}/>}
      {batch && !showScanner && <p className="mb-3 text-sm">{ru ? 'Обработано скриншотов' : 'Screenshots saved'} · {batch.index - batch.skipped.length} / {batch.index + batch.files.length}</p>}
      {rosterFailed && <button className="block text-sm text-[var(--warning-text)]" onClick={() => setRosterRefresh(n => n + 1)}>
        {ru ? 'Доступны только ники этой войны. Загрузить список снова' : 'Only this war’s names are available. Retry'}
      </button>}
      {storageError && <p role="alert" className="mb-3 text-sm text-[var(--warning-text)]">{ru ? 'Браузер не сохранил очередь. Не закрывайте страницу до завершения.' : 'Local storage unavailable. Keep this page open.'}</p>}
      {warPath && war && !readOnly && !editing && ready && (
        <button type="button" disabled={saving || scanning} className="mb-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          onClick={() => setShowScanner(!showScanner)}>
          <ImageUp size={16} />
          {showScanner ? (ru ? 'Свернуть сканер' : 'Hide scanner') : batch && batch.files.length > 0
            ? (ru ? 'Продолжить с №' : 'Resume #') + (batch.index + 1)
            : (ru ? 'Загрузить атаки' : 'Upload attacks')}
        </button>
      )}
      {key && ready && war && !editing && !showScanner && !batch && <button type="button" onClick={() => setShowScanner(true)}
        className="mb-4 block w-full rounded-xl border-2 border-dashed border-[var(--border)] p-6 text-sm text-[var(--foreground-soft)] hover:border-blue-500">
        {ru ? 'Перетащите сюда скриншоты истории атак или вставьте их из буфера · Ctrl+V' : 'Drop attack history screenshots here or paste · Ctrl+V'}
      </button>}
      {showScanner && batch && war && !editing && <QueueStrip batch={{ ...batch, result: result ?? undefined }} ru={ru} locked={saving || scanning || !!result?.visual}
        reorder={(files, order) => { setBatch({ ...batch, files, order }); openFile(files[0]); }}
        clear={async () => {
          if (!await ask(ru, ru ? 'Удалить локальную очередь и черновик? Сохранённые атаки останутся в войне.' : 'Clear local files and draft? Saved attacks will stay.')) return;
          setBatch(null); openFile(); setAdded(0); setNewest(!!war.newestFirst); setPrepend(false);
          void persistBatch(key, null, false).catch(() => setStorageError(true));
        }}
        skip={async () => { if (await ask(ru, ru ? 'Пропустить и удалить этот файл из очереди?' : 'Skip and remove this file from the queue?')) await advance(0); }} />}
      {warPath && war && !readOnly && ((showScanner && !!source) || editing) && (
        <fieldset disabled={scanning || saving} className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-[var(--surface-strong)] p-3 text-sm">
          <label>{ru ? 'Порядок всей истории' : 'History order'}{' '}
            <select className="rounded-lg bg-[var(--input-bg)] p-2" value={newest ? 'new' : 'old'}
              onChange={event => setNewest(event.target.value === 'new')}>
              <option value="old">{ru ? 'Сначала старые' : 'Oldest first'}</option>
              <option value="new">{ru ? 'Сначала новые' : 'Newest first'}</option>
            </select>
          </label>
          {showScanner && !editing && (war.attacks.length > 0 || (batch?.files.length ?? 0) > 1) && <label>{ru ? 'Добавить строки' : 'Insert rows'}{' '}
            <select className="rounded-lg bg-[var(--input-bg)] p-2" value={prepend ? 'start' : 'end'}
              onChange={event => setPrepend(event.target.value === 'start')}>
              <option value="end">{ru ? 'В конец' : 'At end'}</option>
              <option value="start">{ru ? 'В начало' : 'At start'}</option>
            </select>
          </label>}
          <p className="w-full text-xs text-[var(--foreground-soft)]">{ru
            ? 'Проверьте порядок атак. В браузере остаются только файлы в очереди. После перезагрузки текущий файл нужно распознать заново.'
            : 'Check attack order. Only pending files stay in the browser. Rescan the current file after reloading.'}</p>
        </fieldset>
      )}
      {(showScanner || result?.visual) && !readOnly && !editing && (!warPath || war) && <div hidden={!showScanner}>
        {scanning && <ScanProgress ru={ru} total={batch && warPath?batch.files.length+1:1} done={Math.max(0,progress-1)}
          label={batch && progress > batch.files.length ? (ru ? 'Группировка и распознавание ников' : 'Grouping and reading names')
            : (ru?'Распознавание атак · ':'Reading attacks · ')+(batch?.files[Math.max(0,progress-1)]?.name??source?.file.name??'')}/>}
        {!scanning && result && <ScanProgress ru={ru} total={result.visual?.count??1} done={result.visual?.count??1}
          label={ru?'Атаки распознаны':'Attacks scanned'}/>}
      <input
        ref={input}
        type="file"
        multiple={!!key}
        accept="image/png,image/jpeg"
        hidden
        disabled={scanning || saving}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = '';
          void enqueue(files);
        }}
      />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        {warPath ? <p className="text-sm text-[var(--foreground-soft)]">
          {ru ? 'Выделите строки атак. Проверьте имена, очки и цвета перед сохранением.' : 'Select attack rows. Check names, scores and team colors before saving.'}
        </p> : <h1 className="text-2xl font-bold">{ru ? 'Текст со скриншота' : 'Screenshot to text'}</h1>}
        <div className="flex flex-wrap items-center gap-3">
          {warPath && batch && !!batch.files.length && !result && <button type="button"
            className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            disabled={!size || scanning || saving || stale} onClick={processQueue}>
            {progress > batch.files.length ? (ru ? 'Распознаём ники…' : 'Reading names…') : progress ? `${progress} / ${batch.files.length}`
              : batch.files.length === 1 ? (ru ? 'Распознать' : 'Scan')
              : (ru ? 'Обработать все' : 'Scan all') + ` (${batch.files.length})`}
          </button>}
          {progress > 0 && <button type="button" onClick={() => request.current?.abort()}>{ru ? 'Остановить' : 'Stop'}</button>}
          {source && !result?.visual && (
            <button type="button" disabled={scanning || saving} onClick={() => input.current?.click()}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-medium hover:bg-[var(--surface-hover)] disabled:opacity-50">
              {key ? (ru ? 'Добавить файлы' : 'Add files') : (ru ? 'Заменить' : 'Replace')}
            </button>
          )}
          {!warPath && <button type="button" onClick={scan} disabled={!source || !area?.width || !area.height || scanning || saving}
            className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition enabled:hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
            {scanning ? <LoaderCircle size={18} className="animate-spin" /> : <ScanText size={18} />}
            {scanning ? (ru ? 'Распознаём…' : 'Scanning…') : (ru ? 'Распознать' : 'Scan')}
          </button>}
        </div>
      </div>
      {waiting>0 && <p role="status" className="mb-3 rounded-xl bg-amber-500/10 p-4 font-semibold">
        {ru?'Сканер занят. Автоматическая попытка ':'Scanner busy. Retrying '}{waiting}/3</p>}
      {(error || retry) && <div role="alert" className="mb-4 rounded-xl border border-amber-500/50 bg-amber-500/10 p-4 text-base">
        <p className="break-words">{error}</p>
        {retry && <><p className="my-2 text-sm">{ru?'Готовые снимки сохранены до закрытия страницы. При изменении рамки сканирование начнётся заново.':
          'Completed scans are kept while the page is open. Changing the crop restarts scanning.'}</p>
          <button type="button" className="rounded-lg bg-blue-600 px-4 py-2 text-white" disabled={saving||scanning||stale||!size} onClick={processQueue}>
            {ru?'Продолжить с места остановки':'Resume scan'}</button></>}
      </div>}
      {warPath && source && size && !scanning && !result && <ColumnPicker src={source.url} width={size.width}
        crop={region} columns={columns} ru={ru}
        update={v=>{setColumns(v);setRetry(false);setError('');}}/>}
      {result?.visual && <EdgeReview data={result.visual} open={setOriginal} ru={ru}/>}
      {original!=null && batch?.files[original] && (!draft || backToNames || !result?.visual) &&
        <Original file={batch.files[original]} ru={ru} close={()=>setOriginal(undefined)}/>}

      <div className={`grid overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] ${result?.visual ? '' : warPath ? 'lg:grid-cols-[40%_60%]' : 'md:grid-cols-2'}`}>
        <div hidden={!!result?.visual} className="min-w-0 border-b border-[var(--border)] md:border-r md:border-b-0">
          <div className="flex min-h-14 flex-wrap items-center justify-between gap-1 border-b border-[var(--border)] px-3 py-1">
            {source ? (
              <>
                <div className="flex rounded-lg border border-[var(--border)] p-0.5 text-sm">
                  {[false, true].map(full => (
                    <button key={String(full)} type="button" aria-pressed={whole === full} disabled={scanning}
                      className="rounded-md px-2 py-1.5 text-[var(--foreground-soft)] aria-pressed:bg-blue-500/15 aria-pressed:text-[var(--accent-text)]"
                      onClick={() => { if (whole !== full) changeArea(crop, full); }}>
                      {full ? (warPath ? (ru?'Авторамка':'Auto frame') : (ru ? 'Целиком' : 'Full image')) : (ru ? 'Область' : 'Selection')}
                    </button>
                  ))}
                </div>
                <div className="flex">
                  <button type="button" className={iconButton} title={resetLabel} aria-label={resetLabel}
                    disabled={scanning || whole} onClick={() => changeArea(INITIAL_CROP)}>
                    <RotateCcw size={18} />
                  </button>
                  <button type="button" className={iconButton} title={zoomLabel} aria-label={zoomLabel} onClick={toggleZoom}>
                    {zoomed ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
                  </button>
                </div>
              </>
            ) : <h2 className="px-2 text-sm font-semibold">{ru ? 'Оригинал' : 'Original'}</h2>}
          </div>
          {source ? (
            <div className={`flex flex-col bg-[var(--background)] ${panel}`}>
              <div ref={viewport} className="flex min-h-0 flex-1 overflow-auto p-3 [container-type:size]">
                <ReactCrop
                  key={source.url}
                  crop={whole ? undefined : crop}
                  disabled={scanning || saving || whole}
                  keepSelection={zoomed}
                  minWidth={16}
                  minHeight={16}
                  onChange={(_, next) => changeArea(next)}
                  onComplete={(_, next) => { if (!next.width || !next.height) changeArea(INITIAL_CROP); }}
                  className="m-auto shrink-0 [--rc-drag-handle-bg-colour:#2563eb] [--rc-border-color:white] [&_.ReactCrop__drag-handle]:rounded-full"
                  style={{
                    width: size ? `min(100%, ${100 * size.width / size.height}cqh)` : '100%',
                    ...(zoomed && size && { width: `max(100%, min(200%, ${200 * size.width / size.height}cqh))`, maxWidth: 'none' }),
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img ref={image} src={source.url} alt={source.file.name} className="w-full" draggable={false}
                    style={{ touchAction: zoomed ? 'pan-x pan-y' : undefined }}
                    onLoad={({ currentTarget }) => setSize({ width: currentTarget.naturalWidth, height: currentTarget.naturalHeight })}
                    onError={() => {
                      setSource(null);
                      setError(ru ? 'Не удалось открыть изображение.' : 'Cannot open this image.');
                    }} />
                </ReactCrop>
              </div>
              <div className="flex items-center justify-between gap-2 px-4 pb-3 text-xs text-[var(--foreground-soft)]">
                <span className="truncate">{whole ? source.file.name : (ru ? 'Переместите рамку или потяните за края' : 'Move the frame or drag its edges')}</span>
                {area && <span className="shrink-0 tabular-nums">{area.width} × {area.height}</span>}
              </div>
            </div>
          ) : (
            <div className={`p-4 ${panel}`}>
              <button type="button" onClick={() => input.current?.click()}
                className="flex size-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--border)] text-sm transition hover:border-[var(--accent-text)] hover:bg-[var(--surface-hover)]">
                <ImageUp size={32} strokeWidth={1.6} className="mb-2 text-[var(--accent-text)]" />
                <span className="font-semibold text-[var(--accent-text)]">{ru ? 'Выбрать скриншот' : 'Choose screenshot'}</span>
                <span className="text-xs text-[var(--foreground-soft)]">PNG, JPEG · {ru ? 'до 5 МБ' : 'up to 5 MB'}</span>
              </button>
            </div>
          )}
        </div>
        <div className="min-w-0" aria-live="polite" aria-busy={scanning}>
          <div className="flex h-14 items-center justify-between gap-2 border-b border-[var(--border)] px-5">
            <h2 className="text-sm font-semibold">{ru ? 'Результат' : 'Result'}</h2>
            {result && <button type="button" disabled={saving || scanning} onClick={async () => {
              if (await canDiscard()) { setResult(null); setDraft(undefined); }
            }}
              className="text-xs text-[var(--foreground-soft)] hover:underline">
              {ru ? 'Отменить' : 'Discard'}
            </button>}
            {result?.visual ? <span className="text-xs">{ru ? 'Скриншотов' : 'Screenshots'} · {result.visual.count}</span> : result && <span className="text-xs text-[var(--foreground-soft)]">
              {result.width} × {result.height} · {result.processingTimeMs} {ru ? 'мс' : 'ms'}
            </span>}
          </div>
          {result?.visual && draft && !backToNames && <button type="button" className="mx-3 mb-2 rounded-xl border border-blue-500/60 bg-blue-500/10 px-4 py-3 text-sm font-bold text-[var(--accent-text)] hover:bg-blue-500/20" disabled={saving}
            onClick={()=>setBackToNames(true)}>← {ru?'Вернуться к проверке ников':'Back to names'}</button>}
          {result?.visual && (!draft || backToNames) ? <GroupReview key={scanNumber} data={result.visual} ru={ru} panel="h-[72svh] min-h-[30rem]"
            confirm={acceptNames} previous={namesReview} open={setOriginal}
            known={[...players.map(p=>p.name),...teams.BLUE.keys()]} opponents={[...teams.RED.keys()]} />
          : result && (war || historyError) ? (
            <AttackTable players={players} key={scanNumber} rows={result.rows} rawText={result.rawText} panel={result.visual ? 'h-[72svh] min-h-96' : panel} teams={teams} alliance={!!warPath} review={result.review}
              draft={draft} onDraft={batch ? saveDraft : undefined} onSource={setOriginal} next={!result.visual && !!batch && batch.files.length > 1}
              screenshots={result.visual && batch ? {data:result.visual,files:batch.files,original,open:setOriginal,skip:!!namesReview?.skip} : undefined}
              order={warPath && war ? { path: historyPath + '/preview', revision: war.revision, newest, prepend,
                replace: false, initial: result.preview && { ...result.preview, prepend: !!result.prepend } } : undefined}
              saving={saving || scanning} canSave={!!war && !stale} onSave={rows => saveHistory(rows, true)} />
          ) : added > 0 ? (
            <div role="status" className={`flex flex-col items-center justify-center gap-3 text-center ${panel}`}>
              <p className="text-[var(--success-text)]">{ru ? `Добавлено атак в историю — ${added}` : `Added ${added} attacks to history`}</p>
              {!source && <button type="button" onClick={() => input.current?.click()} className="text-[var(--accent-text)] hover:underline">
                {ru ? 'Выбрать следующий скриншот' : 'Choose next screenshot'}
              </button>}
            </div>
          ) : (
            <div className={`flex flex-col items-center justify-center gap-3 p-5 text-center text-sm text-[var(--foreground-soft)] ${panel}`}>
              <TextAlignStart size={30} strokeWidth={1.5} aria-hidden />
              {ru ? 'Здесь появится таблица атак' : 'The attack table will appear here'}
            </div>
          )}
        </div>
      </div>
      </div>}
      </div>
      {historyError && <p role="alert" className="mt-3 text-sm text-[var(--danger-text)]">{historyError}</p>}
      {warPath && (stale || (!war && historyError)) && (
        <button className="mt-2 text-sm text-[var(--accent-text)]" onClick={async () => {
          if (editing && !await canDiscard()) return;
          setEditing(false);
          setStale(false);
          setHistoryError('');
          setWar(null);
          setRefresh(n => n + 1);
        }}>{ru ? 'Обновить историю' : 'Reload history'}</button>
      )}
      {war && (editing ? (
        <div className="mt-4 rounded-xl border border-[var(--border)]">
          <button type="button" disabled={saving} className="p-3 text-sm text-[var(--accent-text)]" onClick={async () => {
            if (await canDiscard()) { setNewest(!!war.newestFirst); setEditing(false); }
          }}>
            {ru ? 'Отменить изменения' : 'Cancel changes'}
          </button>
          <AttackTable players={players} rows={war.attacks} teams={teams} panel="h-[60svh]" alliance editing allowEmpty={war.attacks.length > 0}
            order={{ path: historyPath + '/preview', revision: war.revision, newest, prepend: false, replace: true,
              initial: { ...war, newestFirst: !!war.newestFirst, prepend: false } }}
            saving={saving} canSave={!stale} onSave={saveHistory} />
        </div>
      ) : warPath ? <WarLedger key={war.revision} war={war} path={warPath} readOnly={readOnly}
        opponentSize={sizes?.red ?? 30}
        players={players} accountsChanged={() => setRosterRefresh(n => n + 1)} maxAccounts={sizes?.blue ?? 30}
        correct={(index, choice) => void saveHistory(war.attacks.map((row, i) => i !== index ? row : {
          ...row, targetDefeated: choice === 'AUTO' ? null : choice.startsWith('SUCCESS'),
          cleanup: choice === 'AUTO' ? null : choice.endsWith('CLEANUP'),
        }))}
        disabled={saving || scanning || !!result || stale} rename={rename}
        edit={() => { setNewest(!!war.newestFirst); setShowScanner(false); setEditing(true); }}
        refresh={async () => {
          if (!await canDiscard()) return;
          setWar(null);
          setHistoryError('');
          setRefresh(n => n + 1);
        }} />
      : <WarSummary key={war.revision} teams={teams} attacks={war.attacks}
        disabled={saving || scanning || !!result || stale} save={saveHistory} />)}
    </section>
  );
}
