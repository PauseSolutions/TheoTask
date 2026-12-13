// Zugänge verwalten, nur auf dem Server:
//   node src/cli.ts create-user <name>
//   node src/cli.ts reset-password <name>
//   node src/cli.ts delete-user <name>
//   node src/cli.ts list-users
import readline from 'node:readline';
import { migrate, pool, q } from './db.ts';
import { hashPassword, MIN_PASSWORD } from './auth.ts';

function ask(prompt: string): Promise<string> {
  if (process.env.THEOTASK_PASSWORD) return Promise.resolve(process.env.THEOTASK_PASSWORD);
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    // Eingabe nicht anzeigen: nur die Frage und Zeilenumbrüche durchlassen (interne Methode von readline)
    const hidden = rl as unknown as { _writeToOutput: (s: string) => void };
    hidden._writeToOutput = (s) => { if (s.includes(prompt)) process.stdout.write(s); else if (s.includes('\n')) process.stdout.write('\n'); };
    rl.question(prompt, (a) => { rl.close(); resolve(a); });
  });
}

async function readPassword() {
  const a = await ask(`Passwort (mind. ${MIN_PASSWORD} Zeichen): `);
  if (a.length < MIN_PASSWORD) throw new Error('Passwort zu kurz.');
  if (!process.env.THEOTASK_PASSWORD) {
    const b = await ask('Passwort wiederholen: ');
    if (a !== b) throw new Error('Passwörter stimmen nicht überein.');
  }
  return a;
}

const [cmd, name] = process.argv.slice(2);
try {
  await migrate();
  const uname = (name || '').trim().toLowerCase();
  if (cmd === 'create-user') {
    if (!/^[a-z0-9._-]{3,40}$/.test(uname)) throw new Error('Benutzername: 3 bis 40 Zeichen aus a-z 0-9 . _ -');
    const hash = await hashPassword(await readPassword());
    await q('INSERT INTO users(username, password_hash) VALUES ($1,$2)', [uname, hash]);
    console.log('Zugang angelegt:', uname);
  } else if (cmd === 'reset-password') {
    const hash = await hashPassword(await readPassword());
    const r = await pool.query('UPDATE users SET password_hash=$2 WHERE username=$1 RETURNING id', [uname, hash]);
    if (!r.rowCount) throw new Error('Benutzer nicht gefunden.');
    await q('DELETE FROM sessions WHERE user_id=$1', [r.rows[0]?.id]);
    console.log('Passwort gesetzt, alle Sitzungen beendet.');
  } else if (cmd === 'delete-user') {
    const r = await pool.query('DELETE FROM users WHERE username=$1', [uname]);
    console.log(r.rowCount ? 'Gelöscht.' : 'Benutzer nicht gefunden.');
  } else if (cmd === 'list-users') {
    for (const u of await q<{ username: string; last_login: string | null }>('SELECT username, last_login FROM users ORDER BY id')) console.log(u.username, u.last_login || '(nie angemeldet)');
  } else {
    console.log('Befehle: create-user <name> | reset-password <name> | delete-user <name> | list-users');
  }
} catch (e) {
  console.error('Fehler:', e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await pool.end();
}
