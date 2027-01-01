import assert from 'node:assert/strict';
import test from 'node:test';
import { GRUPOS_METRICAS, gruposVisibles, textoMetrica, type MetricaDef } from '../src/lib/metricas-avanzadas';
import { agruparMetricas } from '../src/utils/metricas-avanzadas';
import { agruparMapas } from '../src/utils/mapas-jugadora';
import { densidad, puntoCampo, resumenMapa, unirMapas, vistasDisponibles } from '../src/lib/player-maps';
import { distanciaFiable, velocidadFiable } from '../src/lib/datos-fisicos';
import { tableCacheTag, tagsForReadSql, tagsForTables } from '../src/lib/db-cache-tags';

const def = (key: string) => GRUPOS_METRICAS.flatMap((g) => g.metricas).find((m) => m.key === key) as MetricaDef;
const fila = (metrica: string, total: number | null, por90: number | null, minutos_medidos: number) =>
    ({ temporada: '2026/27', competicion: 'Liga F', metrica, total, por90, minutos_medidos });

test('agrupa las filas de Turso por temporada y competición', () => {
    const bloques = agruparMetricas([fila('xg', 4.2472, 0.4497, 850), { ...fila('xg', 1.5, 0.3, 441), competicion: 'UWCL' }]);
    assert.equal(bloques.length, 2);
    assert.equal(bloques[0].minutos, 850);
    assert.equal(textoMetrica(def('xg'), bloques[0].valores, false), '4,25');
    assert.equal(textoMetrica(def('xg'), bloques[0].valores, true), '0,45');
});

test('no muestra datos físicos poco creíbles', () => {
    const [lenta] = agruparMetricas([fila('distancia_km', null, 5.2572, 416), fila('sprints', null, 3, 416), fila('velocidad_maxima_kmh', 36.2, null, 339)]);
    assert.deepEqual(gruposVisibles(lenta, false), []);
    const [buena] = agruparMetricas([fila('distancia_km', null, 11.7334, 458), fila('velocidad_maxima_kmh', 28.64, null, 458)]);
    assert.equal(textoMetrica(def('distancia_km'), buena.valores, false), '11,73 km');
    assert.equal(textoMetrica(def('velocidad_maxima_kmh'), buena.valores, false), '28,6 km/h');
});

test('si solo hay dato por 90 minutos, lo indica en la vista de totales', () => {
    const [bloque] = agruparMetricas([fila('conducciones', null, 31.55, 400)]);
    assert.equal(textoMetrica(def('conducciones'), bloque.valores, false), '31,55 /90');
});

test('cada métrica aparece una sola vez', () => {
    const claves = GRUPOS_METRICAS.flatMap((g) => g.metricas.map((m) => m.key));
    assert.equal(new Set(claves).size, claves.length);
});

test('la tabla nueva renueva las fichas de jugadora', () => {
    assert.ok(tagsForReadSql('SELECT * FROM metricas_avanzadas').includes(tableCacheTag('metricas_avanzadas')));
    assert.ok(tagsForTables(['metricas_avanzadas']).includes('players'));
});

test('los mapas colocan la banda izquierda arriba y atacan hacia la derecha', () => {
    assert.deepEqual(puntoCampo(100, 100), [105, 0]);
    assert.deepEqual(puntoCampo(0, 0), [0, 68]);
    const d = densidad([[90, 90]]);
    const i = d.indexOf(Math.max(...d));
    assert.ok(i % 210 > 180 && Math.floor(i / 210) < 20);
});

test('los mapas se agrupan por competición y se pueden sumar', () => {
    const fila = (competicion: string, tipo: string, datos: unknown, partidos: number) => ({ competicion, tipo, partidos, datos: JSON.stringify(datos) });
    const mapas = agruparMapas([
        fila('Liga F', 'pases', [[500, 500, 700, 500, 5], [500, 500, 400, 500, 0]], 10), fila('UWCL', 'pases', [[1, 1, 2, 2, 7]], 5),
        { ...fila('UWCL', 'regates', [], 5), datos: 'no es json' },
    ]);
    assert.equal(mapas.length, 2);
    const todas = unirMapas(mapas, '');
    assert.equal(todas.pases?.length, 3);
    assert.equal(resumenMapa('progresivos', todas), '2 pases progresivos de 3 pases (67 %)');
    assert.deepEqual(vistasDisponibles(unirMapas(mapas, 'Liga F')).map((v) => v.value), ['progresivos']);
});

test('distancia y velocidad por partido descartan mediciones imposibles', () => {
    assert.equal(distanciaFiable(11.28, 90), true);
    assert.equal(distanciaFiable(0.38, 1), false);
    assert.equal(distanciaFiable(5, 90), false);
    assert.equal(velocidadFiable(32.92), true);
    assert.equal(velocidadFiable(36.2), false);
});

test('cambiar un mapa o una métrica renueva fichas y rankings', () => {
    assert.ok(tagsForTables(['mapas_jugadoras']).includes('players'));
    assert.ok(tagsForTables(['metricas_avanzadas']).includes('rankings'));
});
