// Renders the Kimchi Rating character (art/kimchi-character.png, transparent background) to the app icons.
// Usage: npm run icons
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC = path.join(ROOT, 'art', 'kimchi-character.png');
const out = path.join(ROOT, 'public');
fs.mkdirSync(path.join(out, 'icons'), { recursive: true });

// Character centred on white; `scale` = share of the tile it fills.
async function tile(size, scale, file, bg = '#ffffff') {
  const inner = Math.round(size * scale);
  const art = await sharp(SRC).resize(inner, inner).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: bg } })
    .composite([{ input: art, gravity: 'center' }])
    .png()
    .toFile(file);
}
await tile(192, 0.84, path.join(out, 'icons', 'icon-192.png'));
await tile(512, 0.84, path.join(out, 'icons', 'icon-512.png'));
await tile(512, 0.7, path.join(out, 'icons', 'maskable-512.png')); // inside the 80% safe zone
await tile(180, 0.82, path.join(out, 'icons', 'apple-touch-icon.png'));
await sharp(SRC).resize(32, 32).png().toFile(path.join(out, 'favicon-32.png'));
await sharp(SRC).resize(64, 64).png().toFile(path.join(out, 'favicon-64.png'));
// SVG favicon that wraps the PNG so browsers preferring SVG get the same character.
const b64 = (await sharp(SRC).resize(64, 64).png().toBuffer()).toString('base64');
fs.writeFileSync(path.join(out, 'favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><image width="64" height="64" href="data:image/png;base64,${b64}"/></svg>`);
fs.rmSync(path.join(out, 'kimchi.svg'), { force: true });
console.log('icons written to public/icons');
