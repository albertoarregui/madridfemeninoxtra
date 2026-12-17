import { slugify } from "./players";

export interface AwardData {
    id_premio: number;
    id_jugadora: number;
    nombre: string;
    slug: string;
    tipo: string;
    titulo: string;
    fecha: string;
    temporada?: string;
    mes?: string;
    foto_url?: string | null;
    competicion?: string;
    cantidad?: number;
}

export async function fetchPlayerAwards({ includeMatchAwards = false } = {}): Promise<AwardData[]> {
    try {
        const { getPlayersDbClient } = await import('../db/client');
        const client = await getPlayersDbClient();

        if (!client) {
            return [];
        }

        const query = `
            SELECT
                p.id_premio,
                p.id_jugadora,
                j.nombre,
                p.tipo,
                p.titulo,
                p.fecha,
                p.foto_url
            FROM mvp p
            JOIN jugadoras j ON p.id_jugadora = j.id_jugadora
            ORDER BY
                substr(p.fecha, 7, 4) DESC,
                substr(p.fecha, 4, 2) DESC,
                substr(p.fecha, 1, 2) DESC
        `;

        const result = await client.execute(query);

        const parsedAwards = result.rows.map((row: any) => {

            const parts = row.fecha.split('/');
            let date: Date;
            if (parts.length === 3) {
                date = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
            } else {
                date = new Date(row.fecha);
            }

            const año = date.getFullYear();
            const mes = date.toLocaleDateString('es-ES', { month: 'long' });

            const mesNumero = date.getMonth() + 1;
            // Mismo formato que la tabla temporadas ("2024/25") para que case con el selector
            const inicio = mesNumero >= 8 ? año : año - 1;
            const temporada = `${inicio}/${String(inicio + 1).slice(-2)}`;

            return {
                id_premio: row.id_premio,
                id_jugadora: row.id_jugadora,
                nombre: row.nombre,
                slug: slugify(row.nombre),
                tipo: row.tipo,
                titulo: row.titulo,
                fecha: row.fecha,
                temporada: temporada,
                mes: mes,
                foto_url: row.foto_url,
                _timestamp: date.getTime()
            };
        });

        const sortedAwards = parsedAwards.sort((a, b) => b._timestamp - a._timestamp);
        if (!includeMatchAwards) return sortedAwards;

        try {
            const matchAwards = await client.execute(`
            SELECT j.id_jugadora,j.nombre,t.temporada,c.competicion,COUNT(*) AS cantidad
            FROM partidos p
            JOIN jugadoras j ON j.id_jugadora = p.mvp
            JOIN temporadas t ON t.id_temporada = p.id_temporada
            JOIN competiciones c ON c.id_competicion = p.id_competicion
            WHERE p.goles_rm IS NOT NULL AND p.goles_rival IS NOT NULL
            GROUP BY j.id_jugadora, j.nombre, t.temporada, c.competicion
            `);

            return [...sortedAwards, ...matchAwards.rows.map((row): AwardData => ({
                id_premio: -Number(row.id_jugadora),
                id_jugadora: Number(row.id_jugadora),
                nombre: String(row.nombre),
                slug: slugify(String(row.nombre)),
                tipo: "MVP_PARTIDO",
                titulo: "Jugadora del partido",
                fecha: "",
                temporada: String(row.temporada),
                competicion: String(row.competicion),
                cantidad: Number(row.cantidad),
            }))];
        } catch (error) {
            console.error("Error fetching match awards:", error);
            return sortedAwards;
        }

    } catch (error) {
        console.error("Error fetching player awards:", error);
        return [];
    }
}

