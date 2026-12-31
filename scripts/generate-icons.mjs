// Draws the icons of the application: the brand mark of the sidebar (the
// square of Pro, the disc of Perso), on ink.
//
//   node scripts/generate-icons.mjs
//
// The icons are committed: run it again only when the mark changes. It uses
// the Chromium that Playwright installs for the end-to-end tests.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Tokens of src/app/globals.css: --primary of the light theme, then --pro and
// --perso of the dark one, which are made to be read on ink.
const INK = "#16181b";
const PRO = "#93aeff";
const PERSO = "#5fcfab";

const SIZE = 512;

/**
 * @param {object} options
 * @param {number} options.markRatio share of the width taken by the mark
 * @param {number} options.cornerRatio corner radius, as a share of the width
 *   (0 for a full square, which the platform cuts itself)
 */
function iconSvg({ markRatio, cornerRatio }) {
  // The mark is 26 wide and 12 high: two shapes of 12, 2 apart.
  const scale = (SIZE * markRatio) / 26;
  const x = (SIZE - 26 * scale) / 2;
  const y = (SIZE - 12 * scale) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}">
  <rect width="${SIZE}" height="${SIZE}" rx="${SIZE * cornerRatio}" fill="${INK}"/>
  <g transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${scale.toFixed(3)})">
    <rect x="1" y="1" width="10" height="10" rx="1.5" fill="none" stroke="${PRO}" stroke-width="2"/>
    <circle cx="20" cy="6" r="6" fill="${PERSO}"/>
  </g>
</svg>
`;
}

const rounded = iconSvg({ markRatio: 0.66, cornerRatio: 0.22 });
// A maskable icon keeps the mark in the central safe zone (80 %).
const maskable = iconSvg({ markRatio: 0.54, cornerRatio: 0 });
// iOS rounds the corners itself and needs an opaque square.
const apple = iconSvg({ markRatio: 0.64, cornerRatio: 0 });

const targets = [
  { file: "public/icons/icon-192.png", size: 192, svg: rounded },
  { file: "public/icons/icon-512.png", size: 512, svg: rounded },
  { file: "public/icons/icon-maskable-512.png", size: 512, svg: maskable },
  { file: "src/app/apple-icon.png", size: 180, svg: apple },
];

await mkdir(path.join(root, "public/icons"), { recursive: true });
await writeFile(path.join(root, "src/app/icon.svg"), rounded);

const browser = await chromium.launch();
try {
  for (const { file, size, svg } of targets) {
    const page = await browser.newPage({
      viewport: { width: size, height: size },
    });
    await page.setContent(
      `<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
    );
    await page.screenshot({
      path: path.join(root, file),
      omitBackground: true,
    });
    await page.close();
  }
} finally {
  await browser.close();
}
