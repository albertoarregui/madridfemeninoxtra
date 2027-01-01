import assert from 'node:assert/strict';
import test from 'node:test';
import { densidad, puntoCampo } from '../src/lib/mapa-calor';

test('el mapa de calor coloca la banda izquierda arriba y ataca hacia la derecha', () => {
    assert.deepEqual(puntoCampo(100, 100), [105, 0]);
    assert.deepEqual(puntoCampo(0, 0), [0, 68]);
    const d = densidad([[90, 90]]);
    const i = d.indexOf(Math.max(...d));
    assert.ok(i % 210 > 180 && Math.floor(i / 210) < 20);
});
