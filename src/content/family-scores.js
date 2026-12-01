const SHARDS = 8192;
const cached = new Map();

// A shard contains little-endian [source ID, edge count, (destination ID, score)…] records.
export function readFamilyScores(buffer, pageId) {
  const view = new DataView(buffer);
  for (let offset = 0; offset < view.byteLength;) {
    if (offset + 8 > view.byteLength) throw new Error('Incomplete family index');
    const source = view.getUint32(offset, true);
    const count = view.getUint32(offset + 4, true);
    offset += 8;
    const end = offset + count * 5;
    if (end > view.byteLength) throw new Error('Incomplete family scores');
    if (source === pageId) {
      const scores = new Map();
      for (; offset < end; offset += 5) {
        const score = view.getUint8(offset + 4);
        if (score <= 100) scores.set(view.getUint32(offset, true), score);
      }
      return scores;
    }
    offset = end;
  }
  return new Map();
}

export async function loadFamilyScores(lang, pageId) {
  if (lang !== 'ko' || !Number.isInteger(pageId) || pageId < 1) return new Map();
  const shard = (pageId % SHARDS).toString(16).padStart(4, '0');
  if (!cached.has(shard)) {
    const url = new URL(`../../data/family/ko/${shard}.bin`, import.meta.url);
    const request = Promise.resolve().then(() => fetch(url)).then(response => {
      if (response.status === 404) return null;
      if (!response.ok) throw new Error('Family data unavailable');
      return response.arrayBuffer();
    });
    cached.set(shard, request);
    if (cached.size > 32) cached.delete(cached.keys().next().value);
  }
  const request = cached.get(shard);
  try {
    const data = await request;
    return data ? readFamilyScores(data, pageId) : new Map();
  } catch {
    if (cached.get(shard) === request) cached.delete(shard);
    return new Map();
  }
}
