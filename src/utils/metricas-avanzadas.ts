import type { BloqueMetricas } from "../lib/metricas-avanzadas";

const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export function agruparMetricas(rows: readonly any[]): BloqueMetricas[] {
    const bloques = new Map<string, BloqueMetricas>();
    for (const r of rows) {
        const clave = `${r.temporada}|${r.competicion}`;
        let bloque = bloques.get(clave);
        if (!bloque) bloques.set(clave, bloque = { temporada: String(r.temporada), competicion: String(r.competicion), minutos: 0, valores: {} });
        const minutos = Number(r.minutos_medidos) || 0;
        bloque.minutos = Math.max(bloque.minutos, minutos);
        bloque.valores[String(r.metrica)] = { total: n(r.total), por90: n(r.por90), minutos };
    }
    return [...bloques.values()];
}

export async function fetchPlayerAdvancedMetrics(playerId: string | number): Promise<BloqueMetricas[]> {
    try {
        const { getPlayersDbClient } = await import("../db/client");
        const client = await getPlayersDbClient();
        if (!client) return [];
        const res = await client.execute({
            sql: `SELECT te.temporada, c.competicion, m.metrica, m.total, m.por90, m.minutos_medidos
                  FROM metricas_avanzadas m
                  JOIN temporadas te ON te.id_temporada = m.id_temporada
                  JOIN competiciones c ON c.id_competicion = m.id_competicion
                  WHERE m.id_jugadora = ?
                  ORDER BY te.temporada DESC, m.id_competicion`,
            args: [playerId],
        });
        return agruparMetricas(res.rows);
    } catch (error) {
        console.error("Error fetching advanced metrics:", error);
        return [];
    }
}
