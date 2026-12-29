import { createRoot } from 'react-dom/client';
import type { Attack, Finding, Team } from './war';
import type { RosterEntry } from './NicknameField';

export type Sizes = { blue: number; red: number; teamUnused: number | null; opponentUnused: number | null };

export function counts(rows: Attack[], sizes: Sizes, players: RosterEntry[], ru: boolean) {
  const aliases = new Map(players.flatMap(p=>p.aliases.map(alias=>[alias,p.name] as const)));
  const accounts = new Map(players.map(p=>[p.name,p.accounts]));
  return (['BLUE','RED'] as Team[]).map(team=>{
    const own = team==='BLUE';
    const size = own ? sizes.blue : sizes.red;
    const unused = own ? sizes.teamUnused : sizes.opponentUnused;
    const names = new Set(rows.map(r=>r.team===team ? r.leftName : r.rightName)
      .filter(n=>n && !/^(unknown|неизвестный|неизвестно|\?{1,3})$/i.test(n)).map(n=>own ? aliases.get(n) ?? n : n));
    const participants = [...names].reduce((sum,n)=>sum+(own ? accounts.get(n) ?? 1 : 1),0);
    const actual = rows.filter(r=>r.team===team).length;
    const expected = unused == null ? null : size*6-unused;
    const diff = expected == null ? 0 : actual-expected;
    const label = own ? (ru?'Наш альянс':'Our team') : (ru?'Соперник':'Opponent');
    const status = diff<0 ? (ru?'Не хватает ':'Missing ')+(-diff) : diff>0 ? (ru?'Лишних атак ':'Extra attacks ')+diff : '';
    return { label, size, participants, unique:names.size, actual, expected, unused, status };
  });
}

export function Completeness({data,ru}:{data:ReturnType<typeof counts>;ru:boolean}) {
  const sum = data.reduce((n,x)=>n+x.actual,0);
  const target = data.some(x=>x.expected==null) ? '—' : data.reduce((n,x)=>n+x.expected!,0);
  return <section className="mb-4 rounded-xl border border-[var(--border)] p-3 text-sm">
    <strong>{ru?'Атаки в истории':'Recorded attacks'} · {sum} / {target}</strong>
    <div className="mt-2 grid grid-cols-2 gap-3">{data.map(x=><div key={x.label}>
      {x.label} · {x.actual} / {x.expected ?? '—'}
      <div className="text-xs">{ru?'Не использовано':'Unused'} · {x.unused ?? '—'}</div>
      {x.status && <div className="font-semibold text-[var(--warning-text)]">{x.status}</div>}
      {x.participants>x.size && <div className="text-[var(--warning-text)]">{ru?'Ников':'Names'} · {x.unique} · {ru?'Аккаунтов':'Accounts'} · {x.participants} / {x.size}</div>}
    </div>)}</div>
    {target==='—' && <p>{ru?'Для сверки укажите неиспользованные атаки обеих сторон.':'Set unused attacks for both teams to check totals.'}</p>}
  </section>;
}

export function chooseDuplicates(ru:boolean, attacks:Attack[], matches:Finding[]) {
  return new Promise<'skip'|'all'|'cancel'>(resolve=>{
    const dialog=document.createElement('dialog');
    dialog.className='m-auto w-[min(94vw,36rem)] rounded-2xl bg-[var(--surface)] p-4 text-[var(--foreground)] backdrop:bg-black/60';
    document.body.append(dialog);
    const root=createRoot(dialog);
    dialog.onclose=()=>{
      root.unmount();
      dialog.remove();
      resolve(dialog.returnValue==='skip'?'skip':dialog.returnValue==='all'?'all':'cancel');
    };
    const remaining=attacks.length-matches.length;
    root.render(<div className="space-y-3 text-sm">
      <h3 className="text-lg font-bold">{ru?'Совпадения с сохранённой историей':'Matches in saved history'}</h3>
      <p>{ru?'В загрузке':'Uploaded'} · {attacks.length}　{ru?'Совпало':'Matched'} · {matches.length}　{ru?'Новых':'New'} · {remaining}</p>
      <details>
        <summary className="cursor-pointer underline">{ru?'Проверить все совпадения':'Review all matches'}</summary>
        <ol className="max-h-[42svh] overflow-auto">
          {matches.map(({row,savedRow})=>{
            const a=attacks[row];
            return <li key={row} className="my-1 rounded bg-amber-500/10 p-2 [overflow-wrap:anywhere]">
              #{row+1} → {ru?'в истории':'saved'} №{savedRow!+1} · <bdi>{a.leftName}</bdi> · {a.score} · <bdi>{a.rightName}</bdi>
            </li>;
          })}
        </ol>
      </details>
      <p>{ru?'Одинаковые атаки могут быть реальными. Сверьте строки перед пропуском.':'Matching hits may be legitimate. Check before skipping.'}</p>
      <div className="flex flex-wrap gap-2">
        <button className="rounded-lg bg-blue-600 p-3 text-white" onClick={()=>dialog.close('skip')}>
          {remaining ? (ru?'Добавить только новые':'Add new only') : (ru?'Пропустить все совпадения':'Skip all matches')}
        </button>
        <button className="rounded-lg border p-3" onClick={()=>dialog.close('all')}>{ru?'Сохранить все атаки':'Save all hits'}</button>
        <button className="p-3" onClick={()=>dialog.close()}>{ru?'Отмена':'Cancel'}</button>
      </div>
    </div>);
    dialog.showModal();
  });
}
