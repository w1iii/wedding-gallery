import type { CSSProperties } from "react";
import styles from "./falling-flowers.module.css";

// Positions are final resting points along the two edges of the hero.
const flowers = [
  { side: "left", inset: 9, top: 23, size: 32, tilt: -19, delay: 80, kind: "blossom", rests: true },
  { side: "right", inset: 12, top: 30, size: 15, tilt: 32, delay: 420, kind: "petal" },
  { side: "left", inset: 17, top: 43, size: 13, tilt: 41, delay: 720, kind: "petal", wide: true },
  { side: "right", inset: 6, top: 43, size: 27, tilt: 23, delay: 220, kind: "blossom", rests: true },
  { side: "left", inset: 5, top: 54, size: 16, tilt: -38, delay: 340, kind: "petal" },
  { side: "right", inset: 17, top: 65, size: 30, tilt: -17, delay: 500, kind: "blossom", wide: true },
  { side: "left", inset: 12, top: 76, size: 24, tilt: 16, delay: 160, kind: "blossom", rests: true },
  { side: "right", inset: 4, top: 77, size: 12, tilt: -29, delay: 620, kind: "petal" },
  { side: "right", inset: 10, top: 89, size: 34, tilt: -12, delay: 300, kind: "blossom", rests: true },
  { side: "left", inset: 6, top: 93, size: 14, tilt: 26, delay: 560, kind: "petal" },
] as const;

function Blossom() {
  return (
    <>
      <path className={styles.bloom} d="M19 15C14 14 10 10 12 6c2-4 8-3 9 2 2-4 7-5 9-1 2 4-2 8-7 10 5-2 11-1 12 3 1 5-5 8-12 3 4 4 6 9 2 12-5 3-8-2-8-9-2 6-7 9-10 5-3-4 0-8 7-10-6 1-11-1-10-6 1-4 7-5 15 0Z" />
      <path className={styles.veins} d="M18 17c-2-3-2-5-2-7m5 7c2-2 4-5 4-7m-3 10c3 0 5 1 7 2m-10 1c0 3 1 6 2 8m-5-10-5 5m5-8-5-2" />
      <circle className={styles.center} cx="19" cy="19.5" r="2.5" />
      <circle className={styles.pollen} cx="19.4" cy="18.9" r="0.9" />
    </>
  );
}

function Petal() {
  return (
    <>
      <path className={styles.petal} d="M20 34C11 30 7 24 8 16 9 9 15 6 20 9c5-5 12-2 13 4 2 8-4 16-13 21Z" />
      <path className={styles.veins} d="M20 32c-2-6-1-12 3-18m-3 17c3-2 5-5 6-8" />
    </>
  );
}

export function FallingFlowers() {
  return (
    <div aria-hidden="true" className={styles.stage}>
      {flowers.map((flower) => {
        const { side, inset, top, size, tilt, delay, kind } = flower;

        return (
          <span
            key={`${side}-${top}`}
            className={styles.flower}
            data-side={side}
            data-rest={"rests" in flower ? "" : undefined}
            data-wide={"wide" in flower ? "" : undefined}
            style={{
              "--edge-inset": `${inset}%`,
              "--top": `${top}%`,
              "--size": `${size}px`,
              "--tilt": `${tilt}deg`,
              "--delay": `${delay}ms`,
            } as CSSProperties}
          >
            <svg viewBox="0 0 40 40" focusable="false">
              {kind === "blossom" ? <Blossom /> : <Petal />}
            </svg>
          </span>
        );
      })}
    </div>
  );
}
