import { cached } from "./cache";
import { fetchGamesDirectly } from "./partidos";
import { fetchPlayersDirectly, getPlayerImageUrl } from "./players";
import { AWARDS, EDITION, GOAL_CLIPS, type GoalNominee, type MatchNominee, type PlayerNominee, type PremiosEdition, type Stat } from "../lib/premios";

const DAY = 24 * 60 * 60 * 1000;
const GOALS = AWARDS.find((award) => award.kind === "goal")!.nominees;
const MATCHES = AWARDS.find((award) => award.kind === "match")!.nominees;
const PLAYER_AWARDS = AWARDS.filter((award) => award.kind === "player");
const PER_90 = ["pases_clave", "recuperaciones", "intercepciones", "despejes", "entradas"] as const;
const youtubeId = (url: string | null) => url?.match(/(?:v=|youtu\.be\/|embed\/)([\w-]{11})/)?.[1] ?? "";
const longDate = (date: string) => new Date(`${date.slice(0, 10)}T12:00:00Z`).toLocaleDateString("es-ES", { day: "numeric", month: "long", timeZone: "UTC" });
const decimal = (value: number, digits = 1) => value.toFixed(digits).replace(".", ",");

const percent = (done: unknown, total: unknown) => (Number(total) > 0 ? `${Math.round((Number(done) / Number(total)) * 100)} %` : "–");
const per90 = (row: any, key: (typeof PER_90)[number]) => (Number(row[`${key}_min`]) > 0 ? decimal((Number(row[key]) / Number(row[`${key}_min`])) * 90) : "–");
const stat = (value: string | number, label: string): Stat => ({ value: String(value), label });
const rating = (row: any) => stat(row.nota ? decimal(Number(row.nota), 2) : "–", "Nota media");

const STATS: Record<string, (now: any, before: any) => Stat[]> = {
    jugadora: (now) => [stat(now.partidos, "Partidos"), rating(now), stat(Number(now.goles) + Number(now.asistencias), "Goles + asist.")],
    revelacion: (now, before) => [stat(before?.minutos ?? 0, `Minutos en ${EDITION.year - 1}`), stat(now.minutos, `Minutos en ${EDITION.year}`), rating(now)],
    delantera: (now) => [stat(now.goles, "Goles"), stat(now.asistencias, "Asistencias"), stat(per90(now, "pases_clave"), "Pases clave /90")],
    centrocampista: (now) => [stat(per90(now, "pases_clave"), "Pases clave /90"), stat(per90(now, "recuperaciones"), "Recuperac. /90"), stat(percent(now.pases_ok, now.pases), "Acierto de pase")],
    defensa: (now) => [stat(percent(now.duelos_ok, now.duelos), "Duelos ganados"), stat(per90(now, "despejes"), "Despejes /90"), stat(per90(now, "recuperaciones"), "Recuperac. /90")],
    portera: (now) => [stat(now.partidos, "Partidos"), stat(percent(now.paradas, Number(now.paradas) + Number(now.encajados)), "Tiros parados"), stat(now.cero, "Porterías a cero")],
};

async function yearStats(client: any, year: number): Promise<Map<string, any>> {
    const result = await client.execute({
        sql: `
            WITH m AS (
                SELECT p.id_partido, p.goles_rival, ep.rm_paradas FROM partidos p JOIN competiciones c USING (id_competicion)
                LEFT JOIN estadisticas_partidos ep ON ep.id_partido = p.id_partido
                WHERE p.fecha BETWEEN ? AND ? AND c.competicion <> 'Amistoso' AND p.goles_rm IS NOT NULL AND p.goles_rival IS NOT NULL
            ),
            g AS (SELECT goleadora AS id, COUNT(*) AS n FROM goles_y_asistencias JOIN m USING (id_partido) GROUP BY goleadora),
            s AS (SELECT asistente AS id, COUNT(*) AS n FROM goles_y_asistencias JOIN m USING (id_partido) GROUP BY asistente)
            SELECT a.id_jugadora AS id, COUNT(*) AS partidos, SUM(a.minutos_jugados) AS minutos, AVG(NULLIF(e.valoracion, 0)) AS nota,
                COALESCE(MAX(g.n), 0) AS goles, COALESCE(MAX(s.n), 0) AS asistencias,
                SUM(e.pases_completados) AS pases_ok, SUM(e.pases_totales) AS pases,
                SUM(COALESCE(e.duelos_suelo_ganados, 0) + COALESCE(e.duelos_aereos_ganados, 0)) AS duelos_ok,
                SUM(COALESCE(e.duelos_suelo_totales, 0) + COALESCE(e.duelos_aereos_totales, 0)) AS duelos,
                SUM(CASE WHEN m.rm_paradas IS NOT NULL THEN m.rm_paradas END) AS paradas,
                SUM(CASE WHEN m.rm_paradas IS NOT NULL THEN m.goles_rival END) AS encajados,
                SUM(m.goles_rival = 0) AS cero,
                ${PER_90.map((key) => `SUM(e.${key}) AS ${key}, SUM(CASE WHEN e.${key} IS NOT NULL THEN a.minutos_jugados END) AS ${key}_min`).join(", ")}
            FROM alineaciones a JOIN m USING (id_partido)
            LEFT JOIN estadisticas_jugadoras e ON e.id_partido = a.id_partido AND e.id_jugadora = a.id_jugadora
            LEFT JOIN g ON g.id = a.id_jugadora LEFT JOIN s ON s.id = a.id_jugadora
            WHERE a.minutos_jugados > 0 GROUP BY a.id_jugadora
        `,
        args: [`${year}-01-01`, `${year}-12-31`],
    });
    return new Map((result.rows as any[]).map((row) => [String(row.id), row]));
}

async function buildEdition(): Promise<PremiosEdition> {
    const { getPlayersDbClient } = await import("../db/client");
    const client = await getPlayersDbClient();
    if (!client) throw new Error("Sin conexión con la base de datos");
    const [players, games, now, before, goalRows] = await Promise.all([
        fetchPlayersDirectly(),
        fetchGamesDirectly(),
        yearStats(client, EDITION.year),
        yearStats(client, EDITION.year - 1),
        client.execute({
            sql: `SELECT g.id_gol, g.id_partido, g.minuto, g.video_url, j.nombre FROM goles_y_asistencias g JOIN jugadoras j ON j.id_jugadora = g.goleadora WHERE g.id_gol IN (${GOALS.map(() => "?").join(",")})`,
            args: GOALS,
        }),
    ]);
    const playersById = new Map(players.map((player) => [Number(player.id_jugadora), player]));
    const gamesById = new Map(games.map((game) => [Number(game.id_partido), game]));
    const goalsById = new Map((goalRows.rows as any[]).map((row) => [Number(row.id_gol), row]));

    const photoOf = (player: any) => {
        const photos = { ...player.profile_photos, ...player.season_photos };
        const season = Object.keys(photos).filter((key) => Number(key.slice(0, 4)) <= EDITION.year).sort().pop();
        return season ? getPlayerImageUrl({ nombre: player.nombre, foto_url: photos[season] }) : "";
    };
    const nominees = Object.fromEntries(PLAYER_AWARDS.map((award) => [award.id, award.nominees.flatMap((id): PlayerNominee[] => {
        const player = playersById.get(id), row = now.get(String(id));
        if (!player || !row) return [];
        return [{ id: String(id), name: player.nombre, slug: player.slug, photo: photoOf(player), stats: STATS[award.id](row, before.get(String(id))) }];
    })]));
    const goals = GOALS.flatMap((id): GoalNominee[] => {
        const row = goalsById.get(id), game = row && gamesById.get(Number(row.id_partido));
        if (!game) return [];
        const recap = youtubeId(game.video_resumen_url), own = String(row.video_url ?? ""), clip = GOAL_CLIPS[id] ?? recap;
        return [{
            id: String(id), scorer: row.nombre, match: `${game.club_local} - ${game.club_visitante}`, detail: `${game.competicion_nombre} · ${longDate(game.fecha)} · min. ${row.minuto}`,
            video: own, youtube: own ? "" : clip, thumbnail: clip ? `https://img.youtube.com/vi/${clip}/mqdefault.jpg` : "", summary: !own && !GOAL_CLIPS[id],
        }];
    });
    const matches = MATCHES.flatMap((id): MatchNominee[] => {
        const game = gamesById.get(id);
        if (!game) return [];
        const score = game.club_local === "Real Madrid" ? [game.goles_rm, game.goles_rival] : [game.goles_rival, game.goles_rm];
        return [{
            id: String(id), slug: game.slug, home: game.club_local, away: game.club_visitante, homeCrest: game.local_shield_url, awayCrest: game.visitante_shield_url,
            score: score.join(" - "), detail: `${game.competicion_nombre} · ${longDate(game.fecha)}`, youtube: youtubeId(game.video_resumen_url),
        }];
    });
    if (Object.values(nominees).some((list) => !list.length) || !goals.length || !matches.length) throw new Error("Edición de los premios incompleta");
    return { players: nominees, goals, matches };
}

export function fetchPremiosEdition(): Promise<PremiosEdition> {
    const version = AWARDS.map((award) => award.nominees.join(".")).join("_");
    return cached(`premios:edicion-v3:${EDITION.year}:${version}`, 7 * DAY, buildEdition, { tags: ["db-table-jugadoras", "db-table-dorsales", "db-table-goles_y_asistencias"] });
}
