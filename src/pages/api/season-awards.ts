import type { APIRoute } from 'astro';
import { getSeasonAwardsDbClient } from '../../db/client';
import { EDITION, phaseAt, voteRows } from '../../lib/premios';

const json = (body: unknown, status: number) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export const POST: APIRoute = async ({ request, locals }) => {
    if (phaseAt(Date.now()) !== 'open') return json({ error: 'La votación no está abierta.' }, 403);

    const userId = typeof locals?.auth === 'function' ? locals.auth()?.userId : null;
    if (!userId) return json({ error: 'Debes iniciar sesión para votar.' }, 401);

    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return json({ error: 'Los votos no se han recibido bien.' }, 400);
    }

    try {
        const rows = voteRows(body);
        if (!rows) return json({ error: 'Hay algún voto que no es válido.' }, 400);
        if (rows.length === 0) return json({ error: 'No hay votos que guardar.' }, 400);

        const client = await getSeasonAwardsDbClient();
        if (!client) return json({ error: 'No se pudo conectar a la base de datos.' }, 500);

        await client.batch([
            { sql: 'DELETE FROM votes WHERE user_id = ? AND category_id LIKE ?', args: [userId, `%-${EDITION.year}`] },
            ...rows.map(({ category_id, candidate_id }) => ({
                sql: 'INSERT INTO votes (user_id, category_id, candidate_id) VALUES (?, ?, ?)',
                args: [userId, category_id, candidate_id],
            })),
        ], 'write');
        return json({ ok: true }, 201);
    } catch (error) {
        console.error('[season-awards] Error al guardar el voto:', error);
        return json({ error: 'Error al guardar el voto.' }, 500);
    }
};
