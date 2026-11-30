// Renders the kimchi drawing (src/components/kimchiArt.ts, same as the in-app icon) to PNG app icons.
// Usage: npm run icons   (Node 22.18+ runs the .ts module directly)
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { kimchiDefs, kimchiFull } from '../src/components/kimchiArt.ts';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const art = (scale, offset) => `<defs>${kimchiDefs('k')}</defs><g transform="translate(${offset} ${offset}) scale(${scale})">${kimchiFull('k')}</g>`;
const plain = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${art(1, 0)}</svg>`;
// App icon: white tile, soft shadow-free, drawing comfortably inside.
const tile = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#ffffff"/>${art(0.78, 7)}</svg>`;
// Maskable: full-bleed white, drawing inside the 80% safe zone.
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#ffffff"/>${art(0.64, 11.5)}</svg>`;

const out = path.join(ROOT, 'public');
fs.mkdirSync(path.join(out, 'icons'), { recursive: true });
fs.writeFileSync(path.join(out, 'favicon.svg'), plain);
fs.writeFileSync(path.join(out, 'kimchi.svg'), plain);
await sharp(Buffer.from(tile), { density: 600 }).resize(192, 192).png().toFile(path.join(out, 'icons', 'icon-192.png'));
await sharp(Buffer.from(tile), { density: 600 }).resize(512, 512).png().toFile(path.join(out, 'icons', 'icon-512.png'));
await sharp(Buffer.from(maskable), { density: 600 }).resize(512, 512).png().toFile(path.join(out, 'icons', 'maskable-512.png'));
await sharp(Buffer.from(tile), { density: 600 }).resize(180, 180).png().toFile(path.join(out, 'icons', 'apple-touch-icon.png'));
await sharp(Buffer.from(plain), { density: 600 }).resize(32, 32).png().toFile(path.join(out, 'favicon-32.png'));
console.log('icons written to public/icons');
