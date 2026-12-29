import { useState } from 'react';
import NicknameField from './NicknameField';
import type { PercentCrop } from 'react-image-crop';
import type { useApi } from '@/lib/use-api';
import { type Team, teamColor } from './war';
import type { Draft } from './AttackTable';
import { groupNicknames } from './groupNicknames';
import { retryScan } from './retryScan';

type Player = { team: Team; signature: string; name: string; x: number; y: number; width: number; height: number; similar: number | null };
type Hit = { left: number; right: number; score: number | null; uncertain: boolean; y: number; height: number; partial?: boolean };
type Sample = Player & { fingerprint: string; ink?: string };
type Page = { added: Sample[]; rows: Hit[]; fragments?: {y:number;height:number}[] };
export type ScanCache = { area:string; pages:WeakMap<File,Page>; names:Map<string,string> };
export function newCache(): ScanCache { return { area:'',pages:new WeakMap(),names:new Map() }; }
export type Columns = [number,number,number,number];
export type NameReview = {names:string[];skip:boolean};
type Mask = { width: number; height: number; ink: string };
export type VisualBatch = {
  players: (Player & { picture: string })[];
  rows: (Hit & { picture: string; source: string; file:number; overlap: boolean; boundary:boolean;
    key:string; group:string; imageHeight:number })[];
  issues:{file:number;picture:string}[];
  count: number;
};

function matches(a: Hit, b: Hit) {
  return a.score != null && a.score === b.score && a.left === b.left && a.right === b.right;
}

// Keep the full copy when one clipped endpoint breaks an otherwise exact overlap.
function markOverlap(accepted: VisualBatch['rows'], page: VisualBatch['rows'], players: VisualBatch['players']) {
  for (let n=Math.min(accepted.length,page.length); n>=2; n--) {
    const start=accepted.length-n;
    let clipped=-1;
    let exact=0;
    for (let i=0; i<n; i++) {
      const old=accepted[start+i], next=page[i];
      if (matches(old,next)) {
        if (!old.partial && !next.partial) exact++;
        continue;
      }
      if (clipped!==-1 || players[old.left].team!==players[next.left].team ||
          !(i===0 && next.partial && !old.partial || i===n-1 && old.partial && !next.partial)) {
        clipped=-2;
        break;
      }
      clipped=i;
    }
    if (clipped===-2 || (clipped>=0 && exact<3)) continue;
    for (let i=0; i<n; i++) {
      const old=accepted[start+i], next=page[i];
      next.group=old.group;
      if (old.partial && !next.partial) {
        old.overlap=true;
        accepted[start+i]=next;
      } else next.overlap=true;
    }
    return n;
  }
  return 0;
}

export async function scanBatch(files: File[], path: string, crop: PercentCrop,
  post: ReturnType<typeof useApi>['apiPostFormData'], json: ReturnType<typeof useApi>['apiPostJson'],
  signal: AbortSignal, progress: (n: number) => void, cache=newCache(), columns?:Columns, waiting?:(n:number)=>void) {
  const issues:VisualBatch['issues']=[];
  const samples: (Sample & { picture: string })[] = [];
  const pages: VisualBatch['rows'][] = [];
  const rows: VisualBatch['rows'] = [];
  const accepted: VisualBatch['rows'] = [];
  const area = { x: crop.x/100, y: crop.y/100, width: crop.width/100, height: crop.height/100,
    ...(columns && {x:columns[0], scoreLeft:columns[1], scoreRight:columns[2], width:columns[3]-columns[0]}) };
  const geometry=JSON.stringify(area);
  if(cache.area!==geometry) Object.assign(cache,newCache(),{area:geometry});
  for (const [i,file] of files.entries()) {
    signal.throwIfAborted();
    progress(i+1);
    const body = new FormData();
    body.append('file',file);
    body.append('input', new Blob([JSON.stringify({ area, roster: [] })], { type: 'application/json' }));
    const page = cache.pages.get(file) ?? await retryScan(()=>post<Page>(path + '/visual?samples=true', body, { signal }),signal,waiting);
    cache.pages.set(file,page);
    const offset = samples.length;
    const bitmap = await createImageBitmap(file);
    try {
      function picture(x: number, y: number, width: number, height: number) {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1,48/height);
        canvas.width = Math.max(1,Math.round(width*scale));
        canvas.height = Math.max(1,Math.round(height*scale));
        canvas.getContext('2d')!.drawImage(bitmap,x,y,width,height,0,0,canvas.width,canvas.height);
        return canvas.toDataURL();
      }
      for (const p of page.added) {
        samples.push({ ...p, name: p.name.trim().slice(0,128),
          picture: picture(p.x,p.y,p.width,p.height) });
      }
      for (const fragment of page.fragments ?? []) issues.push({file:i,
        picture:picture(0,fragment.y,bitmap.width,fragment.height)});
      pages.push(page.rows.map((hit,j) => ({ ...hit, left: offset+hit.left, right: offset+hit.right,
        file:i, boundary:j<2 || j>=page.rows.length-2, imageHeight:bitmap.height,
        key:i+':'+j, group:i+':'+j,
        overlap: false, source: file.name + ' · #' + (j+1),
        picture: picture(0,hit.y,bitmap.width,hit.height) })));
    } finally { bitmap.close(); }
  }
  progress(files.length+1);
  const { indices, representatives, similar } = await groupNicknames(samples, signal);
  const players = representatives.map((index, group) => {
    const { team, signature, name, x, y, width, height, picture } = samples[index];
    return { team, signature, name, x, y, width, height, picture, similar: similar[group] };
  });
  const pending = representatives.flatMap((index, group) => {
    const { width, height, ink } = samples[index];
    return ink ? [{ group, mask: { width, height, ink } }] : [];
  });
  for (let i = 0; i < pending.length; i += 12) {
    const chunk = pending.slice(i, i+12);
    const missing=chunk.filter(p=>!cache.names.has(JSON.stringify(p.mask)));
    if(missing.length) {
      const names = await retryScan(()=>json<{masks: Mask[]}, string[]>(path + '/visual/names',
        { masks: missing.map(p => p.mask) }, { signal }),signal,waiting);
      missing.forEach((p,j)=>cache.names.set(JSON.stringify(p.mask),names[j].trim().slice(0,128)));
    }
    chunk.forEach(({group,mask})=>{players[group].name=cache.names.get(JSON.stringify(mask))!;});
  }
  // Overlaps must use final group IDs, including matches found on later pages.
  for (const page of pages) {
    for (const hit of page) {
      hit.left = indices[hit.left];
      hit.right = indices[hit.right];
    }
    const n=markOverlap(accepted,page,players);
    accepted.push(...page.slice(n));
    rows.push(...page);
  }
  signal.throwIfAborted();
  return { players, rows, count: files.length, issues };
}

export function GroupReview({ data, ru, panel, confirm, known, opponents, previous, open }: {
  previous?:NameReview; open:(file:number)=>void;
  known: string[]; opponents: string[];
  data: VisualBatch; ru: boolean; panel: string; confirm: (draft: Draft[], review:NameReview) => void;
}) {
  const [names,setNames] = useState(() => previous?.names ?? data.players.map(p => p.name));
  const [skip,setSkip] = useState(previous?.skip ?? true);
  const overlap = data.rows.filter(row => row.overlap);
  const rows = data.rows.filter(row => !skip || !row.overlap);
  const used = new Set(rows.flatMap(r=>[r.left,r.right]));
  function accept() {
    confirm(rows.map(hit => ({
      team: data.players[hit.left].team, leftName: names[hit.left].trim(), rightName: names[hit.right].trim(),
      leftPattern: data.players[hit.left].signature, rightPattern: data.players[hit.right].signature,
      score: hit.score?.toString() ?? '', leftOcr: null, rightOcr: null,
      visual: { picture: hit.picture, source: hit.source, uncertain: hit.uncertain, left:hit.left, right:hit.right,
        file:hit.file, key:hit.key, partial:hit.partial, boundary:hit.boundary },
    })),{names:names.map(n=>n.trim()),skip});
  }
  return <section className={`flex min-w-0 flex-col gap-3 p-3 text-sm ${panel}`}>
    <strong>{ru ? 'Проверьте ники' : 'Review names'} · {used.size}</strong>
    <p className="text-xs">{ru ? 'Исправление применяется ко всем строкам группы. Одинаковые имена одной команды объединятся.' :
      'Changes apply to all rows in a group. Identical names on one team will merge.'}</p>
    {!!overlap.length && <details className="max-h-40 overflow-auto text-xs text-[var(--warning-text)]">
      <summary className="cursor-pointer">{ru ? 'Совпадения на стыках' : 'Overlapping rows'} · {overlap.length}</summary>
      {overlap.map(row => <button type="button" className="block text-left underline" key={row.file+row.source} onClick={()=>open(row.file)}>{row.source} · {row.score}</button>)}
    </details>}
    {!!overlap.length && <label><input type="checkbox" disabled={!!previous} checked={skip} onChange={e => setSkip(e.target.checked)} /> {ru ? 'Исключить совпадения' : 'Exclude overlaps'}</label>}
    <div className="min-h-0 flex-1 overflow-auto">
      {(['BLUE','RED'] as const).map(team => <div key={team} className={teamColor(team)}>
        <h3 className="sticky top-0 bg-[var(--surface-strong)] p-2 font-semibold">{team === 'BLUE' ? (ru ? 'Наш альянс' : 'Our team') : (ru ? 'Соперник' : 'Opponent')}</h3>
        {data.players.map((p,i) => p.team !== team || !used.has(i) ? null :
          <div key={i} className="grid grid-cols-[40%_1fr_auto] items-center gap-2 border-b border-[var(--border)] py-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="max-h-8 max-w-full" src={p.picture} alt={'#'+(i+1)} />
            <NicknameField label={(ru ? 'Ник ' : 'Name ')+(i+1)} title={p.name} value={names[i]} ru={ru}
              known={team==='BLUE'?known:[]}
              names={[...(team==='RED'?opponents:[]), ...names.filter((_,j)=>used.has(j) && i!==j && data.players[j].team===team).map(n=>n.trim())]}
              className="w-full min-w-0 rounded-lg bg-[var(--input-bg)] p-2" onChange={name => setNames(names.map((v,j) => i===j ? name : v))} />
            <span className="text-xs">×{rows.filter(h => h.left===i || h.right===i).length}</span>
            {names[i].trim() && names.some((n,j)=>used.has(j) && j!==i && data.players[j].team===team && n.trim()===names[i].trim()) &&
              <span className="col-span-3 text-xs text-[var(--warning-text)]">{ru?'Одинаковый ник. Статистика будет общей.':'Same name. Statistics will be combined.'}</span>}
            {p.similar != null && used.has(p.similar) && names[p.similar] && names[p.similar] !== names[i] &&
              <button type="button" className="col-span-3 flex flex-wrap items-center gap-2 rounded-lg bg-amber-500/10 p-2 text-xs text-[var(--warning-text)]"
                onClick={() => setNames(names.map((v,j) => i===j ? names[p.similar!] : v))}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={data.players[p.similar].picture} alt="" className="max-h-6 max-w-32" />
                {ru ? 'Использовать имя' : 'Use name'} <bdi>{names[p.similar]}</bdi>
              </button>}
          </div>)}
      </div>)}
    </div>
    <button className="rounded-xl bg-blue-600 p-3 font-semibold text-white disabled:opacity-50"
      disabled={!rows.length || names.some((n,i) => used.has(i) && !n.trim())} onClick={accept} type="button">{ru ? 'Проверить атаки' : 'Review attacks'} · {rows.length}</button>
  </section>;
}
