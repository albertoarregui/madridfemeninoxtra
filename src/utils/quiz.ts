import { cached } from "./cache";
import { fetchPlayersDirectly } from "./players";
import { fetchGamesDirectly } from "./partidos";
import { getCurrentSeason } from "./season";
import { OFFICIAL, buildQuizBank, type QuizTotals } from "../lib/quiz-bank";
import type { QuizBank } from "../lib/quiz";

async function fetchTotals(season: string): Promise<{ totals: Record<string, QuizTotals>; previousClubs: Record<string, string> }> {
    const { getPlayersDbClient } = await import("../db/client");
    const client = await getPlayersDbClient();
    if (!client) return { totals: {}, previousClubs: {} };
    const [totals, clubs] = await Promise.all([
        client.execute({
            sql: `
                WITH m AS (
                    SELECT p.id_partido FROM partidos p
                    JOIN temporadas t ON t.id_temporada = p.id_temporada
                    JOIN competiciones c ON c.id_competicion = p.id_competicion
                    WHERE t.temporada < ? AND c.competicion IN (${OFFICIAL.map(() => "?").join(",")})
                      AND p.goles_rm IS NOT NULL AND p.goles_rival IS NOT NULL
                ),
                e AS (
                    SELECT a.id_jugadora AS id, 1 AS pj, 0 AS g, 0 AS a FROM alineaciones a JOIN m USING (id_partido) WHERE a.minutos_jugados > 0
                    UNION ALL
                    SELECT x.goleadora, 0, 1, 0 FROM goles_y_asistencias x JOIN m USING (id_partido) WHERE x.goleadora IS NOT NULL
                    UNION ALL
                    SELECT x.asistente, 0, 0, 1 FROM goles_y_asistencias x JOIN m USING (id_partido) WHERE x.asistente IS NOT NULL
                )
                SELECT id, SUM(pj) AS partidos, SUM(g) AS goles, SUM(a) AS asistencias FROM e GROUP BY id
            `,
            args: [season, ...OFFICIAL],
        }),
        client.execute(`SELECT id_jugadora, club, "año_inicio" AS inicio FROM trayectoria_jugadoras ORDER BY id_jugadora, "año_inicio", "año_fin"`),
    ]);
    const previousClubs: Record<string, string> = {};
    const arrived = new Set<string>();
    for (const row of clubs.rows as any[]) {
        const id = String(row.id_jugadora);
        if (/real madrid/i.test(String(row.club))) arrived.add(id);
        else if (!arrived.has(id)) previousClubs[id] = String(row.club);
    }
    return {
        totals: Object.fromEntries((totals.rows as any[]).map((row) => [String(row.id), {
            partidos: Number(row.partidos) || 0, goles: Number(row.goles) || 0, asistencias: Number(row.asistencias) || 0,
        }])),
        previousClubs,
    };
}

export function fetchQuizBank(): Promise<QuizBank> {
    const season = getCurrentSeason();
    return cached(`quiz:banco-v3:${season}`, 7 * 24 * 60 * 60 * 1000, async () => {
        const [players, games, extra] = await Promise.all([fetchPlayersDirectly(), fetchGamesDirectly(), fetchTotals(season)]);
        const bank = buildQuizBank({ season, players, games, ...extra });
        if (Object.values(bank.questions).some((list) => list.length === 0)) throw new Error("Banco del quiz incompleto");
        return bank;
    }, { tags: ["db-table-jugadoras", "db-table-dorsales", "db-table-temporadas"] });
}
