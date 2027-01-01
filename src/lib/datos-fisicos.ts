/**
 * El seguimiento físico solo existe en algunos partidos y trae mediciones defectuosas.
 * Una distancia vale si sale entre 7 y 18 km por 90 minutos con al menos 5 minutos jugados;
 * una velocidad, si no pasa de 34 km/h.
 */
export const KM90_MIN = 7;
export const KM90_MAX = 18;
export const MINUTOS_FISICO_MIN = 5;
export const VELOCIDAD_MAX = 34;

export function distanciaFiable(km: unknown, minutos: unknown): boolean {
    const d = Number(km), m = Number(minutos);
    if (!(d > 0) || !(m >= MINUTOS_FISICO_MIN)) return false;
    const por90 = (d / m) * 90;
    return por90 >= KM90_MIN && por90 <= KM90_MAX;
}

export const velocidadFiable = (v: unknown): boolean => Number(v) > 0 && Number(v) <= VELOCIDAD_MAX;

export const distanciaFiableSql = (km: string, minutos: string) =>
    `(${km} > 0 AND ${minutos} >= ${MINUTOS_FISICO_MIN} AND ${km} * 90.0 / ${minutos} BETWEEN ${KM90_MIN} AND ${KM90_MAX})`;
export const velocidadFiableSql = (v: string) => `(${v} > 0 AND ${v} <= ${VELOCIDAD_MAX})`;
