export type FileOrder = 'name' | 'date' | 'manual';

const compare = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

export function sortFiles(files: File[], order: FileOrder = 'name') {
  if (order === 'manual') return [...files];
  return [...files].sort((a,b) =>
    (order === 'date' ? a.lastModified - b.lastModified : 0) || compare.compare(a.name,b.name));
}

// Check each numbered series independently. Ignore timestamp-style filenames.
export function missingNumbers(files: File[]) {
  const series = new Map<string, Set<number>>();
  for (const file of files) {
    const match = /^(.*?)(\d{1,6})\.(?:png|jpe?g)$/i.exec(file.name);
    if (!match || /\d$|\d{4}[-_. ]?\d{2}[-_. ]?\d{2}/.test(match[1])) continue;
    const prefix = match[1].toLowerCase();
    const numbers = series.get(prefix) ?? new Set<number>();
    numbers.add(Number(match[2]));
    series.set(prefix,numbers);
  }
  const gaps: string[] = [];
  for (const [prefix, values] of series) {
    const numbers = [...values].sort((a,b) => a-b);
    for (let i=1; i<numbers.length; i++) {
      const first = numbers[i-1]+1, last = numbers[i]-1;
      if (first <= last) gaps.push(prefix + first + (first === last ? '' : '–' + last));
    }
  }
  return gaps;
}
