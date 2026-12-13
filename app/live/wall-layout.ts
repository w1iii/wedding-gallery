export type BoardSize = { width: number; height: number };
type Box = BoardSize & { x: number; y: number };

export type Placement = {
  bounds: Box;
  frame: Box;
  rotation: number;
  introX: number;
  introY: number;
};

export type WallLayout = BoardSize & { placements: Map<string, Placement> };

const EDGE = 8;
const GAP = 10;
const ROTATIONS = [-3, 2, -1, 3, -2, 1];

function overlap(a: Box, b: Box, gap = 0) {
  return Math.max(0, Math.min(a.x + a.width, b.x + b.width + gap) - Math.max(a.x, b.x - gap)) *
    Math.max(0, Math.min(a.y + a.height, b.y + b.height + gap) - Math.max(a.y, b.y - gap));
}

function positions(limit: number, size: number, occupied: { start: number; length: number }[], gap: number) {
  const last = limit - EDGE - size;
  const candidates = [EDGE, last];
  for (const { start, length } of occupied) {
    candidates.push(start + length + gap, start - size - gap);
  }
  return [...new Set(candidates)].filter((point) => point >= EDGE && point <= last).sort((a, b) => a - b);
}

function findSpace(board: BoardSize, size: BoardSize, occupied: Box[], gap: number): Box | null {
  // Any free rectangle can slide against a board or obstacle edge on each axis.
  const xs = positions(board.width, size.width, occupied.map((box) => ({ start: box.x, length: box.width })), gap);
  const ys = positions(board.height, size.height, occupied.map((box) => ({ start: box.y, length: box.height })), gap);
  for (const y of ys) {
    for (const x of xs) {
      const candidate = { ...size, x, y };
      if (occupied.every((box) => overlap(candidate, box, gap) === 0)) return candidate;
    }
  }
  return null;
}

function leastOverlap(board: BoardSize, size: BoardSize, occupied: Box[]): Box {
  const step = Math.max(10, Math.round(size.width / 7));
  const lastX = board.width - EDGE - size.width;
  const lastY = board.height - EDGE - size.height;
  const xs = positions(board.width, size.width, occupied.map((box) => ({ start: box.x, length: box.width })), 0);
  const ys = positions(board.height, size.height, occupied.map((box) => ({ start: box.y, length: box.height })), 0);
  for (let x = EDGE; x < lastX; x += step) xs.push(x);
  for (let y = EDGE; y < lastY; y += step) ys.push(y);

  let best = { ...size, x: EDGE, y: EDGE };
  let score = Infinity;
  for (const y of new Set(ys)) {
    for (const x of new Set(xs)) {
      const candidate = { ...size, x, y };
      let covered = 0;
      for (const box of occupied) {
        covered += overlap(candidate, box);
        if (covered >= score) break;
      }
      if (covered < score) {
        score = covered;
        best = candidate;
      }
    }
  }
  return best;
}

function slideFrom(board: BoardSize, bounds: Box) {
  const right = board.width - bounds.x - bounds.width;
  const bottom = board.height - bounds.y - bounds.height;
  const distance = Math.min(bounds.x, bounds.y, right, bottom);
  if (distance === bounds.x) return { introX: -bounds.x - bounds.width, introY: 0 };
  if (distance === right) return { introX: board.width - bounds.x, introY: 0 };
  if (distance === bounds.y) return { introX: 0, introY: -bounds.y - bounds.height };
  return { introX: 0, introY: board.height - bounds.y };
}

export function placeCards(ids: readonly string[], board: BoardSize, previous: WallLayout | null): WallLayout | null {
  const { width, height } = board;
  if (width < 64 || height < 64) return null;

  const sameBoard = previous?.width === width && previous.height === height;
  const placements = new Map<string, Placement>();
  const occupied: Box[] = [];
  if (sameBoard) {
    for (const id of ids) {
      const saved = previous.placements.get(id);
      if (!saved) continue;
      placements.set(id, saved);
      occupied.push(saved.bounds);
    }
  }

  const frameWidth = Math.floor(Math.min(192, Math.max(120, width / 8), (width - EDGE * 2) / 1.1, (height - EDGE * 2) / 1.2));
  const frameHeight = Math.floor(frameWidth * 1.08);
  for (const id of ids) {
    if (placements.has(id)) continue;
    const hash = Array.from(id).reduce((value, char) => Math.imul(value, 31) + char.charCodeAt(0) | 0, 0);
    const rotation = ROTATIONS[(hash >>> 0) % ROTATIONS.length];
    const radians = Math.abs(rotation * Math.PI / 180);
    const sin = Math.sin(radians);
    const cos = Math.cos(radians);
    const size = {
      width: Math.ceil(frameWidth * cos + frameHeight * sin),
      height: Math.ceil(frameHeight * cos + frameWidth * sin),
    };
    const bounds = findSpace(board, size, occupied, GAP) ??
      findSpace(board, size, occupied, 0) ??
      leastOverlap(board, size, occupied);
    placements.set(id, {
      bounds,
      frame: {
        x: bounds.x + (bounds.width - frameWidth) / 2,
        y: bounds.y + (bounds.height - frameHeight) / 2,
        width: frameWidth,
        height: frameHeight,
      },
      rotation,
      ...slideFrom(board, bounds),
    });
    occupied.push(bounds);
  }
  return { width, height, placements };
}
