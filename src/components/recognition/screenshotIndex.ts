import type { Draft } from './AttackTable';
import type { VisualBatch } from './VisualBatch';

export function screenshotIndex(data: VisualBatch, rows: Draft[], skip: boolean) {
  const positions = new Map<string, number>();
  rows.forEach((row, i) => {
    if (row.visual) positions.set(row.visual.key, i + 1);
  });
  // Both images at an overlap should point to the surviving row, even if the complete copy came second.
  const groups = new Map<string, number>();
  if (skip) for (const hit of data.rows) {
    const position = positions.get(hit.key);
    if (position) groups.set(hit.group, position);
  }
  const pages = Array.from({length:data.count}, () => ({
    marks: [] as {position:number; top:number; gap:boolean; partial:boolean}[],
    omitted: false,
  }));
  for (const issue of data.issues) pages[issue.file].omitted = true;
  const previous = new Map<number, number>();
  const steps = pages.map(() => [] as number[]);
  for (const hit of data.rows) {
    const center = hit.y + hit.height / 2;
    const last = previous.get(hit.file);
    if (last != null && center > last) steps[hit.file].push(center - last);
    previous.set(hit.file, center);
  }
  const pitch = steps.map(list => list.length < 3 ? undefined :
    list.sort((a,b)=>a-b)[Math.floor((list.length-1)/2)]);
  previous.clear();
  for (const hit of data.rows) {
    const position = positions.get(hit.key) ?? groups.get(hit.group);
    if (!position) continue;
    const center = hit.y + hit.height / 2;
    const last = previous.get(hit.file);
    const step = pitch[hit.file];
    pages[hit.file].marks.push({position, top:center / hit.imageHeight * 100,
      gap:last != null && !!step && center - last > step * 1.6, partial:!!hit.partial});
    previous.set(hit.file, center);
  }
  return pages.map(page => {
    const numbers = page.marks.map(mark=>mark.position);
    const first = numbers.length ? Math.min(...numbers) : undefined;
    const last = numbers.length ? Math.max(...numbers) : undefined;
    const target = page.marks.find(mark=>mark.gap)?.position ??
      page.marks.find(mark=>mark.partial)?.position ?? first;
    return {...page, first, last, target, warning:page.omitted || !first || page.marks.some(m=>m.gap || m.partial)};
  });
}
