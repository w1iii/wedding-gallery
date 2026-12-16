export type BoardSize = { width: number; height: number };
type Box = BoardSize & { x: number; y: number };

export type Placement = {
  bounds: Box;
  frame: Box;
  rotation: number;
  introX: number;
  introY: number;
  moved?: boolean;
};

export type WallLayout = BoardSize & { placements: Map<string, Placement> };

const EDGE = 8;
const GAP = 10;
const MIN_TILT = 4;
const MAX_TILT = 12;
export const MIN_CARD_WIDTH = 220;
export const MAX_CARD_WIDTH = 340;

export function cardStyle(id: string) {
  let hash = 2166136261;
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  const tilt = MIN_TILT + ((hash >>> 12) % ((MAX_TILT - MIN_TILT) * 100 + 1)) / 100;
  return {
    width: MIN_CARD_WIDTH + (hash >>> 0) % (MAX_CARD_WIDTH - MIN_CARD_WIDTH + 1),
    rotation: (hash & 256) === 0 ? -tilt : tilt,
  };
}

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

function rotatedSize(frameWidth: number, rotation: number) {
  const frameHeight = Math.floor(frameWidth * 1.08);
  const radians = rotation * Math.PI / 180;
  const sin = Math.abs(Math.sin(radians));
  const cos = Math.cos(radians);
  return {
    width: Math.ceil(frameWidth * cos + frameHeight * sin),
    height: Math.ceil(frameHeight * cos + frameWidth * sin),
  };
}

export function centerCard(board: BoardSize, card: Placement) {
  const { bounds, frame, rotation } = card;
  const x = (board.width - bounds.width) / 2;
  const y = (board.height - bounds.height) / 2;
  const position = makePlacement(board, { ...bounds, x, y }, frame.width, rotation);
  const direction = Math.sign(rotation);
  // Use the full diagonal so the spinning frame starts clear of the edge.
  const startX = direction * ((board.width + Math.hypot(frame.width, frame.height)) / 2 + EDGE);
  // Keyframes translate the figure inside a rotated card. Use its local axes.
  const radians = rotation * Math.PI / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const local = (dx: number, dy: number) => ({ x: dx * cos + dy * sin, y: dy * cos - dx * sin });
  return {
    position,
    start: local(startX, 0),
    curve: local(startX * 0.48, -direction * Math.min(36, board.height * 0.08)),
  };
}

function makePlacement(board: BoardSize, bounds: Box, frameWidth: number, rotation: number): Placement {
  const frameHeight = Math.floor(frameWidth * 1.08);
  const frame = {
    x: bounds.x + (bounds.width - frameWidth) / 2,
    y: bounds.y + (bounds.height - frameHeight) / 2,
    width: frameWidth,
    height: frameHeight,
  };
  return {
    bounds,
    frame,
    rotation,
    ...slideFrom(board, bounds),
  };
}

function travel(limit: number, length: number) {
  return Math.max(0, limit - length - EDGE * 2);
}

function withinBoard(start: number, limit: number, length: number) {
  return Math.min(EDGE + travel(limit, length), Math.max(EDGE, Math.round(start)));
}

export function moveCard(layout: WallLayout, id: string, x: number, y: number): WallLayout {
  const current = layout.placements.get(id);
  if (!current) return layout;
  const bounds = {
    ...current.bounds,
    x: withinBoard(x, layout.width, current.bounds.width),
    y: withinBoard(y, layout.height, current.bounds.height),
  };
  if (bounds.x === current.bounds.x && bounds.y === current.bounds.y) return layout;

  const placements = new Map(layout.placements);
  placements.set(id, { ...makePlacement(layout, bounds, current.frame.width, current.rotation), moved: true });
  return { ...layout, placements };
}

export function placeCards(ids: readonly string[], board: BoardSize, previous: WallLayout | null): WallLayout | null {
  const { width, height } = board;
  if (width < 64 || height < 64) return null;

  const sameBoard = previous?.width === width && previous.height === height;
  const placements = new Map<string, Placement>();
  const occupied: Box[] = [];
  const largestTilt = rotatedSize(1000, MAX_TILT);
  const maxWidth = Math.floor(Math.min(MAX_CARD_WIDTH, (width - EDGE * 2) * 1000 / largestTilt.width, (height - EDGE * 2) * 1000 / largestTilt.height));
  const minWidth = Math.min(MIN_CARD_WIDTH, maxWidth);
  if (previous) {
    for (const id of ids) {
      const saved = previous.placements.get(id);
      if (!saved || (!sameBoard && !saved.moved)) continue;
      let position = saved;
      if (!sameBoard) {
        // Preserve a manually placed card's relative position when entering fullscreen or resizing.
        const frameWidth = Math.min(saved.frame.width, maxWidth);
        const size = rotatedSize(frameWidth, saved.rotation);
        const relativeX = (saved.bounds.x - EDGE) / (travel(previous.width, saved.bounds.width) || 1);
        const relativeY = (saved.bounds.y - EDGE) / (travel(previous.height, saved.bounds.height) || 1);
        const bounds = {
          ...size,
          x: withinBoard(EDGE + relativeX * travel(width, size.width), width, size.width),
          y: withinBoard(EDGE + relativeY * travel(height, size.height), height, size.height),
        };
        position = { ...makePlacement(board, bounds, frameWidth, saved.rotation), moved: true };
      }
      placements.set(id, position);
      occupied.push(position.bounds);
    }
  }

  for (const id of ids) {
    if (placements.has(id)) continue;
    const { rotation, width: preferredWidth } = cardStyle(id);
    const desired = Math.min(preferredWidth, maxWidth);
    function freeSpot(w: number) {
      const size = rotatedSize(w, rotation);
      return findSpace(board, size, occupied, GAP) ?? findSpace(board, size, occupied, 0);
    }

    let frameWidth = desired;
    let bounds = freeSpot(desired);
    if (!bounds && desired > minWidth) {
      const smallest = freeSpot(minWidth);
      if (smallest) {
        // A smaller frame may fit the remaining space without covering a shot.
        frameWidth = minWidth;
        bounds = smallest;
        let low = minWidth + 1;
        let high = desired - 1;
        while (low <= high) {
          const middle = Math.floor((low + high) / 2);
          const available = freeSpot(middle);
          if (available) {
            frameWidth = middle;
            bounds = available;
            low = middle + 1;
          } else {
            high = middle - 1;
          }
        }
      }
    }
    if (!bounds) {
      frameWidth = Math.round((minWidth + desired) / 2);
      bounds = leastOverlap(board, rotatedSize(frameWidth, rotation), occupied);
    }
    placements.set(id, makePlacement(board, bounds, frameWidth, rotation));
    occupied.push(bounds);
  }
  return { width, height, placements };
}
