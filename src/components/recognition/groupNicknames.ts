type Sample = { team: string; fingerprint: string };
const MIN_MATCH = 0.80;
const SUGGEST = 0.68;

function countBits(x: number) {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

function unpack(sample: Sample) {
  const bytes = atob(sample.fingerprint);
  if (bytes.length !== 384) throw new Error('Invalid 128x24 fingerprint');
  const words = new Uint32Array(Uint8Array.from(bytes, c => c.charCodeAt(0)).buffer);
  return { words, count: words.reduce((total, word) => total + countBits(word), 0) };
}

// Same binary Dice score as VisualTable, using 32 pixels at a time.
function similarity(a: ReturnType<typeof unpack>, b: ReturnType<typeof unpack>) {
  let common = 0;
  for (let i = 0; i < a.words.length; i++) common += countBits(a.words[i] & b.words[i]);
  return 2 * common / Math.max(1, a.count + b.count);
}

export async function groupNicknames(samples: Sample[], signal: AbortSignal) {
  const masks = samples.map(unpack);
  const parent = samples.map((_, i) => i);
  const support = new Float64Array(samples.length);
  function root(i: number) {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  }

  // Join all same-team matches before picking the most strongly supported sample.
  let lastYield = performance.now();
  for (let i = 0; i < samples.length; i++) {
    if (performance.now() - lastYield > 16) {
      await new Promise(resolve => setTimeout(resolve, 0));
      lastYield = performance.now();
    }
    signal.throwIfAborted();
    for (let j = 0; j < i; j++) {
      if (samples[i].team !== samples[j].team) continue;
      const score = similarity(masks[i], masks[j]);
      if (score < MIN_MATCH) continue;
      support[i] += score;
      support[j] += score;
      const a = root(i), b = root(j);
      parent[Math.max(a,b)] = Math.min(a,b);
    }
  }

  const groups = new Map<number, number>();
  const representatives: number[] = [];
  const indices = samples.map((sample, i) => {
    const key = root(i);
    const group = groups.get(key);
    if (group === undefined) {
      groups.set(key, representatives.length);
      return representatives.push(i) - 1;
    }
    const current = representatives[group];
    if (support[i] > support[current] ||
        (support[i] === support[current] && sample.fingerprint < samples[current].fingerprint)) {
      representatives[group] = i;
    }
    return group;
  });
  if (representatives.length > 500) throw new Error('Too many names');
  const similar = representatives.map((i, group) => {
    let best = SUGGEST, match: number | null = null;
    for (let k = 0; k < group; k++) {
      const j = representatives[k];
      if (samples[i].team !== samples[j].team) continue;
      const score = similarity(masks[i], masks[j]);
      if (score >= best) { best = score; match = k; }
    }
    return match;
  });
  return { indices, representatives, similar };
}
