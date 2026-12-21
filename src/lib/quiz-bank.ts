import { METRICS, type Metric, type QuizBank, type QuizPlayer } from "./quiz";

export const OFFICIAL = ["Liga F", "Primera Iberdrola", "UWCL", "Copa de la Reina", "Supercopa de España"];
const MIN_GAMES = 15;
const LIMIT = 120;
const MAX_DUELS_PER_PLAYER = 6;
const MIN_FOR_DUEL: Record<Metric, number> = { goles: 6, asistencias: 6, partidos: 30 };

export interface QuizTotals { partidos: number; goles: number; asistencias: number }
export interface QuizSource {
    season: string;
    players: any[];
    games: any[];
    totals: Record<string, QuizTotals>;
    previousClubs: Record<string, string>;
}

export function hash(text: string): number {
    let value = 2166136261;
    for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
    value ^= value >>> 15;
    value = Math.imul(value, 2246822519);
    return (value ^ (value >>> 13)) >>> 0;
}
const shuffled = <T>(items: T[], key: (item: T) => string, seed: string): T[] =>
    [...items].sort((a, b) => hash(`${seed}:${key(a)}`) - hash(`${seed}:${key(b)}`) || key(a).localeCompare(key(b)));

const LINES: Record<string, string> = {
    Portera: "portería", "Defensa central": "defensa", "Lateral derecha": "defensa", "Lateral izquierda": "defensa", Defensa: "defensa",
    Centrocampista: "medio", Extremo: "ataque", Delantera: "ataque",
};
const plural = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;

export function buildQuizBank({ season, players, games, totals, previousClubs }: QuizSource): QuizBank {
    const inFirstTeam = (player: any, key: string) => player.season_info?.[key]?.id_categoria === 4 && player.season_info[key].dorsal != null;
    const seasonsOf = (player: any) => Object.keys(player.season_info ?? {}).filter((key) => key < season && inFirstTeam(player, key)).sort();
    const pool = players
        .map((player) => {
            const id = String(player.id_jugadora);
            const seasons = seasonsOf(player);
            const photo = seasons.map((key) => player.season_photos?.[key]).filter(Boolean).at(-1) as string | undefined;
            const total = totals[id] ?? { partidos: 0, goles: 0, asistencias: 0 };
            return { id, source: player, seasons, photo, total, position: String(player.posicion || ""), country: String(player.pais_origen || "") };
        })
        .filter((player) => player.seasons.length > 0 && player.photo);
    type Entry = (typeof pool)[number];
    const until = [...new Set(pool.flatMap((player) => player.seasons))].sort().at(-1) ?? "";
    const known = pool.filter((player) => player.total.partidos >= MIN_GAMES);
    const candidates = pool.filter((player) => player.total.partidos >= MIN_GAMES || player.position === "Portera");

    const rivalsFor = (answer: Entry, group: Entry[], seed: string): string[] => {
        const line = (player: Entry) => LINES[player.position] ?? player.position;
        const others = shuffled(group.filter((player) => player.id !== answer.id), (player) => player.id, seed);
        const closeness = (player: Entry) => (player.position === answer.position ? 0 : line(player) === line(answer) ? 1 : 2);
        const picked = others.sort((a, b) => closeness(a) - closeness(b)).slice(0, 3);
        return picked.length < 3 ? [] : shuffled([answer, ...picked].map((player) => player.id), (id) => id, `${seed}:orden`);
    };

    const foto = known.map((player) => {
        const id = `foto-${player.id}`;
        return { type: "foto" as const, id, answer: player.id, options: rivalsFor(player, candidates, id) };
    });

    const dorsal = known.flatMap((player) => player.seasons.map((key) => {
        const id = `dorsal-${player.id}-${key}`;
        const number = Number(player.source.season_info[key].dorsal);
        const squad = pool.filter((other) => other.seasons.includes(key));
        const unique = squad.filter((other) => Number(other.source.season_info[key].dorsal) === number).length === 1;
        return { type: "dorsal" as const, id, number, season: key, answer: player.id, options: unique ? rivalsFor(player, squad, id) : [] };
    }));

    const duelsBy = (Object.keys(METRICS) as Metric[]).map((metric) => {
        const appearances = new Map<string, number>();
        const pairs = known.flatMap((a, index) => known.slice(index + 1).flatMap((b) => {
            const [high, low] = [a, b].sort((x, y) => y.total[metric] - x.total[metric]);
            const [top, bottom] = [high.total[metric], low.total[metric]];
            if (bottom < MIN_FOR_DUEL[metric] || top - bottom < 2 || bottom / top < 0.55) return [];
            const id = `duelo-${metric}-${a.id}-${b.id}`;
            return [{ type: "duelo" as const, id, metric, answer: high.id, options: shuffled([a.id, b.id], (option) => option, id) }];
        }));
        return shuffled(pairs, (question) => question.id, "duelo").filter((question) => {
            if (question.options.some((id) => (appearances.get(id) ?? 0) >= MAX_DUELS_PER_PLAYER)) return false;
            question.options.forEach((id) => appearances.set(id, (appearances.get(id) ?? 0) + 1));
            return true;
        }).slice(0, LIMIT / 3);
    });
    const duelo = Array.from({ length: LIMIT / 3 }, (_, index) => duelsBy.flatMap((list) => list[index] ?? [])).flat();

    const partido = games
        .filter((game) => game.isPlayed && game.temporada_nombre < season && OFFICIAL.includes(game.competicion_nombre)
            && game.slug && game.local_shield_url && game.visitante_shield_url)
        .map((game) => {
            const id = `partido-${game.id_partido}`;
            const isHome = game.club_local === "Real Madrid";
            const rm = Number(game.goles_rm), rival = Number(game.goles_rival);
            const score = (own: number, other: number) => (isHome ? `${own}-${other}` : `${other}-${own}`);
            const near = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, -1], [2, 0], [0, 2], [1, -1], [-1, 1]]
                .map(([x, y]) => [rm + x, rival + y]).filter(([x, y]) => x >= 0 && y >= 0).map(([x, y]) => score(x, y));
            const swapped = rm !== rival ? [score(rival, rm)] : [];
            const wrong = shuffled([...new Set([...near, ...swapped])], (value) => value, id).slice(0, 3);
            return {
                type: "partido" as const, id, answer: score(rm, rival), options: shuffled([score(rm, rival), ...wrong], (value) => value, `${id}:orden`),
                home: game.club_local, away: game.club_visitante, homeCrest: game.local_shield_url, awayCrest: game.visitante_shield_url,
                date: String(game.fecha).slice(0, 10), competition: game.competicion_nombre, season: game.temporada_nombre, slug: game.slug,
            };
        });

    const pistas = known.map((player) => {
        const id = `pistas-${player.id}`;
        const { partidos, goles, asistencias } = player.total;
        const club = previousClubs[player.id];
        const years = `Primera temporada en el primer equipo: ${player.seasons[0]}`;
        const numbers = player.position === "Portera"
            ? `${plural(partidos, "partido oficial", "partidos oficiales")} de blanco hasta la ${until}`
            : `${plural(partidos, "partido oficial", "partidos oficiales")}, ${plural(goles, "gol", "goles")} y ${plural(asistencias, "asistencia", "asistencias")} hasta la ${until}`;
        return {
            type: "pistas" as const, id, answer: player.id, options: rivalsFor(player, candidates, id),
            clues: [`${player.position} · ${player.country}`, club ? `${years}. Antes jugó en: ${club}` : years, numbers],
        };
    });

    const finish = <T extends { id: string; options: string[] }>(list: T[]): T[] =>
        shuffled(list.filter((question) => question.options.length === 4), (question) => question.id, "banco").slice(0, LIMIT);
    const questions = { foto: finish(foto), dorsal: finish(dorsal), duelo, partido: finish(partido), pistas: finish(pistas) };

    const ids = new Set([questions.foto, questions.dorsal, questions.duelo, questions.pistas].flat().flatMap((question) => question.options));
    const roster: Record<string, QuizPlayer> = Object.fromEntries(pool.filter((player) => ids.has(player.id)).map((player) => [player.id, {
        name: player.source.nombre, slug: player.source.slug, photo: player.photo!, position: player.position,
        games: player.total.partidos, goals: player.total.goles, assists: player.total.asistencias,
    }]));
    return { until, players: roster, questions };
}
