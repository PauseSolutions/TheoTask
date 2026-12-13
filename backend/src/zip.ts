// Schreibt ZIP-Dateien in einen Stream (Sicherung, Excel). Dünne Hülle um yazl, damit nur hier ein Paket gebraucht wird.
import type { Writable } from 'node:stream';
import yazl from 'yazl';

// add(name, text|Buffer) oder addFile(name, pfad); finish() schreibt das Ende und wartet, bis der Stream fertig ist
export function createZip(out: Writable) {
  const zip = new yazl.ZipFile();
  const done = new Promise<void>((resolve, reject) => {
    out.on('close', () => resolve());
    out.on('finish', () => resolve());
    out.on('error', reject);
    zip.outputStream.on('error', reject);
    zip.on('error', reject); // z. B. Datei für addFile fehlt
  });
  zip.outputStream.pipe(out);
  return {
    add: (name: string, data: string | Buffer) => zip.addBuffer(Buffer.isBuffer(data) ? data : Buffer.from(data), name),
    addFile: (name: string, file: string) => zip.addFile(file, name),
    finish: () => { zip.end(); return done; },
  };
}
