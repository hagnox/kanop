// SPDX-License-Identifier: AGPL-3.0-only
import { open, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { text } from 'node:stream/consumers';

export class FileTooLargeError extends Error {}

/** Everything the CLI takes from its environment, injected so tests can replace it. */
export interface Runtime {
  env: Record<string, string | undefined>;
  platform: NodeJS.Platform;
  home: string;
  fetch: typeof fetch;
  stdout: (chunk: string) => void;
  stderr: (chunk: string) => void;
  stdoutIsTTY: boolean;
  stdinIsTTY: boolean;
  readStdin: () => Promise<string>;
  /** UTF-8 text of a file; rejects with FileTooLargeError when it holds more than `maxBytes` bytes. */
  readFile: (path: string, maxBytes: number) => Promise<string>;
  /** Raw bytes of a file, same cap as `readFile`. */
  readBytes: (path: string, maxBytes: number) => Promise<Buffer>;
  /** Creates the file with these bytes; rejects with an EEXIST error when it already exists. */
  writeNewFile: (path: string, data: Buffer) => Promise<void>;
  now: () => number;
  /** Profile chosen with `--profile`; `KANOP_PROFILE`, then the default profile, otherwise. */
  profile?: string;
}

/** Reads one byte past the cap at most, so a huge or endless file (a device, a pipe) costs no more memory than the cap. */
async function readCapped(path: string, maxBytes: number): Promise<Buffer> {
  const handle = await open(path, 'r');
  try {
    const buffer = Buffer.alloc(maxBytes + 1);
    let length = 0;
    while (length < buffer.length) {
      const { bytesRead } = await handle.read(buffer, length, buffer.length - length, null);
      if (bytesRead === 0) {
        break;
      }
      length += bytesRead;
    }
    if (length > maxBytes) {
      throw new FileTooLargeError(path);
    }
    return buffer.subarray(0, length);
  } finally {
    await handle.close();
  }
}

export function nodeRuntime(): Runtime {
  return {
    env: process.env,
    platform: process.platform,
    home: homedir(),
    fetch: globalThis.fetch,
    stdout: (chunk) => process.stdout.write(chunk),
    stderr: (chunk) => process.stderr.write(chunk),
    stdoutIsTTY: process.stdout.isTTY === true,
    stdinIsTTY: process.stdin.isTTY === true,
    readStdin: () => text(process.stdin),
    readFile: async (path, maxBytes) => (await readCapped(path, maxBytes)).toString('utf8'),
    readBytes: readCapped,
    writeNewFile: (path, data) => writeFile(path, data, { flag: 'wx' }),
    now: () => Date.now(),
  };
}
