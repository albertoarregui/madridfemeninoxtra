import { fetchPlayersDirectly, getPlayerImageUrl, isFirstTeamInSeason } from "./players";
import { lineOf, type LineupPlayer } from "../lib/lineup";

const LINE_ORDER = { portera: 0, defensa: 1, centrocampista: 2, delantera: 3 };

export function toLineupPlayer(player: any, season: string): LineupPlayer {
    const photo = player.season_photos?.[season] || player.profile_photos?.[season];
    const dorsal = player.season_info?.[season]?.dorsal ?? player.dorsales?.[season];
    return {
        id: String(player.id_jugadora),
        season,
        name: player.nombre,
        number: dorsal == null ? "" : String(dorsal),
        line: lineOf(player.posicion),
        photo: photo ? getPlayerImageUrl({ nombre: player.nombre, foto_url: photo }) : "",
        ...(isFirstTeamInSeason(player, season) ? {} : { minor: true }),
    };
}

export const byLine = (a: LineupPlayer, b: LineupPlayer) =>
    Number(a.minor ?? false) - Number(b.minor ?? false) || LINE_ORDER[a.line] - LINE_ORDER[b.line] || Number(a.number || 99) - Number(b.number || 99) || a.name.localeCompare(b.name, "es");

export async function fetchLineupPlayers(): Promise<LineupPlayer[]> {
    const players = await fetchPlayersDirectly();
    return players.flatMap((player) => Object.keys(player.season_info ?? {}).map((season) => toLineupPlayer(player, season)))
        .sort((a, b) => b.season.localeCompare(a.season) || byLine(a, b));
}
