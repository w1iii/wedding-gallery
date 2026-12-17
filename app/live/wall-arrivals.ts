import type { LiveShot } from "@/lib/wall";

export type WallEntry = { shot: LiveShot; delay: number | null; layer: number; spinOrder?: number; raised?: boolean };

type WallFeed = {
  cards: WallEntry[];
  photoArrivals: number;
  seen: ReadonlySet<string>;
};

export function initialWallFeed(shots: LiveShot[]): WallFeed {
  return {
    cards: shots.map((shot, index) => ({ shot, delay: null, layer: index + 1 })),
    photoArrivals: 0,
    seen: new Set(shots.map(({ id }) => id)),
  };
}

export function topLayer(cards: WallEntry[]) {
  return cards.reduce((layer, card) => Math.max(layer, card.layer), 0);
}

export function mergeShots(feed: WallFeed, incoming: LiveShot[], spotlight: boolean): WallFeed {
  const { cards, seen } = feed;
  const unseen = new Map(incoming.map((shot) => [shot.id, shot]));
  const kept: WallEntry[] = [];
  let changed = false;
  for (const entry of cards) {
    const shot = unseen.get(entry.shot.id);
    if (!shot) {
      changed = true;
      continue;
    }
    unseen.delete(shot.id);
    const old = entry.shot;
    if (old.url !== shot.url || old.mediaType !== shot.mediaType || old.table !== shot.table || old.message !== shot.message) {
      kept.push({ ...entry, shot });
      changed = true;
    } else {
      kept.push(entry);
    }
  }
  if (!changed && unseen.size === 0) return feed;
  const highest = topLayer(cards);
  const nextSeen = new Set(seen);
  let photoArrivals = feed.photoArrivals;
  const arrivals = Array.from(unseen.values(), (shot, index) => {
    const newPhoto = !seen.has(shot.id) && shot.mediaType === "photo";
    if (newPhoto) photoArrivals += 1;
    nextSeen.add(shot.id);
    return {
      shot,
      delay: Math.min(index, 5) * 55,
      layer: highest + index + 1,
      spinOrder: spotlight && newPhoto ? photoArrivals : undefined,
    };
  });
  return { cards: [...kept, ...arrivals], photoArrivals, seen: nextSeen };
}
