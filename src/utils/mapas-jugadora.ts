import { fetchPlayerHeatmap } from "./analisis";

export type TipoMapa = "toques" | "pases" | "conducciones" | "regates" | "defensa";
export type MapasCompeticion = { competicion: string; partidos: number; datos: Partial<Record<TipoMapa, number[][]>> };

const TIPOS = new Set<string>(["toques", "pases", "conducciones", "regates", "defensa"]);

export function agruparMapas(rows: readonly any[]): MapasCompeticion[] {
    const grupos = new Map<string, MapasCompeticion>();
    for (const r of rows) {
        if (!TIPOS.has(String(r.tipo))) continue;
        let puntos: number[][];
        try { puntos = JSON.parse(String(r.datos)); } catch { continue; }
        if (!Array.isArray(puntos) || puntos.length === 0) continue;
        const competicion = String(r.competicion);
        let grupo = grupos.get(competicion);
        if (!grupo) grupos.set(competicion, grupo = { competicion, partidos: 0, datos: {} });
        grupo.partidos = Math.max(grupo.partidos, Number(r.partidos) || 0);
        grupo.datos[r.tipo as TipoMapa] = puntos;
    }
    return [...grupos.values()];
}

/** Mapas de la temporada; si aún no hay, usa los mapas de calor sueltos de cada partido. */
export async function fetchPlayerMaps(playerId: string | number, temporada: string): Promise<{ mapas: MapasCompeticion[]; fuente: string }> {
    try {
        const { getPlayersDbClient } = await import("../db/client");
        const client = await getPlayersDbClient();
        if (!client) return { mapas: [], fuente: "" };
        const res = await client.execute({
            sql: `SELECT c.competicion, m.tipo, m.partidos, m.datos
                  FROM mapas_jugadoras m
                  JOIN temporadas te ON te.id_temporada = m.id_temporada
                  JOIN competiciones c ON c.id_competicion = m.id_competicion
                  WHERE m.id_jugadora = ? AND te.temporada = ?
                  ORDER BY m.id_competicion`,
            args: [playerId, temporada],
        });
        const mapas = agruparMapas(res.rows);
        if (mapas.length > 0) return { mapas, fuente: "Woso Underground" };
    } catch (error) {
        console.error("Error fetching player maps:", error);
    }
    const toques = await fetchPlayerHeatmap(playerId, temporada);
    return toques.length > 0
        ? { mapas: [{ competicion: "Partidos con mapa", partidos: 0, datos: { toques } }], fuente: "Sofascore" }
        : { mapas: [], fuente: "" };
}
