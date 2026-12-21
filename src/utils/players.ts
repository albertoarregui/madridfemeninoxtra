import { cached, cachear, TTL } from './cache';
export function slugify(text: string | null | undefined): string {
    if (!text) return 'desconocida';
    return text.toString().toLowerCase()
        .trim()
        .trim()
        .replace(/ø/g, 'o').replace(/Ø/g, 'O')
        .replace(/ö/g, 'o').replace(/Ö/g, 'O')
        .replace(/ß/g, 'ss').replace(/ẞ/g, 'SS')
        .replace(/\s+/g, '-')
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/[^\w\-]+/g, '')
        .replace(/\-\-+/g, '-');
}

import { getAssetUrl } from './assets';

export const cleanApiValue = (value: any): any => {
    if (typeof value === 'string' && value.toLowerCase().trim() === 'null') {
        return null;
    }
    return value;
};

export function getPlayerImageUrl(player: any): string {
    const photoUrl = player.foto_url || player.foto_perfil_url || player.nombre;
    if (typeof photoUrl === 'string' && (photoUrl.startsWith('http://') || photoUrl.startsWith('https://'))) {
        return photoUrl;
    }
    return getAssetUrl('jugadoras', photoUrl);
}

export function getCleanCountryName(country: string | null | undefined): string {
    return country
        ? country.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/ /g, '_')
        : 'default';
}

async function fetchPlayersDirectlyUncached(): Promise<any[]> {
    try {
        const { getPlayersDbClient } = await import('../db/client');
        const client = await getPlayersDbClient();

        if (!client) {
            return [];
        }

        const query = `
            SELECT
                j.id_jugadora,
                j.nombre,
                j.fecha_nacimiento,
                j.lugar_nacimiento,
                j.pais_origen,
                j.iso,
                j.lat,
                j.lng,
                j.altura,
                j.peso,
                j.posicion,
                j.tipo,
                t.temporada,
                d.dorsal,
                d.id_categoria,
                d.foto_url,
                d.foto_perfil_url
            FROM
                jugadoras j
            LEFT JOIN
                dorsales d ON j.id_jugadora = d.id_jugadora
            LEFT JOIN
                temporadas t ON d.id_temporada = t.id_temporada
            ORDER BY
                j.nombre ASC, t.temporada DESC
        `;

        const result = await client.execute(query);

        const playersMap = new Map<number | string, any>();

        result.rows.forEach((row: any) => {
            const id = row.id_jugadora;
            if (!playersMap.has(id)) {
                playersMap.set(id, {
                    ...row,
                    temporadas: [],
                    dorsales: {},
                    season_info: {},
                    season_photos: {}
                });
            }

            const player = playersMap.get(id);

            if (row.temporada) {
                const incoming = {
                    dorsal: row.dorsal === null || row.dorsal === undefined ? null : Number(row.dorsal),
                    id_categoria: row.id_categoria != null ? Number(row.id_categoria) : null,
                };
                const existing = player.season_info[row.temporada];
                const isBetter =
                    !existing ||
                    (existing.id_categoria !== 4 && incoming.id_categoria === 4) ||
                    (existing.id_categoria === incoming.id_categoria && existing.dorsal == null && incoming.dorsal != null);
                if (isBetter) player.season_info[row.temporada] = incoming;

                if (row.foto_url && !player.season_photos[row.temporada]) {
                    player.season_photos[row.temporada] = row.foto_url;
                }
                if (row.foto_perfil_url) {
                    if (!player.profile_photos) player.profile_photos = {};
                    if (!player.profile_photos[row.temporada]) {
                        player.profile_photos[row.temporada] = row.foto_perfil_url;
                    }
                }
            }

            if (row.temporada && row.dorsal !== null && row.dorsal !== undefined) {
                if (!player.temporadas.includes(row.temporada)) {
                    player.temporadas.push(row.temporada);
                }
                player.dorsales[row.temporada] = Number(row.dorsal);
            }
        });

        return Array.from(playersMap.values()).map((player: any) => {
            const cleanPaisOrigin = cleanApiValue(player.pais_origen);
            const temporadas = player.temporadas || [];

            const latestPhoto = player.foto_url;

            return {
                ...player,
                slug: slugify(player.nombre),
                imageUrl: getPlayerImageUrl({ ...player, foto_url: latestPhoto }),
                cleanCountryName: getCleanCountryName(cleanPaisOrigin),
                pais_origin: cleanPaisOrigin || '',
                altura: cleanApiValue(player.altura) || null,
                peso: cleanApiValue(player.peso) || null,
                fecha_nacimiento: cleanApiValue(player.fecha_nacimiento) || '',
                lugar_nacimiento: cleanApiValue(player.lugar_nacimiento) || null,
                lat: player.lat != null ? Number(player.lat) : null,
                lng: player.lng != null ? Number(player.lng) : null,
                temporadas: temporadas,
                dorsales: player.dorsales || {},
                season_info: player.season_info || {},
                season_photos: player.season_photos || {},
                profile_photos: player.profile_photos || {},
                rm_career: temporadas.length > 0 ? temporadas.join('-') : 'Actualidad'
            };
        });
    } catch (error) {
        console.error("Error al obtener jugadoras directamente de la DB:", error);
        return [];
    }
}

export async function fetchAndCleanPlayers(): Promise<any[]> {

    const API_URL = '/api/players';

    try {

        const response = await fetch(API_URL);

        if (!response.ok) {
            console.error(`Error fetching players from internal API: ${response.status}`);
            return [];
        }

        const players = await response.json();

        if (!Array.isArray(players)) return [];

        return players.map(player => {
            const cleanPaisOrigin = cleanApiValue(player.pais_origen) || cleanApiValue(player.pais_origin);

            return {
                ...player,
                slug: slugify(player.nombre),
                imageUrl: getPlayerImageUrl(player),
                cleanCountryName: getCleanCountryName(cleanPaisOrigin),

                pais_origin: cleanPaisOrigin || '',
                altura: cleanApiValue(player.altura) || null,
                peso: cleanApiValue(player.peso) || null,
                fecha_nacimiento: cleanApiValue(player.fecha_nacimiento) || '',
            };
        });
    } catch (error) {
        console.error("Fallo al obtener jugadoras de la API en el servidor:", error);
        return [];
    }
}

export async function fetchPlayerStats(playerId: string | number, isGoalkeeper: boolean): Promise<any> {
    try {
        const { getPlayersDbClient } = await import('../db/client');
        const client = await getPlayersDbClient();

        if (!client) {
            return null;
        }

        const statsQuery = `
    WITH completed_matches AS (
        SELECT * FROM partidos
        WHERE goles_rm IS NOT NULL AND TRIM(CAST(goles_rm AS TEXT)) != ''
          AND goles_rival IS NOT NULL AND TRIM(CAST(goles_rival AS TEXT)) != ''
          AND date(fecha) <= date('now')
    ),
    base_matches AS (
        SELECT
            p.id_temporada,
            p.id_competicion,
            t.temporada,
            c.competicion
        FROM completed_matches p
        JOIN temporadas t ON p.id_temporada = t.id_temporada
        JOIN competiciones c ON p.id_competicion = c.id_competicion
        GROUP BY p.id_temporada, p.id_competicion
    ),

    lineup_stats AS (
        SELECT
            p.id_temporada,
            p.id_competicion,
            SUM(CASE WHEN al.convocada = 1 THEN 1 ELSE 0 END) as convocatorias,
            SUM(CASE WHEN al.minutos_jugados > 0 THEN 1 ELSE 0 END) as partidos,
            SUM(CASE WHEN al.titular = 1 THEN 1 ELSE 0 END) as titularidades,
            SUM(CASE WHEN al.minutos_jugados > 0 AND al.titular = 0 THEN 1 ELSE 0 END) as suplencias,
            SUM(al.minutos_jugados) as minutes,
            SUM(CASE WHEN al.minuto_entrada IS NOT NULL THEN 1 ELSE 0 END) as cambio_entrada,
            SUM(CASE WHEN al.minuto_salida IS NOT NULL THEN 1 ELSE 0 END) as cambio_salida,
            SUM(CASE WHEN p.goles_rival = 0 AND al.minutos_jugados > 0 THEN 1 ELSE 0 END) as porterias_cero,
            SUM(CASE WHEN al.minutos_jugados > 0 AND p.goles_rm > p.goles_rival THEN 1 ELSE 0 END) as victorias
        FROM alineaciones al
        JOIN completed_matches p ON al.id_partido = p.id_partido
        WHERE al.id_jugadora = ?
        GROUP BY p.id_temporada, p.id_competicion
    ),

    goal_stats AS (
        SELECT
            p.id_temporada,
            p.id_competicion,
            COUNT(g.id_gol) as goles
        FROM goles_y_asistencias g
        JOIN completed_matches p ON g.id_partido = p.id_partido
        WHERE g.goleadora = ?
        GROUP BY p.id_temporada, p.id_competicion
    ),

    assist_stats AS (
        SELECT
            p.id_temporada,
            p.id_competicion,
            COUNT(a.id_gol) as asistencias
        FROM goles_y_asistencias a
        JOIN completed_matches p ON a.id_partido = p.id_partido
        WHERE a.asistente = ?
        GROUP BY p.id_temporada, p.id_competicion
    ),

    card_stats AS (
        SELECT
            p.id_temporada,
            p.id_competicion,
            SUM(CASE WHEN UPPER(t.tipo_tarjeta) = 'AMARILLA' THEN 1 ELSE 0 END) as tarjetas_amarillas,
            SUM(CASE WHEN UPPER(t.tipo_tarjeta) LIKE '%ROJA%' OR UPPER(t.tipo_tarjeta) LIKE '%DOBLE%' OR UPPER(t.tipo_tarjeta) = 'RED' THEN 1 ELSE 0 END) as tarjetas_rojas
        FROM tarjetas t
        JOIN completed_matches p ON t.id_partido = p.id_partido
        WHERE t.id_jugadora = ?
        GROUP BY p.id_temporada, p.id_competicion
    ),

    captain_stats AS (
        SELECT
            p.id_temporada,
            p.id_competicion,
            COUNT(*) as capitanias
        FROM completed_matches p
        WHERE p.capitana = ?
        GROUP BY p.id_temporada, p.id_competicion
    )

    SELECT
        b.temporada,
        b.competicion,
        COALESCE(l.convocatorias, 0) as convocatorias,
        COALESCE(l.partidos, 0) as partidos,
        COALESCE(l.titularidades, 0) as titularidades,
        COALESCE(l.minutes, 0) as minutos,
        COALESCE(l.suplencias, 0) as suplencias,
        COALESCE(l.cambio_entrada, 0) as cambio_entrada,
        COALESCE(l.cambio_salida, 0) as cambio_salida,
        COALESCE(l.victorias, 0) as victorias,
        COALESCE(g.goles, 0) as goles,
        COALESCE(a.asistencias, 0) as asistencias,
        COALESCE(l.porterias_cero, 0) as porterias_cero,
        COALESCE(c.tarjetas_amarillas, 0) as tarjetas_amarillas,
        COALESCE(c.tarjetas_rojas, 0) as tarjetas_rojas,
        COALESCE(cp.capitanias, 0) as capitanias
    FROM base_matches b
    LEFT JOIN lineup_stats l ON b.id_temporada = l.id_temporada AND b.id_competicion = l.id_competicion
    LEFT JOIN goal_stats g ON b.id_temporada = g.id_temporada AND b.id_competicion = g.id_competicion
    LEFT JOIN assist_stats a ON b.id_temporada = a.id_temporada AND b.id_competicion = a.id_competicion
    LEFT JOIN card_stats c ON b.id_temporada = c.id_temporada AND b.id_competicion = c.id_competicion
    LEFT JOIN captain_stats cp ON b.id_temporada = cp.id_temporada AND b.id_competicion = cp.id_competicion
    WHERE
        l.convocatorias > 0 OR g.goles > 0 OR a.asistencias > 0 OR c.tarjetas_amarillas > 0 OR c.tarjetas_rojas > 0 OR cp.capitanias > 0
    ORDER BY b.temporada DESC,
        CASE b.competicion
            WHEN 'Primera Iberdrola' THEN 0
            WHEN 'Liga F' THEN 1
            WHEN 'UWCL' THEN 2
            WHEN 'Copa de la Reina' THEN 3
            WHEN 'Supercopa de España' THEN 4
            WHEN 'Amistoso' THEN 5
            ELSE 99
        END ASC
`;

        const statsResult = await client.execute({
            sql: statsQuery,
            args: [playerId, playerId, playerId, playerId, playerId],
        });

        const estadisticas: any = {};

        statsResult.rows.forEach((row: any) => {
            const temporada = row.temporada;
            if (!estadisticas[temporada]) {
                estadisticas[temporada] = {
                    temporada: temporada,
                    id_temporada: Number(row.id_temporada),
                    competiciones: [],
                    total: {
                        convocatorias: 0,
                        partidos: 0,
                        titularidades: 0,
                        minutos: 0,
                        suplencias: 0,
                        cambio_entrada: 0,
                        cambio_salida: 0,
                        victorias: 0,
                        goles: 0,
                        asistencias: 0,
                        goles_asistencias: 0,
                        porterias_cero: 0,
                        tarjetas_amarillas: 0,
                        tarjetas_rojas: 0,
                        capitanias: 0,
                    },
                    official_total: {
                        convocatorias: 0,
                        partidos: 0,
                        titularidades: 0,
                        minutos: 0,
                        suplencias: 0,
                        cambio_entrada: 0,
                        cambio_salida: 0,
                        victorias: 0,
                        goles: 0,
                        asistencias: 0,
                        goles_asistencias: 0,
                        porterias_cero: 0,
                        tarjetas_amarillas: 0,
                        tarjetas_rojas: 0,
                        capitanias: 0,
                    }
                };
            }

            const officialComps = ["Liga F", "Primera Iberdrola", "UWCL", "Copa de la Reina", "Supercopa de España"];
            const isOfficial = officialComps.includes(row.competicion);

            const stats = {
                competicion: row.competicion,
                convocatorias: Number(row.convocatorias) || 0,
                partidos: Number(row.partidos) || 0,
                titularidades: Number(row.titularidades) || 0,
                minutos: Number(row.minutos) || 0,
                suplencias: Number(row.suplencias) || 0,
                cambio_entrada: Number(row.cambio_entrada) || 0,
                cambio_salida: Number(row.cambio_salida) || 0,
                victorias: Number(row.victorias) || 0,
                goles: Number(row.goles) || 0,
                asistencias: Number(row.asistencias) || 0,
                goles_asistencias:
                    (Number(row.goles) || 0) + (Number(row.asistencias) || 0),
                porterias_cero: isGoalkeeper ? Number(row.porterias_cero) || 0 : 0,
                tarjetas_amarillas: Number(row.tarjetas_amarillas) || 0,
                tarjetas_rojas: Number(row.tarjetas_rojas) || 0,
                capitanias: Number(row.capitanias) || 0,
            };

            estadisticas[temporada].competiciones.push(stats);

            const total = estadisticas[temporada].total;
            total.convocatorias += stats.convocatorias;
            total.partidos += stats.partidos;
            total.titularidades += stats.titularidades;
            total.minutos += stats.minutos;
            total.suplencias += stats.suplencias;
            total.cambio_entrada += stats.cambio_entrada;
            total.cambio_salida += stats.cambio_salida;
            total.victorias += stats.victorias;
            total.goles += stats.goles;
            total.asistencias += stats.asistencias;
            total.goles_asistencias += stats.goles_asistencias;
            total.porterias_cero += stats.porterias_cero;
            total.tarjetas_amarillas += stats.tarjetas_amarillas;
            total.tarjetas_rojas += stats.tarjetas_rojas;
            total.capitanias += stats.capitanias;

            if (isOfficial) {
                const offTotal = estadisticas[temporada].official_total;
                offTotal.convocatorias += stats.convocatorias;
                offTotal.partidos += stats.partidos;
                offTotal.titularidades += stats.titularidades;
                offTotal.minutos += stats.minutos;
                offTotal.suplencias += stats.suplencias;
                offTotal.cambio_entrada += stats.cambio_entrada;
                offTotal.cambio_salida += stats.cambio_salida;
                offTotal.victorias += stats.victorias;
                offTotal.goles += stats.goles;
                offTotal.asistencias += stats.asistencias;
                offTotal.goles_asistencias += stats.goles_asistencias;
                offTotal.porterias_cero += stats.porterias_cero;
                offTotal.tarjetas_amarillas += stats.tarjetas_amarillas;
                offTotal.tarjetas_rojas += stats.tarjetas_rojas;
                offTotal.capitanias += stats.capitanias;
            }
        });

        const estadisticasArray = Object.values(estadisticas);

        const totalYellowRequest = estadisticasArray.reduce((acc: number, s: any) => acc + (Number(s.total.tarjetas_amarillas) || 0), 0);
        const totalRedRequest = estadisticasArray.reduce((acc: number, s: any) => acc + (Number(s.total.tarjetas_rojas) || 0), 0);

        const careerTotal: any = {
            convocatorias: 0,
            partidos: 0,
            titularidades: 0,
            minutos: 0,
            suplencias: 0,
            cambio_entrada: 0,
            cambio_salida: 0,
            victorias: 0,
            goles: 0,
            asistencias: 0,
            goles_asistencias: 0,
            porterias_cero: 0,
            tarjetas_amarillas: 0,
            tarjetas_rojas: 0,
            capitanias: 0,
        };

        const careerOfficialTotal: any = { ...careerTotal };

        estadisticasArray.forEach((season: any) => {
            const total = season.total;
            const official = season.official_total;
            Object.keys(careerTotal).forEach((key) => {
                careerTotal[key] += total[key];
                careerOfficialTotal[key] += official[key];
            });
        });

        return {
            estadisticas: estadisticasArray,
            total_carrera: careerTotal,
            total_carrera_oficial: careerOfficialTotal
        };

    } catch (error) {
        console.error("Error fetching player stats:", error);
        return null;
    }
}

export async function fetchPlayerDebut(playerId: string | number): Promise<{ fecha_debut: string | null; rival: string | null } | null> {
    try {
        const { getPlayersDbClient } = await import('../db/client');
        const client = await getPlayersDbClient();

        if (!client) {
            return null;
        }

        const debutQuery = `
    SELECT
        d.fecha_debut,
        c.nombre as rival
    FROM
        dorsales d
    LEFT JOIN
        clubes c ON d.id_club = c.id_club
    WHERE
        d.id_jugadora = ?
        AND d.fecha_debut IS NOT NULL
    ORDER BY
        d.fecha_debut ASC
    LIMIT 1
`;

        const result = await client.execute({
            sql: debutQuery,
            args: [playerId],
        });

        if (result.rows.length === 0) {
            return null;
        }

        const row = result.rows[0];
        return {
            fecha_debut: cleanApiValue(row.fecha_debut) || null,
            rival: cleanApiValue(row.rival) || null,
        };

    } catch (error) {
        console.error("Error fetching player debut:", error);
        return null;
    }
}

export async function fetchPlayerContract(playerId: string | number): Promise<{ fecha_fin: string | null; valor_mercado: number | null } | null> {
    try {
        const { getPlayersDbClient } = await import('../db/client');
        const client = await getPlayersDbClient();

        if (!client) {
            return null;
        }

        const query = `
    SELECT fecha_fin, valor_mercado
    FROM contratos
    WHERE id_jugadora = ?
    ORDER BY fecha_inicio DESC
    LIMIT 1
`;

        const result = await client.execute({
            sql: query,
            args: [playerId],
        });

        if (result.rows.length === 0) {
            return null;
        }

        const row = result.rows[0];
        return {
            fecha_fin: cleanApiValue(row.fecha_fin) || null,
            valor_mercado: row.valor_mercado != null ? Number(row.valor_mercado) : null,
        };

    } catch (error) {
        console.error("Error fetching player contract:", error);
        return null;
    }
}

export interface PlayerInjury {
    tipo_lesion: string | null;
    zona_cuerpo: string | null;
    fecha_lesion: string | null;
    fecha_alta: string | null;
    partidos_perdidos: number | null;
    activa: boolean;
}

export async function fetchPlayerInjuries(playerId: string | number): Promise<{ injuries: PlayerInjury[]; isInjured: boolean }> {
    try {
        const { getPlayersDbClient } = await import('../db/client');
        const client = await getPlayersDbClient();

        if (!client) {
            return { injuries: [], isInjured: false };
        }

        const result = await client.execute({
            sql: `
    SELECT tipo_lesion, zona_cuerpo, fecha_lesion, fecha_alta, partidos_perdidos
    FROM lesiones
    WHERE id_jugadora = ?
    ORDER BY fecha_lesion DESC
`,
            args: [playerId],
        });

        const todayMadrid = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Europe/Madrid',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).format(new Date());

        const injuries: PlayerInjury[] = result.rows.map((row: any) => {
            const fechaAlta = cleanApiValue(row.fecha_alta) || null;
            const altaDate = fechaAlta ? String(fechaAlta).split('T')[0] : null;
            const activa = !altaDate || altaDate > todayMadrid;
            return {
                tipo_lesion: cleanApiValue(row.tipo_lesion) || null,
                zona_cuerpo: cleanApiValue(row.zona_cuerpo) || null,
                fecha_lesion: cleanApiValue(row.fecha_lesion) || null,
                fecha_alta: fechaAlta,
                partidos_perdidos: row.partidos_perdidos != null ? Number(row.partidos_perdidos) : null,
                activa,
            };
        });

        return { injuries, isInjured: injuries.some((i) => i.activa) };

    } catch (error) {
        console.error("Error fetching player injuries:", error);
        return { injuries: [], isInjured: false };
    }
}

export async function fetchInjuredPlayerIds(): Promise<Set<string>> {
    try {
        const { getPlayersDbClient } = await import('../db/client');
        const client = await getPlayersDbClient();
        if (!client) return new Set();

        const result = await client.execute(`
            SELECT id_jugadora, fecha_alta FROM lesiones
        `);

        const todayMadrid = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Europe/Madrid',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).format(new Date());

        const lesionadas = new Set<string>();
        for (const row of result.rows as any[]) {
            const fechaAlta = cleanApiValue(row.fecha_alta) || null;
            const altaDate = fechaAlta ? String(fechaAlta).split('T')[0] : null;
            if (!altaDate || altaDate > todayMadrid) {
                lesionadas.add(String(row.id_jugadora));
            }
        }
        return lesionadas;
    } catch (error) {
        console.error("Error fetching injured players:", error);
        return new Set();
    }
}

export async function fetchPlayerSocials(playerId: string | number): Promise<{ instagram: string | null; x: string | null; tiktok: string | null } | null> {
    try {
        const { getPlayersDbClient } = await import('../db/client');
        const client = await getPlayersDbClient();

        if (!client) {
            return null;
        }

        const result = await client.execute({
            sql: `SELECT url_instagram, url_x, url_tiktok FROM redes_sociales WHERE id_jugadora = ? LIMIT 1`,
            args: [playerId],
        });

        if (result.rows.length === 0) {
            return null;
        }

        const row = result.rows[0];
        const clean = (v: any): string | null => {
            const value = cleanApiValue(v);
            if (typeof value !== 'string') return null;
            const trimmed = value.trim();
            return trimmed ? trimmed : null;
        };

        return {
            instagram: clean(row.url_instagram),
            x: clean(row.url_x),
            tiktok: clean(row.url_tiktok),
        };

    } catch (error) {
        console.error("Error fetching player socials:", error);
        return null;
    }
}

export async function fetchPlayerTrajectory(playerId: string | number): Promise<any[]> {
    try {
        const { getPlayersDbClient } = await import('../db/client');
        const client = await getPlayersDbClient();

        if (!client) {
            return [];
        }

        const query = `
    SELECT
        club,
        año_inicio,
        año_fin
    FROM
        trayectoria_jugadoras
    WHERE
        id_jugadora = ?
    ORDER BY
        año_inicio DESC
`;

        const result = await client.execute({
            sql: query,
            args: [playerId],
        });

        if (result.rows.length === 0) {
            return [];
        }

        return result.rows.map((row: any) => ({
            club: cleanApiValue(row.club),
            anio_inicio: cleanApiValue(row.año_inicio),
            anio_fin: cleanApiValue(row.año_fin),
        }));

    } catch (error) {
        console.error("Error fetching player trajectory:", error);
        return [];
    }
}

export const fetchPlayersDirectly = cachear('players:all', TTL.medio, fetchPlayersDirectlyUncached, { tags: ['players', 'statistics'] });

export interface SeasonPlayerTotals {
    partidos: number;
    titularidades: number;
    porterias_cero: number;
    goles: number;
    asistencias: number;
}

async function fetchSeasonPlayerTotalsUncached(season: string): Promise<Record<string, SeasonPlayerTotals>> {
    try {
        const { getPlayersDbClient } = await import('../db/client');
        const client = await getPlayersDbClient();
        if (!client) return {};
        const result = await client.execute({
            sql: `
                WITH season_matches AS (
                    SELECT p.id_partido, p.goles_rival
                    FROM partidos p
                    JOIN temporadas t ON t.id_temporada = p.id_temporada
                    JOIN competiciones c ON c.id_competicion = p.id_competicion
                    WHERE t.temporada = ?
                      AND c.competicion IN ('Liga F', 'Primera Iberdrola', 'UWCL', 'Copa de la Reina', 'Supercopa de España')
                      AND p.goles_rm IS NOT NULL AND TRIM(CAST(p.goles_rm AS TEXT)) != ''
                      AND p.goles_rival IS NOT NULL AND TRIM(CAST(p.goles_rival AS TEXT)) != ''
                      AND date(p.fecha) <= date('now')
                ),
                events AS (
                    SELECT a.id_jugadora,
                           CASE WHEN a.minutos_jugados > 0 THEN 1 ELSE 0 END AS partidos,
                           CASE WHEN a.titular = 1 THEN 1 ELSE 0 END AS titularidades,
                           CASE WHEN a.minutos_jugados > 0 AND m.goles_rival = 0 THEN 1 ELSE 0 END AS porterias_cero,
                           0 AS goles, 0 AS asistencias
                    FROM alineaciones a JOIN season_matches m ON m.id_partido = a.id_partido
                    UNION ALL
                    SELECT g.goleadora, 0, 0, 0, 1, 0
                    FROM goles_y_asistencias g JOIN season_matches m ON m.id_partido = g.id_partido
                    WHERE g.goleadora IS NOT NULL
                    UNION ALL
                    SELECT g.asistente, 0, 0, 0, 0, 1
                    FROM goles_y_asistencias g JOIN season_matches m ON m.id_partido = g.id_partido
                    WHERE g.asistente IS NOT NULL
                )
                SELECT id_jugadora, SUM(partidos) AS partidos, SUM(titularidades) AS titularidades,
                       SUM(porterias_cero) AS porterias_cero, SUM(goles) AS goles, SUM(asistencias) AS asistencias
                FROM events
                GROUP BY id_jugadora
            `,
            args: [season],
        });
        return Object.fromEntries(result.rows.map((row: any) => [String(row.id_jugadora), {
            partidos: Number(row.partidos) || 0,
            titularidades: Number(row.titularidades) || 0,
            porterias_cero: Number(row.porterias_cero) || 0,
            goles: Number(row.goles) || 0,
            asistencias: Number(row.asistencias) || 0,
        }]));
    } catch (error) {
        console.error("Error al obtener los totales de la temporada:", error);
        return {};
    }
}

export const fetchSeasonPlayerTotals = (season: string) =>
    cached(`players:season-totals:${season}`, TTL.medio, () => fetchSeasonPlayerTotalsUncached(season), { tags: ['players', 'statistics'], remote: false, memoryTtlMs: 0 });

export function isFirstTeamInSeason(player: any, season: string): boolean {
    const info = player?.season_info?.[season];
    if (!info) return false;
    if (info.dorsal === null) return info.id_categoria === 4;
    return Number(info.dorsal) >= 1 && Number(info.dorsal) <= 24;
}

export function firstTeamSeasons(players: any[]): string[] {
    const seasons = new Set<string>();
    for (const player of players) {
        for (const season of Object.keys(player?.season_info ?? {})) {
            if (isFirstTeamInSeason(player, season)) seasons.add(season);
        }
    }
    return [...seasons].sort().reverse();
}

export async function fetchGoalkeeperMinutes(): Promise<Array<{ id_partido: number; id_jugadora: number; minutos: number }>> {
    try {
        const { getPlayersDbClient } = await import('../db/client');
        const client = await getPlayersDbClient();
        if (!client) return [];
        const result = await client.execute(`
            SELECT a.id_partido, a.id_jugadora, COALESCE(a.minutos_jugados, 0) AS minutos
            FROM alineaciones a
            JOIN jugadoras j ON j.id_jugadora = a.id_jugadora
            WHERE LOWER(j.posicion) LIKE '%portera%' AND COALESCE(a.minutos_jugados, 0) > 0
        `);
        return result.rows.map((row: any) => ({
            id_partido: Number(row.id_partido),
            id_jugadora: Number(row.id_jugadora),
            minutos: Number(row.minutos) || 0,
        }));
    } catch (error) {
        console.error("Error al obtener los minutos de las porteras:", error);
        return [];
    }
}

export async function fetchPlayerMatchStats(playerId: string | number): Promise<any[]> {
    try {
        const { getPlayersDbClient } = await import('../db/client');
        const client = await getPlayersDbClient();
        if (!client) return [];
        const result = await client.execute({
            sql: `
                SELECT a.id_partido, a.titular, COALESCE(a.minutos_jugados, 0) AS minutos,
                       ej.valoracion, ej.tiros_totales, ej.tiros_puerta, ej.toques, ej.toques_area_rival,
                       ej.regates_totales, ej.regates_completados, ej.perdidas, ej.fueras_juego,
                       ej.pases_totales, ej.pases_completados, ej.pases_clave,
                       ej.pases_ultimo_tercio_totales, ej.pases_ultimo_tercio_completados,
                       ej.pases_largo_totales, ej.pases_largo_completados, ej.centros_totales, ej.centros_completados,
                       ej.entradas, ej.bloqueos, ej.despejes, ej.intercepciones, ej.recuperaciones, ej.regateada,
                       ej.duelos_suelo_totales, ej.duelos_suelo_ganados, ej.duelos_aereos_totales, ej.duelos_aereos_ganados,
                       ej.faltas_recibidas, ej.faltas_cometidas,
                       (SELECT COUNT(*) FROM tarjetas t WHERE t.id_partido = a.id_partido AND t.id_jugadora = a.id_jugadora AND t.tipo_tarjeta = 'Amarilla') AS amarillas,
                       (SELECT COUNT(*) FROM tarjetas t WHERE t.id_partido = a.id_partido AND t.id_jugadora = a.id_jugadora AND t.tipo_tarjeta IN ('Roja Directa', 'Doble Amarilla')) AS rojas
                FROM alineaciones a
                LEFT JOIN estadisticas_jugadoras ej ON ej.id_partido = a.id_partido AND ej.id_jugadora = a.id_jugadora
                WHERE a.id_jugadora = ? AND (a.titular = 1 OR COALESCE(a.minutos_jugados, 0) > 0)
            `,
            args: [playerId],
        });
        return result.rows.map((row: any) => {
            const out: Record<string, number | boolean | null> = {};
            for (const [key, value] of Object.entries(row)) {
                if (/^\d+$/.test(key)) continue;
                out[key] = value == null ? null : Number(value);
            }
            out.titular = Number(row.titular) === 1;
            return out;
        });
    } catch (error) {
        console.error("Error al obtener las estadísticas por partido de la jugadora:", error);
        return [];
    }
}
