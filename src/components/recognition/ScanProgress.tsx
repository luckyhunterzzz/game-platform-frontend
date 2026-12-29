import { CircleCheck, LoaderCircle } from 'lucide-react';
import { scannerBusy } from './retryScan';

export default function ScanProgress({label,total,done,ru}:{label:string;total:number;done:number;ru:boolean}) {
  const complete=total>0 && done===total;
  return <div role="status" className="my-3 space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-strong)] p-3 text-sm">
    <div className="flex items-center gap-2">
      {complete?<CircleCheck size={18} className="shrink-0 text-emerald-500"/>:<LoaderCircle size={18} className="shrink-0 animate-spin text-blue-400"/>}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {total>0 && <span className="shrink-0 tabular-nums">{ru?'Готово':'Done'} {done}/{total} · {Math.floor(done*100/total)}%</span>}
    </div>
    <progress className="block h-2 w-full accent-blue-500" aria-label={label} max={total||1} value={total?done:undefined}/>
  </div>;
}

export function scanError(reason:unknown,ru:boolean,defense=false) {
  if (scannerBusy(reason)) return ru?
    'Сканер занят. Из-за высокой нагрузки сервер пока не может принять ещё один запрос. Повторите попытку чуть позже.':
    'The scanner is busy due to high demand. Please try again shortly.';
  const message=reason instanceof Error?reason.message:'';
  const status=reason && typeof reason==='object' && 'status' in reason?Number(reason.status):0;
  if(status===401||status===403) return ru?'Проверьте вход и права доступа к войне.':'Check sign-in and war permissions.';
  if(status===413) return ru?'Слишком большой файл.':'File too large.';
  if(status>=500 || reason instanceof TypeError) return ru?'Сервис распознавания недоступен. Повторите позже.':'Scanner unavailable. Try again later.';
  if(/too many names/i.test(message)) return ru?'Слишком много ников. Разделите загрузку на части.':'Too many names. Split the batch.';
  if(defense) return ru?'Проверьте сторону команды и загрузите снимок поля с оборонами. Историю атак загружайте в сканер атак.':'Check the team and upload a battlefield screenshot. Use the attack scanner for attack history.';
  if(/determine teams|selected table area|attack table|incomplete nickname/i.test(message))
    return ru?'Не удалось разобрать таблицу атак. Выделите строки целиком с обоими никами и очками. Скриншоты поля загружайте во вкладке «Оборона».':'Select the attack table with both names and scores. Upload battlefield screenshots under Defense.';
  return ru?'Не удалось распознать атаки. Проверьте файл и границы таблицы.':'Cannot read attacks. Check the file and table selection.';
}
