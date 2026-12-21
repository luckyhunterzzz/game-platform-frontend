import { useEffect, useState } from 'react';
import { useApi } from '@/lib/use-api';
import type { AttackRow, Outcome } from './war';
import type { Draft } from './AttackTable';

export type Preview = { revision: string; attacks: AttackRow[]; newestFirst: boolean };
export type Order = {
  path: string; revision: string; newest: boolean; prepend: boolean; replace: boolean;
  initial?: Preview & { prepend: boolean };
};

function input(row: Draft | AttackRow) {
  return {
    leftName: row.leftName?.trim() ?? '', rightName: row.rightName?.trim() ?? '',
    score: row.score === '' || row.score == null ? null : Number(row.score),
    team: row.team, targetDefeated: row.targetDefeated ?? null, cleanup: row.cleanup ?? null,
  };
}

type Response = { key: string; outcomes?: Outcome[]; review?: boolean[] };

export function usePreview(rows: Draft[], order: Order | undefined, typing: boolean) {
  const { apiJson } = useApi();
  const [last, setLast] = useState<Response>();
  const path = order?.path;
  const body = order && rows.length ? JSON.stringify({
    revision: order.revision, newestFirst: order.newest, prepend: order.prepend,
    replace: order.replace, attacks: rows.map(input),
  }) : '';
  const key = path + body;
  const initial = order?.initial;
  const matches = !!initial && initial.revision === order?.revision &&
    initial.newestFirst === order.newest && initial.prepend === order.prepend &&
    initial.attacks.length === rows.length &&
    rows.every((row, i) => JSON.stringify(input(row)) === JSON.stringify(input(initial.attacks[i])));
  const request = !!path && !!body && !matches;

  useEffect(() => {
    if (!request || !path) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(async () => {
      try {
        const result = await apiJson<Preview>(path, { method: 'POST', body, signal,
          headers: { 'Content-Type': 'application/json' } });
        if (!signal.aborted) setLast({ key, outcomes: result.attacks.map(a => a.outcome ?? 'UNKNOWN'),
          review: result.attacks.map(a => !!a.estimate?.needsReview || a.outcome === 'UNKNOWN') });
      } catch {
        if (!signal.aborted) setLast({ key });
      }
    }, typing ? 400 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [apiJson, body, key, path, request, typing]);

  const current = last?.key === key ? last : undefined;
  return {
    predicted: matches ? initial.attacks.map(a => a.outcome) : current?.outcomes ?? [],
    flagged: last?.review,
    pending: request && !current,
    failed: request && !!current && !current.outcomes,
  };
}
