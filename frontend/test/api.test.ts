// Die Schnittstelle der Oberfläche: Pflicht-Header, JSON, Fehlertexte, Abmelden bei 401, „Server nicht erreichbar“
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { api, setUnauthorizedHandler, setOfflineHandler, type ApiError } from '../src/api.ts';

const reply = (status: number, body: unknown, json = true) => new Response(json ? JSON.stringify(body) : String(body), { status, headers: { 'content-type': json ? 'application/json' : 'text/plain' } });
let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => { fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock); });
afterEach(() => { vi.unstubAllGlobals(); setUnauthorizedHandler(() => {}); setOfflineHandler(() => {}); });

const lastCall = () => { const c = fetchMock.mock.calls.at(-1)!; return { url: c[0] as string, opts: c[1] as RequestInit & { headers: Record<string, string> } }; };

describe('Anfragen', () => {
  test('Jede Anfrage trägt den Schutz-Header und das Cookie', async () => {
    fetchMock.mockResolvedValue(reply(200, { ok: 1 }));
    await api.get('/api/cards');
    expect(lastCall().opts.headers['X-Requested-With']).toBe('theotask');
    expect(lastCall().opts.credentials).toBe('same-origin');
    expect(lastCall().opts.method).toBe('GET');
  });
  test('post, patch, put senden JSON, post ohne Inhalt sendet ein leeres Objekt', async () => {
    fetchMock.mockImplementation(async () => reply(200, {}));
    await api.post('/api/cards', { title: 'x' });
    expect(lastCall().opts.method).toBe('POST'); expect(lastCall().opts.body).toBe('{"title":"x"}'); expect(lastCall().opts.headers['Content-Type']).toBe('application/json');
    await api.post('/api/backup/create');
    expect(lastCall().opts.body).toBe('{}');
    await api.patch('/api/cards/1', { a: 1 }); expect(lastCall().opts.method).toBe('PATCH');
    await api.put('/api/x', { a: 1 }); expect(lastCall().opts.method).toBe('PUT');
    await api.del('/api/cards/1'); expect(lastCall().opts.method).toBe('DELETE'); expect(lastCall().opts.body).toBeUndefined();
  });
  test('Hochladen schickt Formulardaten ohne JSON-Kopf', async () => {
    fetchMock.mockResolvedValue(reply(200, []));
    await api.upload('/api/cards/1/attachments', [new File(['x'], 'a.txt')]);
    const { opts } = lastCall();
    expect(opts.body).toBeInstanceOf(FormData);
    expect((opts.body as FormData).getAll('files')).toHaveLength(1);
    expect(opts.headers['Content-Type']).toBeUndefined();
  });
  test('Sicherung einspielen schickt Passwort und Datei', async () => {
    fetchMock.mockResolvedValue(reply(200, { ok: true }));
    await api.importBackup(new File(['zip'], 's.zip'), 'geheim');
    const fd = lastCall().opts.body as FormData;
    expect(fd.get('password')).toBe('geheim'); expect((fd.get('file') as File).name).toBe('s.zip');
  });
  test('Die Antwort kommt als Objekt zurück, Antworten ohne JSON als null', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { id: 5 })).mockResolvedValueOnce(reply(200, 'ok', false));
    expect(await api.get('/api/x')).toEqual({ id: 5 });
    expect(await api.get('/api/y')).toBeNull();
  });
});

describe('Fehler', () => {
  test('Der Text des Servers wird zur Fehlermeldung, mit der Antwortnummer', async () => {
    fetchMock.mockResolvedValue(reply(400, { error: 'Titel fehlt.' }));
    const e = await api.post('/api/cards', {}).catch((x: ApiError) => x);
    expect(e).toBeInstanceOf(Error);
    expect((e as ApiError).message).toBe('Titel fehlt.');
    expect((e as ApiError).status).toBe(400);
  });
  test('Ohne Text: Serverfehler bekommt eine freundliche Meldung, sonst „Fehler“', async () => {
    fetchMock.mockResolvedValueOnce(reply(500, 'boom', false)).mockResolvedValueOnce(reply(404, 'weg', false));
    expect(((await api.get('/api/x').catch((x) => x)) as Error).message).toMatch(/Serverfehler/);
    expect(((await api.get('/api/y').catch((x) => x)) as Error).message).toBe('Fehler');
  });
  test('401 meldet die App ab, außer bei der Anmeldung selbst', async () => {
    const out = vi.fn(); setUnauthorizedHandler(out);
    fetchMock.mockResolvedValue(reply(401, { error: 'Nicht angemeldet.' }));
    await api.get('/api/cards').catch(() => {});
    expect(out).toHaveBeenCalledTimes(1);
    await api.post('/api/auth/login', {}).catch(() => {});
    expect(out).toHaveBeenCalledTimes(1);
  });
  test('Kein Netz: deutliche Meldung, offline-Kennzeichen, App wird informiert, danach wieder online', async () => {
    const off = vi.fn(); setOfflineHandler(off);
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const e = (await api.get('/api/cards').catch((x) => x)) as ApiError;
    expect(e.offline).toBe(true); expect(e.message).toMatch(/Keine Verbindung/);
    expect(off).toHaveBeenLastCalledWith(true);
    fetchMock.mockResolvedValueOnce(reply(200, {}));
    await api.get('/api/cards');
    expect(off).toHaveBeenLastCalledWith(false);
  });
});
