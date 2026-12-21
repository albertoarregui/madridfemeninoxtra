import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('las valoraciones se guardan poco tiempo en la CDN en vez de ejecutarse en cada visita', () => {
    const middleware = readFileSync('src/middleware.ts', 'utf8');
    assert.match(middleware, /const SIN_CACHE = \[\/\^\\\/api\\\/\/\];/);
    assert.match(middleware, /const CACHE_VOTOS_PARTIDO_S = 60;/);
    assert.match(middleware, /const CACHE_VOTOS_LISTAS_S = 5 \* 60;/);
    assert.match(readFileSync('astro.config.mjs', 'utf8'), /\/\^\\\/valoraciones\(\?:\\\/\|\$\)\//);
    assert.doesNotMatch(readFileSync('astro.config.mjs', 'utf8'), /premios/);
    for (const page of ['src/pages/valoraciones/index.astro', 'src/pages/valoraciones/[slug].astro']) {
        assert.doesNotMatch(readFileSync(page, 'utf8'), /locals\.currentUser|Astro\.cookies/, page);
    }
});

test('las valoraciones se renuevan justo cuando se abre o se cierra una votación', async () => {
    const { secondsUntilRatingsChange } = await import('../src/lib/ratings');
    const match = { fecha: '2026-12-19', hora: '19:00' } as any;
    const kickoff = Date.parse('2026-12-19T18:00:00Z'), hour = 60 * 60 * 1000;
    assert.equal(secondsUntilRatingsChange([match], kickoff), 2 * 3600);
    assert.equal(secondsUntilRatingsChange([match], kickoff + 3 * hour), 71 * 3600);
    assert.equal(secondsUntilRatingsChange([match], kickoff + 75 * hour), 30 * 24 * 3600);
});
