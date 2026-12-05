import { test, expect, openGame, waitIdle } from '../e2e/helpers';

/**
 * TC-00 · `docker compose up --build -d` serves the game on http://localhost:8080.
 * Runs only in the Docker pass (BASE_URL=http://localhost:8080), see playwright.config.ts.
 */
test.describe('TC-00 · Docker', () => {
  test('nginx serves index.html with no-cache and hashed assets with long caching + gzip', async ({
    request,
  }) => {
    const index = await request.get('/');
    expect(index.status()).toBe(200);
    expect(index.headers()['server']).toMatch(/nginx/);
    expect(index.headers()['cache-control']).toContain('no-cache');
    const html = await index.text();
    expect(html).toContain('<div id="game">');
    const js = /src="\.\/(assets\/[^"]+\.js)"/.exec(html)?.[1];
    expect(js, 'bundled script referenced from index.html').toBeTruthy();

    const asset = await request.get(`/${js}`, { headers: { 'Accept-Encoding': 'gzip' } });
    expect(asset.status()).toBe(200);
    expect(asset.headers()['cache-control']).toContain('immutable');
    expect(asset.headers()['content-encoding']).toBe('gzip');
  });

  test('no external CDN requests; the game boots and is playable', async ({ page }) => {
    const external: string[] = [];
    page.on('request', (r) => {
      const u = new URL(r.url());
      if (u.hostname !== 'localhost' && u.protocol.startsWith('http')) external.push(r.url());
    });
    await openGame(page, 1);
    const s = await waitIdle(page);
    expect(s.tray.filter(Boolean)).toHaveLength(3);
    expect(external).toEqual([]);
  });
});
