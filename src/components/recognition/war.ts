export type Team = 'BLUE' | 'RED';
export const opposite = (team: Team): Team => team === 'BLUE' ? 'RED' : 'BLUE';
export const teamColor = (team: Team | null) =>
  team === 'BLUE' ? 'text-[var(--accent-text)]' : team === 'RED' ? 'text-[var(--danger-text)]' : '';

export type AttackRow = {
  targetDefeated?: boolean | null;
  cleanup?: boolean | null;
  estimate?: { defeated: boolean | null; cleanup: boolean | null; averagePoints: number | null;
    cyclePoints: number; thresholdPoints: number | null; needsReview: boolean };
  outcome?: Outcome;
  team: Team | null;
  leftName: string | null;
  rightName: string | null;
  score: number | null;
  leftPattern: string | null;
  rightPattern: string | null;
};

export type Attack = AttackRow & {
  team: Team;
  leftName: string;
  rightName: string;
  score: number;
  leftOcr: string | null;
  rightOcr: string | null;
};

export type War = { revision: string; attacks: Attack[]; newestFirst?: boolean };
type Suggestion = { name: string; reason: string };
export type Finding = { row: number; left?: Suggestion | null; right?: Suggestion | null;
  savedRow?: number | null; earlierRow?: number | null };
export type Review = { revision: string; findings: Finding[] };
export const outcomes = {
  SUCCESS_ONE_SHOT: ['Шот', 'One-shot'],
  FAIL_FULL_ATTACK: ['Попытка шота', 'Failed full hit'],
  SUCCESS_CLEANUP: ['Добив', 'Cleanup'],
  FAIL_CLEANUP: ['Попытка добива', 'Failed cleanup'],
  SUCCESS: ['Победа', 'Success'],
  FAIL: ['Неудача', 'Failure'],
  UNKNOWN: ['Без исхода', 'Unknown'],
};
export type Outcome = keyof typeof outcomes;
export function duplicateLabel(finding: Finding | undefined, ru: boolean) {
  if (finding?.savedRow != null) return (ru ? 'Совпадение в истории №' : 'Matches saved #') + (finding.savedRow + 1);
  if (finding?.earlierRow != null) return (ru ? 'Возможный повтор №' : 'Possible repeat of #') + (finding.earlierRow + 1);
  return '';
}
type Player = {
  name: string;
  points: number;
  attacks: number;
  defenses: number;
  aliases: Set<string>;
  patterns: Set<string>;
};

export function roster(attacks: Attack[]) {
  const teams = { BLUE: new Map<string, Player>(), RED: new Map<string, Player>() };
  function player(team: Team, name: string, alias: string | null, pattern: string | null) {
    let entry = teams[team].get(name);
    if (!entry) {
      entry = { name, points: 0, attacks: 0, defenses: 0, aliases: new Set(), patterns: new Set() };
      teams[team].set(name, entry);
    }
    if (alias) entry.aliases.add(alias);
    if (pattern) entry.patterns.add(pattern);
    return entry;
  }
  for (const row of attacks) {
    const attacker = player(row.team, row.leftName, row.leftOcr, row.leftPattern);
    attacker.points += row.score;
    attacker.attacks++;
    player(opposite(row.team), row.rightName, row.rightOcr, row.rightPattern).defenses++;
  }
  return teams;
}

export type Teams = ReturnType<typeof roster>;

function similarPattern(a: string, b: string) {
  const x = atob(a), y = atob(b);
  let different = 0, ink = 0;
  for (let i = 0; i < x.length; i++) {
    const left = x.charCodeAt(i), right = y.charCodeAt(i);
    for (let n = left ^ right; n; n &= n - 1) different++;
    for (let n = left | right; n; n &= n - 1) ink++;
  }
  return ink > 40 && different <= ink * 0.15;
}

function similarName(a: string, b: string) {
  const x = Array.from(a.normalize().toLowerCase().replace(/\s/g, ''));
  const y = Array.from(b.normalize().toLowerCase().replace(/\s/g, ''));
  if (x.join('') === y.join('')) return true;
  if (Math.min(x.length, y.length) < 5 || Math.abs(x.length - y.length) > 1) return false;
  let i = 0;
  while (x[i] === y[i]) i++;
  // Allow a single substitution, insertion or deletion in a longer nickname.
  return x.slice(i + Number(x.length >= y.length)).join('') === y.slice(i + Number(y.length >= x.length)).join('');
}

export function suggest(players: Map<string, Player>, text: string | null, pattern: string | null) {
  if (text && players.has(text)) return text;
  const list = [...players.values()];
  const aliases = text ? list.filter(p => p.aliases.has(text)) : [];
  const visual = pattern ? list.filter(p => [...p.patterns].some(saved => similarPattern(pattern, saved))) : [];
  const matches = new Set([...aliases, ...visual]);
  if (matches.size === 1) return [...matches][0].name;
  if (matches.size > 1) return '';
  const fuzzy = text ? list.filter(p => similarName(p.name, text)) : [];
  return fuzzy.length === 1 ? fuzzy[0].name : text ?? '';
}
