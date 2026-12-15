import { readFile } from "node:fs/promises";
import { wedding } from "../config/wedding.ts";
import { SHOT_LIMIT } from "../lib/wall.ts";

const fonts = [
  { family: "Pinyon Script", file: "pinyon-script", weight: "400" },
  { family: "Cormorant Garamond", file: "cormorant-garamond", weight: "400 600" },
  { family: "Lato", file: "lato-regular", weight: "400" },
  { family: "Lato", file: "lato-bold", weight: "700" },
];

const licenses = ["pinyon-script", "cormorant-garamond", "lato"];
const fontDir = new URL("../app/fonts/", import.meta.url);

function escapeHtml(text: string) {
  return text.replace(/[&<>"]/g, (char) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[char] ?? char
  ));
}

export async function loadQrCardTemplate() {
  // Embed local fonts and their notices so individual cards also work offline.
  const [styles, fontFaces, fontLicenses] = await Promise.all([
    readFile(new URL("./qr-card.css", import.meta.url), "utf8"),
    Promise.all(fonts.map(async ({ family, file, weight }) => {
      const data = await readFile(new URL(`${file}.woff2`, fontDir), "base64");
      return `@font-face { font-family: "${family}"; font-weight: ${weight}; src: url(data:font/woff2;base64,${data}) format("woff2"); }`;
    })),
    Promise.all(licenses.map((font) => readFile(new URL(`${font}-OFL.txt`, fontDir), "utf8"))),
  ]);
  const couple = escapeHtml(wedding.coupleNames);

  return function renderQrCard(table: number, qrSvg?: string) {
    const tableLabel = `Table ${String(table).padStart(2, "0")}`;
    const graphic = qrSvg
      ? `<img alt="Scan to open the upload page for ${tableLabel}" src="data:image/svg+xml;base64,${Buffer.from(qrSvg).toString("base64")}">`
      : `<div class="placeholder"><strong>QR code goes here</strong><span>Preview only</span></div>`;

    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>${tableLabel}${qrSvg ? "" : " preview"} | ${couple}</title>
  <!-- Embedded font licenses:
${fontLicenses.join("\n\n")}  -->
  <style>
${fontFaces.join("\n")}
${styles}
  </style>
</head>
<body>
  <main class="card">
    <header>
      <p class="couple">${couple}</p>
      <h1><span>Share your</span> <span>wedding shots</span></h1>
    </header>
    <div class="holder">
      <p class="table-label">${tableLabel}</p>
      <div class="qr">${graphic}</div>
    </div>
    <section class="instructions" aria-labelledby="instructions-heading">
      <h2 id="instructions-heading">How it works</h2>
      <ol>
        <li>Scan with your phone camera.</li>
        <li>Take or choose a photo or short video.</li>
        <li>Add a note if you like, then tap <strong>Send</strong>.</li>
      </ol>
    </section>
    <footer>
      <p>No app or account needed.</p>
      <p>Up to ${SHOT_LIMIT} uploads shared by your table.</p>
    </footer>
  </main>
</body>
</html>
`;
  };
}
