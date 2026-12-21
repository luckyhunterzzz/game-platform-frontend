export const ALLIANCES_API = '/api/v1/public/alliances';

export type Alliance = {
  nickname?: string | null;
  id: string;
  name: string;
  slug: string;
  role: 'OWNER' | 'MANAGER' | 'OBSERVER';
  createdAt: string;
};

const letters: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
  х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

export function suggestSlug(name: string) {
  return Array.from(name.normalize('NFKC').toLowerCase(), char => letters[char] ?? char)
    .join('')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-/, '')
    .slice(0, 50)
    .replace(/-$/, '');
}

export function validSlug(slug: string) {
  return slug.length >= 3 && slug.length <= 50 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug);
}

export function validName(name: string) {
  return Array.from(name.trim()).length <= 100 && /[\p{L}\p{N}\p{P}\p{S}]/u.test(name)
    && !/[\p{Cc}\p{Zl}\p{Zp}\u202A-\u202E\u2066-\u2069]/u.test(name);
}
