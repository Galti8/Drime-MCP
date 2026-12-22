// Preloaded into the CLI: a keyboard that types the lines from FAKE_KEYS, one per question.
import { PassThrough } from 'node:stream';

const keys = JSON.parse(process.env.FAKE_KEYS);
const stdin = Object.assign(new PassThrough(), { isTTY: true, setRawMode: () => stdin });
Object.defineProperty(process, 'stdin', { value: stdin });
const write = process.stdout.write.bind(process.stdout);
process.stdout.write = (chunk, ...rest) => {
  if (/: $/.test(String(chunk).replace(/\x1b\[[\d;]*[A-Za-z]/g, '')) && keys.length > 0) setTimeout(() => stdin.write(`${keys.shift()}\r`), 20);
  return write(chunk, ...rest);
};
