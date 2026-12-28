'use client';

import { useRef, useState } from 'react';
import { Copy, Eye, Share2, X } from 'lucide-react';
import { useApi } from '@/lib/use-api';
import { useI18n } from '@/lib/i18n/i18n-context';
import { teamColor, type Team } from '../recognition/war';
import { ask } from './ask';
import { WarReport, type Report } from './WarReport';

const teams = ['BLUE','RED'] as const;
const parts = ['ATTACK','DEFENSE','LINEUPS'] as const;
type Section = 'HISTORY' | `${Team}_${typeof parts[number]}`;
const group = (team: Team) => parts.map(p => `${team}_${p}` as const);
const all: Section[] = ['HISTORY', ...teams.flatMap(group)];
type Link = { token: string; label: string; expiresAt: string | null; sections: Section[] };
const button = 'inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2 text-sm font-semibold hover:border-blue-500 disabled:opacity-50';
const field = 'mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--input-bg)] p-2 text-base';
const dialogStyle = 'm-auto max-h-[92dvh] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-[var(--foreground)] shadow-xl backdrop:bg-black/60 sm:p-6';

export default function WarShares({ path }: { path: string }) {
  const { locale } = useI18n();
  const ru = locale === 'ru';
  const { apiJson, apiPostJson, apiDeleteVoid } = useApi();
  const dialog = useRef<HTMLDialogElement>(null);
  const viewer = useRef<HTMLDialogElement>(null);
  const [sections,setSections] = useState(all);
  const [days,setDays] = useState('');
  const [label,setLabel] = useState('');
  const [links,setLinks] = useState<Link[]>([]);
  const [preview,setPreview] = useState<Report>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [copied,setCopied] = useState('');
  const [created,setCreated] = useState('');
  const teamName = (team: Team) => team === 'BLUE' ? (ru?'Синие':'Blue') : (ru?'Красные':'Red');
  const names = ru ? ['Атака','Оборона','Составы обороны'] : ['Attack','Defense','Defense lineups'];
  const history = ru?'История всех атак':'Full attack history';
  const forever = ru?'Бессрочно':'No expiration';
  const url = (token: string) => window.location.origin+'/war/share/'+token;

  function checkbox(keys: Section[], caption: string) {
    const count = keys.filter(k => sections.includes(k)).length;
    return <label className="flex cursor-pointer items-center gap-2 py-1.5">
      <input type="checkbox" className="size-4 accent-blue-600" checked={count === keys.length}
        ref={node => { if (node) node.indeterminate = count > 0 && count < keys.length; }}
        onChange={e => setSections(e.target.checked ? [...new Set([...sections,...keys])] : sections.filter(k => !keys.includes(k)))}/>
      {caption}
    </label>;
  }
  function describe(keys: Section[]) {
    return [keys.includes('HISTORY') && history, ...teams.map(team => {
      const selected = group(team).flatMap((key,i) => keys.includes(key) ? [names[i]] : []);
      return selected.length > 0 && teamName(team)+' · '+selected.join(', ');
    })].filter(Boolean).join(' / ');
  }
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    setCopied('');
    try { await action(); }
    catch { setError(ru?'Не удалось выполнить запрос. Попробуйте ещё раз.':'Request failed. Please try again.'); }
    finally { setBusy(false); }
  }
  function open() {
    dialog.current?.showModal();
    setLinks([]);
    setCreated('');
    run(async () => setLinks(await apiJson<Link[]>(path,{cache:'no-store'})));
  }
  function submit(view: boolean) {
    const body = {sections, label:label.trim(), expiresInDays:days ? Number(days) : null};
    run(async () => {
      if (view) {
        setPreview(await apiPostJson<typeof body, Report>(path+'/preview', body));
        viewer.current?.showModal();
      } else {
        const link = await apiPostJson<typeof body, Link>(path, body);
        setLinks(old => [link,...old]);
        setCreated(link.token);
        setLabel('');
        requestAnimationFrame(() => document.getElementById('share-'+link.token)?.scrollIntoView({block:'nearest'}));
      }
    });
  }
  async function revoke(token: string) {
    if (!await ask(ru,ru?'Отозвать ссылку? Она перестанет открываться у всех получателей.':'Revoke this link for everyone?')) return;
    run(async () => {
      await apiDeleteVoid(path+'/'+token);
      setLinks(old => old.filter(l => l.token !== token));
    });
  }
  async function copy(token: string) {
    setError('');
    try { await navigator.clipboard.writeText(url(token)); setCopied(token); }
    catch { setError(ru?'Выделите ссылку и скопируйте вручную.':'Select the link and copy it manually.'); }
  }
  return <>
    <button className={button} onClick={open} disabled={busy}><Share2 size={16}/>{ru?'Поделиться':'Share'}</button>
    <dialog ref={dialog} className={dialogStyle+' w-[min(95vw,38rem)]'} aria-labelledby="share-title">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="share-title" className="text-xl font-bold">{ru?'Поделиться итогами войны':'Share war results'}</h2>
        <button className={button} aria-label={ru?'Закрыть':'Close'} onClick={()=>dialog.current?.close()}><X size={18}/></button>
      </div>
      <p className="text-sm text-[var(--foreground-soft)]">{ru?'Любой, у кого есть ссылка, увидит выбранные разделы без входа. Итоги обновляются при открытии.':'Anyone with the link can view these sections without signing in. Results update on each visit.'}</p>
      <fieldset disabled={busy} className="mt-3 min-w-0 space-y-3 text-sm">
        <div className="font-semibold">{checkbox(all,ru?'Выбрать всё':'Select all')}</div>
        <div>{checkbox(['HISTORY'],history)}
          {sections.includes('HISTORY') && <p className="pl-6 text-xs text-[var(--foreground-soft)]">{ru?'Включает ники и результаты обеих команд.':'Includes names and results for both teams.'}</p>}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">{teams.map(team =>
          <div key={team} className="rounded-xl bg-[var(--surface-strong)] px-3 py-2">
            <div className={'font-semibold '+teamColor(team)}>{checkbox(group(team),teamName(team))}</div>
            {group(team).map((key,i)=><div key={key} className="pl-4">{checkbox([key],names[i])}</div>)}
          </div>)}</div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>{ru?'Название для себя':'Private label'}<input className={field} maxLength={80} value={label}
            placeholder={ru?'Необязательно':'Optional'} onChange={e=>setLabel(e.target.value)}/></label>
          <label>{ru?'Срок действия':'Expiration'}<select className={field} value={days} onChange={e=>setDays(e.target.value)}>
            <option value="">{forever}</option>
            {[1,3,7].map(n=><option key={n} value={n}>{n} {ru?(n===1?'день':n===3?'дня':'дней'):(n===1?'day':'days')}</option>)}
          </select></label>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button className={button} disabled={!sections.length} onClick={()=>submit(true)}><Eye size={16}/>{ru?'Предпросмотр':'Preview'}</button>
          <button className={button+' bg-blue-600 text-white'} disabled={!sections.length} onClick={()=>submit(false)}>{ru?'Создать ссылку':'Create link'}</button>
        </div>
      </fieldset>
      {error && <p role="alert" className="mt-3 text-sm text-[var(--danger-text)]">{error}</p>}
      <h3 className="mt-5 border-t border-[var(--border)] pt-4 font-bold">{ru?'Активные ссылки':'Active links'} · {busy?'…':links.length}</h3>
      {links.map(link=><section key={link.token} id={'share-'+link.token} className="mt-3 space-y-2 rounded-xl border border-[var(--border)] p-3 text-sm">
        {created===link.token && <p role="status" className="font-bold text-[var(--accent-text)]">{ru?'Ссылка создана':'Link created'}</p>}
        {link.label && <strong className="[overflow-wrap:anywhere]">{link.label}</strong>}
        <p>{describe(link.sections)}</p>
        <p className="text-xs text-[var(--foreground-soft)]">{link.expiresAt?(ru?'До ':'Until ')+new Date(link.expiresAt).toLocaleString(locale):forever}</p>
        <input readOnly className={field} value={url(link.token)} onFocus={e=>e.target.select()} aria-label={ru?'Ссылка':'Link'}/>
        <div className="flex flex-wrap gap-2">
          <button className={button} onClick={()=>copy(link.token)}><Copy size={15}/>{copied===link.token?(ru?'Скопировано':'Copied'):(ru?'Копировать':'Copy')}</button>
          <a className={button} target="_blank" rel="noreferrer" href={url(link.token)}>{ru?'Открыть':'Open'}</a>
          <button className={button+' text-[var(--danger-text)]'} disabled={busy} onClick={()=>revoke(link.token)}>{ru?'Отозвать':'Revoke'}</button>
        </div>
      </section>)}
    </dialog>
    <dialog ref={viewer} aria-label={ru?'Предпросмотр':'Preview'} onClose={()=>setPreview(undefined)} className={dialogStyle+' w-[min(96vw,80rem)]'}>
      <button className={button+' mb-3'} onClick={()=>viewer.current?.close()}>{ru?'Вернуться к настройкам':'Back to settings'}</button>
      {preview && <WarReport data={preview}/>}
    </dialog>
  </>;
}
