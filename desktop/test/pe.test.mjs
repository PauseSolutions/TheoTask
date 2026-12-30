import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { toGui, subsystem, dllRefs } = createRequire(import.meta.url)('../lib/pe.cjs');

// Kleinste PE-Datei: DOS-Kopf mit Zeiger auf „PE\0\0“, Dateikopf, Optional-Header (PE32+)
function fakeExe(sub) {
  const b = Buffer.alloc(512);
  b.write('MZ', 0, 'latin1'); b.writeUInt32LE(0x80, 0x3c);
  b.write('PE\0\0', 0x80, 'latin1');
  b.writeUInt16LE(0x20b, 0x80 + 24);
  b.writeUInt16LE(sub, 0x80 + 24 + 68);
  b.write('KERNEL32.dll\0vcruntime140.DLL\0', 0x100, 'latin1');
  return b;
}
test('Konsolenfenster abschalten: Subsystem 3 (Konsole) wird 2 (Fenster), sonst bleibt alles gleich', () => {
  const a = fakeExe(3), g = toGui(a);
  assert.equal(subsystem(a), 3, 'Original bleibt unverändert');
  assert.equal(subsystem(g), 2);
  assert.equal(g.length, a.length);
  let diff = 0; for (let i = 0; i < a.length; i++) if (a[i] !== g[i]) diff++;
  assert.equal(diff, 1, 'genau ein Byte ändert sich');
});
test('Keine PE-Datei wird abgelehnt', () => {
  assert.throws(() => toGui(Buffer.alloc(300)), /Keine PE-Datei/);
  const b = fakeExe(3); b.writeUInt16LE(0x1234, 0x80 + 24);
  assert.throws(() => toGui(b), /Unbekanntes PE-Format/);
});
test('DLL-Verweise werden gefunden (Groß-/Kleinschreibung egal)', () => {
  assert.deepEqual([...dllRefs(fakeExe(3))].sort(), ['kernel32.dll', 'vcruntime140.dll']);
});
