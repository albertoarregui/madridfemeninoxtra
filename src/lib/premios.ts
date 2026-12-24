export const EDITION = {
    year: 2026,
    opens: "2026-12-23T10:00:00+01:00",
    closes: "2026-12-30T23:59:59+01:00",
} as const;

export type AwardKind = "player" | "goal" | "match";
export interface Award { id: string; title: string; criterion: string; kind: AwardKind; nominees: number[]; winner?: number; }
export const AWARDS: Award[] = [
    { id: "jugadora", kind: "player", title: "Jugadora del año", criterion: "Rendimiento, continuidad e impacto en los partidos", nominees: [72, 44, 88, 46, 90] },
    { id: "revelacion", kind: "player", title: "Jugadora revelación", criterion: "Progreso y peso adquirido durante el año", nominees: [58, 79, 72, 71, 82] },
    { id: "portera", kind: "player", title: "Mejor portera", criterion: "Rendimiento ajustado al trabajo recibido", nominees: [58, 1, 76] },
    { id: "defensa", kind: "player", title: "Mejor defensa", criterion: "Acciones defensivas, fiabilidad e impacto en el bloque", nominees: [65, 30, 79] },
    { id: "centrocampista", kind: "player", title: "Mejor centrocampista", criterion: "Aportación con balón, sin balón y control del juego", nominees: [44, 88, 103] },
    { id: "delantera", kind: "player", title: "Mejor delantera", criterion: "Producción y creación de peligro", nominees: [46, 90, 32] },
    { id: "gol", kind: "goal", title: "Gol del año", criterion: "Pulsa la imagen para ver el gol antes de votar", nominees: [598, 604, 704, 369885400, 369885421] },
    { id: "partido", kind: "match", title: "Partido del año", criterion: "El mejor partido del equipo en 2026", nominees: [277, 281, 316, 289] },
];
export const GOAL_CLIPS: Record<number, string> = { 598: "TKfpDbVdUGg" };

export interface Stat { value: string; label: string; }
export interface PlayerNominee { id: string; name: string; slug: string; photo: string; stats: Stat[]; }
export interface GoalNominee { id: string; scorer: string; match: string; detail: string; video: string; youtube: string; thumbnail: string; summary: boolean; }
export interface MatchNominee { id: string; slug: string; home: string; away: string; homeCrest: string; awayCrest: string; score: string; detail: string; youtube: string; }
export interface PremiosEdition { players: Record<string, PlayerNominee[]>; goals: GoalNominee[]; matches: MatchNominee[]; }

export type Votes = Record<string, string>;
export type Phase = "before" | "open" | "closed";

export function phaseAt(now: number): Phase {
    return now < Date.parse(EDITION.opens) ? "before" : now <= Date.parse(EDITION.closes) ? "open" : "closed";
}

export function voteRows(input: any): { category_id: string; candidate_id: string }[] | null {
    const rows: { category_id: string; candidate_id: string }[] = [];
    for (const award of AWARDS) {
        const vote = input?.votes?.[award.id];
        if (vote === undefined || vote === null || vote === "") continue;
        if (!award.nominees.some((id) => String(id) === String(vote))) return null;
        rows.push({ category_id: `${award.id}-${EDITION.year}`, candidate_id: String(vote) });
    }
    return rows;
}
