import type { CSSProperties } from "react";
import styles from "./home-intro.module.css";

const tracedNames = "Mr & Mrs Condor";
const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" });

// Reveal guides trace Pinyon Script at 102.4 units with a baseline of 85.
// Clipped-stroke technique: https://codepen.io/marinamcpeak/pen/XYNdvd
const pen = {
  M: { d: "M 4 76 C -3 82 9 89 26 77 C 47 65 75 26 96 11 C 77 29 55 67 48 84 C 70 62 107 21 127 11 C 102 36 86 60 73 78 C 66 89 86 84 90 78", duration: 650, width: 15 },
  r: { d: "M 1 70 C 7 65 20 46 15 47 C 8 47 14 56 31 58 C 20 66 6 78 12 83 C 20 88 33 72 41 65", duration: 290, width: 11 },
  "&": { d: "M 31 80 C 40 63 40 45 31 47 C 16 47 21 79 42 81 C 55 83 61 66 58 65 M 67 35 Q 45 54 29 85", duration: 425, width: 14 },
  s: { d: "M 4 68 L 22 46 C 12 58 25 72 12 81 C 4 87 -12 86 -5 77 Q -3 74 1 74 M 19 76 Q 25 79 36 65", duration: 310, width: 11 },
  C: { d: "M 54 12 C 38 8 11 22 16 38 C 22 59 74 37 83 23 C 96 1 46 27 30 47 C 1 82 27 100 54 73 C 78 50 57 39 37 59 C 25 72 23 88 31 98", duration: 610, width: 15 },
  o: { d: "M 29 52 C 14 48 -2 73 3 81 C 12 94 36 66 33 55 Q 33 50 27 52 M 29 69 C 19 83 36 75 44 65", duration: 295, width: 12 },
  n: { d: "M 6 65 C 13 57 18 49 22 53 C 26 57 8 76 3 84 C 12 74 34 49 42 52 C 53 55 24 77 29 83 C 37 89 50 75 59 65", duration: 360, width: 13 },
  d: { d: "M 34 57 C 40 41 12 56 4 74 C -6 101 30 75 37 54 M 76 5 L 26 76 C 14 97 41 76 52 65", duration: 440, width: 14 },
};

const signature = [
  ["M", 0, 100], ["r", 96, 730], ["&", 156, 1100],
  ["M", 259, 1560], ["r", 355, 2190], ["s", 389, 2460],
  ["C", 444, 2820], ["o", 508, 3410], ["n", 546, 3685],
  ["d", 598, 4025], ["o", 643, 4445], ["r", 681, 4720],
] as const;

const flourish = "M 440 109 C 511 100 603 93 655 98 C 680 100 670 108 647 110 C 633 111 613 111 604 109";

function strokeTiming(start: number, duration: number): CSSProperties {
  const timeScale = 0.85;
  return {
    animationDelay: `${Math.round(start * timeScale)}ms`,
    animationDuration: `${Math.round(duration * timeScale)}ms`,
  };
}

function SignatureLine({ letters, surname = false }: {
  letters: ReadonlyArray<(typeof signature)[number]>;
  surname?: boolean;
}) {
  return (
    <svg fill="none" viewBox={surname ? "430 0 302 120" : "-8 0 438 95"}>
      {letters.map(([letter, x, start]) => {
        const { d, duration, width } = pen[letter];
        const clip = `home-signature-${start}`;
        return (
          <g key={start} transform={`translate(${x} 0)`}>
            <defs>
              <clipPath id={clip}>
                <text fontSize="102.4" y="85">{letter}</text>
              </clipPath>
            </defs>
            <path className={styles.pen} clipPath={`url(#${clip})`} d={d} pathLength={1} strokeWidth={width} style={strokeTiming(start, duration)} />
          </g>
        );
      })}
      {surname && (
        <>
          <defs>
            <clipPath id="home-signature-flourish">
              <path d="M 440 110 C 517 97 614 93 655 96 C 674 97 683 103 666 108 C 652 112 623 113 604 109 C 625 110 651 109 663 106 C 674 103 663 101 654 100 C 603 95 507 102 440 110 Z" />
            </clipPath>
          </defs>
          <path className={styles.pen} clipPath="url(#home-signature-flourish)" d={flourish} pathLength={1} strokeWidth={8} style={strokeTiming(5050, 590)} />
        </>
      )}
    </svg>
  );
}

export function HandwrittenNames({ names }: { names: string }) {
  const hasTrace = names === tracedNames;
  return (
    <h1 aria-label={hasTrace ? names : undefined} className="w-full font-display text-[clamp(3.25rem,11vw,8rem)] leading-none text-balance">
      <span className={hasTrace ? styles.staticName : undefined}>{names}</span>
      {hasTrace && (
        <span aria-hidden="true" className={styles.signature}>
          <SignatureLine letters={signature.slice(0, 6)} />
          <SignatureLine letters={signature.slice(6)} surname />
        </span>
      )}
    </h1>
  );
}

export function TypedCopy({ children, start }: { children: string; start: number }) {
  return (
    <>
      <span className="sr-only">{children}</span>
      <span aria-hidden="true" className={styles.typedCopy}>
        {Array.from(segmenter.segment(children), ({ segment, index }, order) =>
          /^\s+$/u.test(segment) ? segment : (
            <span key={index} style={{ "--letter-delay": `${start + order * 27}ms` } as CSSProperties}>{segment}</span>
          ),
        )}
      </span>
    </>
  );
}
