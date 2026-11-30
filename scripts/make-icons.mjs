// Renders the kimchi icon (same drawing as src/components/KimchiIcon.tsx) to PNG app icons.
// Usage: npm run icons
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const shape = `
<g transform="rotate(-28 32 32)">
  <path d="M32 5c-6 0-11 4-12 10 3-2 6-2 8 0-3 1-5 4-5 7 3-2 6-2 9-1 3-1 6-1 9 1 0-3-2-6-5-7 2-2 5-2 8 0-1-6-6-10-12-10z" fill="#5f8f3e" stroke="#3f6b28" stroke-width="1.6" stroke-linejoin="round"/>
  <path d="M20 18c-4 6-6 15-5 24 1 9 7 17 17 17s16-8 17-17c1-9-1-18-5-24-3-3-8-4-12-4s-9 1-12 4z" fill="#c8261e" stroke="#8f1712" stroke-width="1.8" stroke-linejoin="round"/>
  <path d="M32 17v40M25 20c-3 8-4 20-1 33M39 20c3 8 4 20 1 33" fill="none" stroke="#f6d9a8" stroke-width="2.6" stroke-linecap="round"/>
  <path d="M21 34c3 1 5 0 6-2M37 30c2 2 5 2 7 0M22 46c3 0 4-2 5-3M37 47c2 1 5 0 6-2" fill="none" stroke="#e8483a" stroke-width="2" stroke-linecap="round"/>
  <circle cx="28" cy="27" r="1.2" fill="#7a0f0b"/><circle cx="36" cy="38" r="1.2" fill="#7a0f0b"/>
  <circle cx="27" cy="50" r="1.1" fill="#7a0f0b"/><circle cx="41" cy="25" r="1" fill="#7a0f0b"/>
  <circle cx="23" cy="40" r="1" fill="#f6d9a8"/>
</g>`;
const plain = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${shape}</svg>`;
// Maskable: full-bleed cream background, drawing inside the 80% safe zone.
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#fdf8ef"/><g transform="translate(9.6 9.6) scale(0.7)">${shape}</g></svg>`;
const onCream = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#fdf8ef"/><g transform="translate(4 4) scale(0.875)">${shape}</g></svg>`;

const out = path.join(ROOT, 'public');
fs.mkdirSync(path.join(out, 'icons'), { recursive: true });
fs.writeFileSync(path.join(out, 'favicon.svg'), plain);
await sharp(Buffer.from(onCream)).resize(192, 192).png().toFile(path.join(out, 'icons', 'icon-192.png'));
await sharp(Buffer.from(onCream)).resize(512, 512).png().toFile(path.join(out, 'icons', 'icon-512.png'));
await sharp(Buffer.from(maskable)).resize(512, 512).png().toFile(path.join(out, 'icons', 'maskable-512.png'));
await sharp(Buffer.from(maskable)).resize(180, 180).png().toFile(path.join(out, 'icons', 'apple-touch-icon.png'));
await sharp(Buffer.from(onCream)).resize(32, 32).png().toFile(path.join(out, 'favicon-32.png'));
console.log('icons written to public/icons');
