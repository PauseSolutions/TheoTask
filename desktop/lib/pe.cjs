// Windows-Programmdateien (PE) anpassen und prüfen, ohne Windows
'use strict';

// Setzt den „Subsystem“-Wert einer .exe auf GUI (2). So öffnet Windows beim Start kein Konsolenfenster.
// Node funktioniert so unverändert, nur die Standardausgabe zeigt nirgendwo hin.
function toGui(buf) {
  const peAt = buf.readUInt32LE(0x3c);
  if (buf.toString('latin1', peAt, peAt + 4) !== 'PE\0\0') throw new Error('Keine PE-Datei.');
  const optional = peAt + 24;
  const magic = buf.readUInt16LE(optional); // 0x10b = 32 Bit, 0x20b = 64 Bit
  if (magic !== 0x10b && magic !== 0x20b) throw new Error('Unbekanntes PE-Format.');
  const at = optional + 68; // Subsystem liegt in beiden Formaten bei +68
  const out = Buffer.from(buf);
  out.writeUInt16LE(2, at);
  return out;
}
const subsystem = (buf) => { const peAt = buf.readUInt32LE(0x3c); return buf.readUInt16LE(peAt + 24 + 68); };

// Namen aller DLLs, die eine Datei einbindet (einfache Suche nach „xxx.dll“ im Dateiinhalt, reicht für die Abhängigkeitsliste)
function dllRefs(buf) {
  const found = new Set();
  const re = /[A-Za-z0-9_.+-]{1,60}\.dll/gi;
  for (const m of buf.toString('latin1').matchAll(re)) found.add(m[0].toLowerCase());
  return found;
}

module.exports = { toGui, subsystem, dllRefs };
