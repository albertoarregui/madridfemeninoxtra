export const cacheTags = {
    database: 'database',
    matches: 'matches', match: (id: string | number) => `match-${id}`,
    goals: 'goals', lineups: 'lineups', statistics: 'statistics', rankings: 'rankings',
    players: 'players', player: (id: string | number) => `player-${id}`,
    stadiums: 'stadiums', stadium: (id: string | number) => `stadium-${id}`,
    referees: 'referees', referee: (id: string | number) => `referee-${id}`,
    coaches: 'coaches', coach: (id: string | number) => `coach-${id}`,
    calendar: 'calendar', rivals: 'rivals', homepage: 'homepage',
    news: 'news', newsItem: (slug: string) => `news-${slug}`,
    awards: 'awards', fabrica: 'fabrica',
} as const;

export const dataTags = [
    cacheTags.matches, cacheTags.calendar, cacheTags.goals, cacheTags.lineups,
    cacheTags.statistics, cacheTags.rankings, cacheTags.players, cacheTags.stadiums,
    cacheTags.referees, cacheTags.coaches, cacheTags.rivals, cacheTags.awards, cacheTags.fabrica,
];

export function tagsForPath(pathname: string): string[] {
    const tags: string[] = [];
    if (/^\/api\/(partidos|games\/)/.test(pathname)) tags.push(cacheTags.matches, cacheTags.calendar, cacheTags.goals, cacheTags.lineups, cacheTags.statistics);
    if (/^\/api\/(goles_y_asistencias|xg-timeline|assist-network|finishing-players|team-stats)/.test(pathname)) {
        tags.push(cacheTags.goals, cacheTags.statistics, cacheTags.rankings, cacheTags.players, cacheTags.matches);
    }
    if (/^\/api\/players/.test(pathname)) tags.push(cacheTags.players, cacheTags.statistics, cacheTags.rankings);
    if (/^\/api\/player-radar/.test(pathname)) tags.push(cacheTags.players, cacheTags.statistics, cacheTags.rankings);
    if (/^\/api\/coaches/.test(pathname)) tags.push(cacheTags.coaches, cacheTags.matches);
    if (/^\/api\/(rivals|clubes)/.test(pathname)) tags.push(cacheTags.rivals, cacheTags.matches, cacheTags.statistics);
    if (/^\/api\/(buscador|opciones_filtro)/.test(pathname)) tags.push(cacheTags.matches, cacheTags.players, cacheTags.statistics);
    if (/^\/api\/search/.test(pathname)) tags.push(cacheTags.matches, cacheTags.players, cacheTags.rivals, cacheTags.coaches, cacheTags.stadiums, cacheTags.referees);
    if (pathname === '/') tags.push(cacheTags.homepage, cacheTags.matches, 'db-table-jugadoras', 'db-table-dorsales', 'db-table-alineaciones', 'db-table-goles_y_asistencias');
    if (/^\/noticias(?:\/|$)/.test(pathname)) {
        tags.push(cacheTags.news);
        const slug = pathname.match(/^\/noticias\/([^/]+)\/?$/)?.[1];
        if (slug && slug !== 'categoria') tags.push(cacheTags.newsItem(slug));
    }
    if (/^\/(partidos|calendario|donde-ver-real-madrid-femenino)/.test(pathname)) tags.push(cacheTags.matches, cacheTags.calendar);
    if (/^\/partidos\/[^/]+\/?$/.test(pathname)) {
        tags.push(cacheTags.goals, cacheTags.lineups, cacheTags.statistics, cacheTags.stadiums, cacheTags.coaches, 'referees');
    }
    if (/^\/(jugadoras|plantilla)/.test(pathname)) tags.push(cacheTags.players, cacheTags.statistics);
    if (/^\/mercado(?:\/|$)/.test(pathname)) tags.push(cacheTags.players);
    if (/^\/quiz(?:\/|$)/.test(pathname)) tags.push('db-table-jugadoras', 'db-table-dorsales', 'db-table-temporadas');
    if (/^\/creador-xis(?:\/|$)/.test(pathname)) tags.push('db-table-jugadoras', 'db-table-dorsales', 'db-table-temporadas');
    if (/^\/temporadas(?:\/|$)/.test(pathname)) tags.push(cacheTags.matches, cacheTags.statistics, cacheTags.rankings, cacheTags.players);
    if (/^\/la-fabrica(?:\/|$)/.test(pathname)) tags.push(cacheTags.fabrica);
    if (/^\/(estadisticas|rankings|records|comparador)/.test(pathname)) tags.push(cacheTags.statistics, cacheTags.rankings);
    if (/^\/search(?:\/|$)/.test(pathname)) tags.push(...dataTags);
    if (/^\/valoraciones(?:\/|$)/.test(pathname)) tags.push(cacheTags.matches, cacheTags.lineups, cacheTags.players, cacheTags.coaches);
    if (/^\/premios(?:\/|$)/.test(pathname)) tags.push(cacheTags.players, cacheTags.awards);
    if (/^\/estadios/.test(pathname)) tags.push(cacheTags.stadiums, cacheTags.matches, cacheTags.statistics, cacheTags.goals);
    if (/^\/arbitras/.test(pathname)) tags.push(cacheTags.referees, cacheTags.matches, cacheTags.statistics);
    if (/^\/entrenadores/.test(pathname)) tags.push(cacheTags.coaches, cacheTags.matches, cacheTags.statistics);
    if (/^\/rivales/.test(pathname)) tags.push(cacheTags.rivals, cacheTags.matches, cacheTags.statistics, cacheTags.goals);
    return [...new Set(tags)];
}

export const tagsAfterWrite = {
    match: (id: string | number) => [
        cacheTags.matches, cacheTags.match(id), cacheTags.calendar,
        cacheTags.statistics, cacheTags.lineups, cacheTags.goals, cacheTags.rankings,
        cacheTags.homepage,
    ],
    goal: (matchId: string | number, playerId?: string | number) => [
        cacheTags.match(matchId), cacheTags.matches, cacheTags.goals,
        cacheTags.statistics, cacheTags.rankings,
        ...(playerId == null ? [] : [cacheTags.player(playerId)]),
    ],
    player: (id: string | number) => [cacheTags.players, cacheTags.player(id), cacheTags.statistics],
    stadium: (id: string | number) => [cacheTags.stadiums, cacheTags.stadium(id), cacheTags.matches, cacheTags.statistics],
    referee: (id: string | number) => [cacheTags.referees, cacheTags.referee(id), cacheTags.matches, cacheTags.statistics],
    lineup: (matchId: string | number, playerId: string | number) => [
        cacheTags.match(matchId), cacheTags.matches, cacheTags.lineups,
        cacheTags.statistics, cacheTags.player(playerId),
    ],
    coach: (id: string | number) => [cacheTags.coaches, cacheTags.coach(id), cacheTags.matches],
} as const;
