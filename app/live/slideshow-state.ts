import type { LiveShot } from "@/lib/wall";

type State = {
  shots: LiveShot[];
  activeId: string | null;
  nextUp: string[];
  paused: boolean;
  waiting: boolean;
};

type Action =
  | { type: "refresh"; shots: LiveShot[] }
  | { type: "advance"; from: string; manual?: boolean }
  | { type: "toggle-pause" };

export function startSlideshow(shots: LiveShot[]): State {
  return { shots, activeId: shots[0]?.id ?? null, nextUp: [], paused: false, waiting: false };
}

function show(state: State, id: string | null): State {
  return { ...state, activeId: id, nextUp: state.nextUp.filter((queued) => queued !== id), waiting: false };
}

export function updateSlideshow(state: State, action: Action): State {
  if (action.type === "toggle-pause") {
    const next = { ...state, paused: !state.paused };
    return !next.paused && next.waiting && next.nextUp.length ? show(next, next.nextUp[0]) : next;
  }

  if (action.type === "advance") {
    if (state.activeId !== action.from || (state.paused && !action.manual)) return state;
    if (state.shots.length <= 1) return { ...state, waiting: true };
    const index = state.shots.findIndex((shot) => shot.id === state.activeId);
    return show(state, state.nextUp[0] ?? state.shots[(index + 1) % state.shots.length].id);
  }

  const shots = action.shots;
  const present = new Set(shots.map((shot) => shot.id));
  const previous = new Set(state.shots.map((shot) => shot.id));
  const next = {
    ...state,
    shots,
    nextUp: [
      ...state.nextUp.filter((id) => present.has(id)),
      ...shots.filter((shot) => !previous.has(shot.id)).map((shot) => shot.id),
    ],
  };
  if (!next.activeId || !present.has(next.activeId)) return show(next, next.nextUp[0] ?? shots[0]?.id ?? null);
  if (!next.paused && next.waiting && next.nextUp.length) return show(next, next.nextUp[0]);
  return next;
}
