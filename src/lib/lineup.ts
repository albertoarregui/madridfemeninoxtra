export const LINES = ["portera", "defensa", "centrocampista", "delantera"] as const;
export type Line = (typeof LINES)[number];
export const LINE_NAMES: Record<Line, string> = { portera: "Porteras", defensa: "Defensas", centrocampista: "Medios", delantera: "Delanteras" };

export interface LineupPlayer { id: string; season: string; name: string; number: string; line: Line; photo: string; minor?: boolean; }
export interface Slot { line: Line; label: string; x: number; y: number; }

type Row = [y: number, line: Line, labels: string[]];
const BACK_FOUR: Row = [70, "defensa", ["LI", "DFC", "DFC", "LD"]];
const BACK_THREE: Row = [71, "defensa", ["DFC", "DFC", "DFC"]];
const BACK_FIVE: Row = [69, "defensa", ["CI", "DFC", "DFC", "DFC", "CD"]];

const ROWS: Record<string, Row[]> = {
    "4-3-3": [BACK_FOUR, [44, "centrocampista", ["MC", "MCD", "MC"]], [16, "delantera", ["EI", "DC", "ED"]]],
    "4-2-3-1": [BACK_FOUR, [51, "centrocampista", ["MC", "MC"]], [31, "centrocampista", ["MI", "MP", "MD"]], [11, "delantera", ["DC"]]],
    "4-4-2": [BACK_FOUR, [43, "centrocampista", ["MI", "MC", "MC", "MD"]], [15, "delantera", ["DC", "DC"]]],
    "4-1-4-1": [BACK_FOUR, [52, "centrocampista", ["MCD"]], [32, "centrocampista", ["MI", "MC", "MC", "MD"]], [11, "delantera", ["DC"]]],
    "3-4-3": [BACK_THREE, [44, "centrocampista", ["MI", "MC", "MC", "MD"]], [16, "delantera", ["EI", "DC", "ED"]]],
    "3-5-2": [BACK_THREE, [43, "centrocampista", ["CI", "MC", "MCD", "MC", "CD"]], [15, "delantera", ["DC", "DC"]]],
    "5-3-2": [BACK_FIVE, [42, "centrocampista", ["MC", "MCD", "MC"]], [15, "delantera", ["DC", "DC"]]],
    "5-4-1": [BACK_FIVE, [41, "centrocampista", ["MI", "MC", "MC", "MD"]], [13, "delantera", ["DC"]]],
};
const SPREAD: Record<number, number[]> = { 1: [50], 2: [31, 69], 3: [20, 50, 80], 4: [13, 37.5, 62.5, 87], 5: [10, 30, 50, 70, 90] };

export const FORMATIONS = Object.keys(ROWS);
export const DEFAULT_FORMATION = "4-3-3";
export const TITLE_MAX = 32;

export function slotsFor(formation: string): Slot[] {
    const rows = ROWS[formation] ?? ROWS[DEFAULT_FORMATION];
    return [
        { line: "portera", label: "POR", x: 50, y: 89 },
        ...rows.flatMap(([y, line, labels]) => labels.map((label, index) => ({
            line, label, x: SPREAD[labels.length][index], y: label === "MCD" && labels.length > 1 ? y + 7 : y,
        }))),
    ];
}

export function lineOf(position: string): Line {
    const text = (position || "").toLowerCase();
    if (/porter/.test(text)) return "portera";
    if (/defensa|central|lateral|carriler/.test(text)) return "defensa";
    if (/extremo|delanter|punta|atacante|ariete/.test(text)) return "delantera";
    return "centrocampista";
}

export function refit<T>(picks: (T | null)[], from: Slot[], to: Slot[]): (T | null)[] {
    const result: (T | null)[] = to.map(() => null);
    let pending = picks.map((pick, index) => ({ pick, slot: from[index] })).filter((item) => item.pick !== null && item.pick !== undefined);
    const rules: ((a: Slot, b: Slot) => boolean)[] = [
        (a, b) => a.line === b.line && a.label === b.label,
        (a, b) => a.line === b.line,
        (a, b) => a.line !== "portera" && b.line !== "portera",
        () => true,
    ];
    for (const rule of rules) {
        pending = pending.filter(({ pick, slot }) => {
            const free = to.findIndex((target, index) => result[index] === null && rule(slot, target));
            if (free < 0) return true;
            result[free] = pick;
            return false;
        });
    }
    return result;
}

export const pickKey = (player: Pick<LineupPlayer, "id" | "season">) => `${player.id}.${player.season.slice(2, 4)}`;

export interface LineupState { formation: string; picks: (string | null)[]; title: string; }

export function encodeLineup(state: LineupState): string {
    const params = new URLSearchParams({ f: state.formation, j: state.picks.map((pick) => pick ?? "").join("_") });
    if (state.title) params.set("t", state.title);
    return params.toString();
}

export function decodeLineup(value: string): LineupState | null {
    const params = new URLSearchParams(value.replace(/^#/, ""));
    const formation = params.get("f") ?? "";
    if (!FORMATIONS.includes(formation)) return null;
    const seen = new Set<string>();
    const picks = (params.get("j") ?? "").split("_").slice(0, 11).map((pick) => {
        const id = pick.split(".")[0];
        if (!/^\d+\.\d{2}$/.test(pick) || seen.has(id)) return null;
        seen.add(id);
        return pick;
    });
    while (picks.length < 11) picks.push(null);
    return { formation, picks, title: (params.get("t") ?? "").trim().slice(0, TITLE_MAX) };
}

export function shortName(name: string): string {
    const parts = String(name || "").trim().split(/\s+/);
    if (parts.length <= 1) return parts[0] ?? "";
    const particle = parts.findIndex((word, index) => index > 0 && /^(de|del|la|van|von|da|dos)$/i.test(word));
    return particle > 0 ? parts.slice(particle).join(" ") : parts[parts.length - 1];
}
