// Schreibt ZIP-Dateien in einen Stream (Sicherung, Excel). Dünne Hülle um yazl, damit nur hier ein Paket gebraucht wird.
import yazl from 'yazl';

// add(name, text|Buffer) oder addFile(name, pfad); finish() schreibt das Ende und wartet, bis der Stream fertig ist
export function createZip(out) {
  const zip = new yazl.ZipFile();
  const done = new Promise((resolve, reject) => {
    out.on('close', resolve);
    out.on('finish', resolve);
    out.on('error', reject);
    zip.outputStream.on('error', reject);
  });
  zip.outputStream.pipe(out);
  return {
    add: (name, data) => zip.addBuffer(Buffer.isBuffer(data) ? data : Buffer.from(data), name),
    addFile: (name, file) => zip.addFile(file, name),
    finish: () => { zip.end(); return done; },
  };
}
