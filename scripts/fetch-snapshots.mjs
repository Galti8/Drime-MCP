// Downloads Drime's current documentation for the contract test. The files are Drime's property and stay out of git (ADR-0010 pt 4).
import { mkdirSync, writeFileSync } from 'node:fs';

const folder = new URL('../docs/research/snapshots/', import.meta.url);
const today = new Date().toISOString().slice(0, 10);
mkdirSync(folder, { recursive: true });
for (const [name, extension] of [['openapi', 'yaml'], ['llms-full', 'txt']]) {
  const res = await fetch(`https://docs.drime.cloud/${name}.${extension}`);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  writeFileSync(new URL(`${name}-${today}.${extension}`, folder), await res.text());
  console.log(`${name}-${today}.${extension}`);
}
