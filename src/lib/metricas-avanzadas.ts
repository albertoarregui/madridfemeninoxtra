export type FormatoMetrica = "n" | "d" | "pct" | "m" | "km" | "kmh" | "nota";
export type ValorMetrica = { total: number | null; por90: number | null; minutos: number };
export type BloqueMetricas = { temporada: string; competicion: string; minutos: number; valores: Record<string, ValorMetrica> };
export type MetricaDef = { key: string; label: string; formato?: FormatoMetrica; ayuda?: string };
export type GrupoMetricas = { titulo: string; metricas: MetricaDef[] };

const d = (key: string, label: string, formato: FormatoMetrica = "n", ayuda?: string): MetricaDef => ({ key, label, formato, ayuda });

export const GRUPOS_METRICAS: GrupoMetricas[] = [
    { titulo: "Ataque", metricas: [
        d("xg", "Goles esperados (xG)", "d"), d("xg_sin_penaltis", "xG sin penaltis", "d"),
        d("xgot", "xG a puerta (xGOT)", "d"), d("goles_menos_xg", "Goles menos xG", "d", "Positivo: marca más de lo esperado. Negativo: marca menos."),
        d("toques_area_rival", "Toques en el área rival"), d("ocasiones_claras_falladas", "Ocasiones claras falladas"),
        d("tiros_al_palo", "Tiros al palo"), d("penaltis_provocados", "Penaltis provocados"),
    ] },
    { titulo: "Creación", metricas: [
        d("xa", "Asistencias esperadas (xA)", "d"), d("asistencias_no_convertidas", "xG de sus pases menos asistencias", "d", "xG de las ocasiones que crea menos sus asistencias. Sin penaltis."),
        d("ocasiones_claras_creadas", "Ocasiones claras creadas"), d("ocasiones_buenas_falladas_por_companeras", "Buenas ocasiones creadas y falladas"),
        d("tiros_generados", "Tiros generados"), d("pases_progresivos", "Pases progresivos"), d("pases_al_area", "Pases al área"),
        d("pases_ultimo_tercio_completados", "Pases al último tercio"), d("entradas_ultimo_tercio", "Entradas al último tercio"),
    ] },
    { titulo: "Conducciones", metricas: [
        d("conducciones", "Conducciones"), d("distancia_conducciones_m", "Distancia conduciendo", "m"),
        d("conducciones_progresivas", "Conducciones progresivas", "n", "Acercan el balón 10 m a portería (20 m desde su propio tercio) o lo meten en el área."),
        d("distancia_conducciones_progresivas_m", "Distancia en progresivas", "m"), d("conducciones_al_area", "Conducciones al área"),
        d("conducciones_con_tiro_o_pase_clave", "Acaban en tiro o pase clave"), d("conduccion_media_m", "Conducción media", "m"),
        d("conduccion_mas_larga_m", "Conducción más larga", "m"), d("progresion_m", "Progresión con balón", "m"),
    ] },
    { titulo: "Conducción y regate con peligro", metricas: [
        d("nota_conduccion", "Nota de conducción", "nota", "De 0 a 100, comparada con jugadoras de su posición."),
        d("conducciones_productivas", "Conducciones productivas", "n", "Con tiro, entrada en el área o falta recibida en los 10 segundos siguientes."), d("conducciones_productivas_pct", "% productivas", "pct"),
        d("conducciones_sin_fruto", "Conducciones sin fruto"), d("conducciones_sin_fruto_pct", "% sin fruto", "pct"), d("conducciones_con_perdida", "Conducciones con pérdida"),
        d("regates_productivos", "Regates productivos", "n", "Ganados con tiro, entrada en el área o falta recibida en los 10 segundos siguientes."), d("regates_productivos_pct", "% regates productivos", "pct"),
        d("regates_sin_fruto", "Regates sin fruto"), d("regates_sin_fruto_pct", "% regates sin fruto", "pct"),
    ] },
    { titulo: "Pase y pérdidas", metricas: [
        d("pases_progresivos_pct", "% pases progresivos", "pct"), d("pases_sobre_esperado", "Pases sobre lo esperado", "d", "Pases completados menos los que completaría una jugadora media con los mismos pases."),
        d("pases_sobre_esperado_100", "Sobre lo esperado cada 100", "d"), d("pases_horizontales_o_atras", "Pases horizontales o atrás"),
        d("pases_horizontales_o_atras_pct", "% horizontales o atrás", "pct"), d("pases_atras", "Pases hacia atrás"),
        d("balones_robados_por_rival", "Veces que le quitan el balón"), d("perdidas_que_acaban_en_tiro_rival", "Pérdidas con tiro rival"), d("perdidas_que_acaban_en_gol_rival", "Pérdidas con gol rival"),
    ] },
    { titulo: "Defensa", metricas: [
        d("acciones_defensivas", "Acciones defensivas"), d("recuperaciones_tercio_defensivo", "Recuperaciones en su tercio"),
        d("despejes_de_cabeza", "Despejes de cabeza"), d("robos_que_acaban_en_tiro", "Robos que acaban en tiro"), d("robos_que_acaban_en_gol", "Robos que acaban en gol"),
        d("entradas_ultima_jugadora", "Entradas como última jugadora"), d("despejes_bajo_palos", "Despejes bajo palos"),
        d("errores_en_tiro", "Errores con tiro rival"), d("errores_en_gol", "Errores con gol rival"),
    ] },
    { titulo: "Goles según el marcador", metricas: [
        d("goles_decisivos", "Goles decisivos", "n", "Empatan o ponen por delante al equipo."), d("goles_decisivos_pct", "% decisivos", "pct"),
        d("goles_que_adelantan", "Ponen por delante"), d("goles_que_empatan", "Empatan"), d("puntos_ganados_con_goles", "Puntos ganados con sus goles"),
        d("asistencias_decisivas", "Asistencias decisivas"), d("goles_vs_equipos_top", "Contra equipos de arriba"), d("goles_vs_equipos_abajo", "Contra equipos de abajo"),
        d("goles_sin_influencia", "Con el partido resuelto"), d("goles_sin_influencia_pct", "% con el partido resuelto", "pct"),
    ] },
    { titulo: "Partidos grandes", metricas: [
        d("nota_partidos_grandes", "Nota contra equipos de arriba", "nota", "De 0 a 100, contra el tercio superior de la liga y comparada con su posición."),
        d("nota_resto_partidos", "Nota contra el resto", "nota"), d("diferencia_partidos_grandes", "Diferencia", "d"),
    ] },
    { titulo: "Físico", metricas: [
        d("distancia_km", "Distancia por 90'", "km"), d("sprints", "Sprints por 90'", "d"), d("velocidad_maxima_kmh", "Velocidad máxima", "kmh"),
    ] },
    { titulo: "Portería", metricas: [
        d("goles_evitados", "Goles evitados", "d", "xG a puerta recibido menos goles encajados."), d("xgot_recibido", "xG a puerta recibido", "d"),
        d("paradas_dentro_area", "Paradas desde dentro del área"),
        d("balones_aereos_atrapados", "Balones aéreos atrapados"), d("despejes_de_punos", "Despejes de puños"), d("salidas_portera", "Salidas"),
    ] },
];

const FISICO_90 = new Set(["distancia_km", "sprints"]);
export const MINUTOS_MINIMOS_POR90 = 90;

const numero = (valor: number, decimales: number) =>
    valor.toLocaleString("es-ES", { minimumFractionDigits: decimales, maximumFractionDigits: decimales });

/** Los datos físicos llegan con mediciones defectuosas: se descartan las poco creíbles. */
export function fisicoFiable(valores: Record<string, ValorMetrica>, key: string): boolean {
    if (key === "velocidad_maxima_kmh") return (valores[key]?.total ?? 0) > 0 && (valores[key]?.total ?? 0) <= 34;
    const km = valores.distancia_km;
    return Boolean(km && km.minutos >= MINUTOS_MINIMOS_POR90 && (km.por90 ?? 0) >= 7 && (km.por90 ?? 0) <= 13.5);
}

export function textoMetrica(def: MetricaDef, valores: Record<string, ValorMetrica>, por90: boolean): string | null {
    const valor = valores[def.key];
    if (!valor) return null;
    const esFisico = FISICO_90.has(def.key) || def.key === "velocidad_maxima_kmh";
    if (esFisico && !fisicoFiable(valores, def.key)) return null;
    const usar90 = FISICO_90.has(def.key) || (valor.por90 != null && (por90 || valor.total == null));
    const dato = usar90 ? valor.por90 : valor.total;
    if (dato == null) return null;
    const parcial = usar90 && !por90 && !FISICO_90.has(def.key) ? " /90" : "";
    switch (def.formato) {
        case "pct": return `${numero(dato, 1)} %`;
        case "m": return `${numero(dato, usar90 || dato < 100 ? 1 : 0)} m${parcial}`;
        case "km": return `${numero(dato, 2)} km`;
        case "kmh": return `${numero(dato, 1)} km/h`;
        case "nota": return numero(dato, 1);
        case "d": return `${numero(dato, 2)}${parcial}`;
        default: return `${numero(dato, usar90 ? 2 : 0)}${parcial}`;
    }
}

export function gruposVisibles(bloque: BloqueMetricas, por90: boolean) {
    return GRUPOS_METRICAS
        .map((grupo) => ({
            titulo: grupo.titulo,
            filas: grupo.metricas.flatMap((def) => {
                const texto = textoMetrica(def, bloque.valores, por90);
                return texto == null ? [] : [{ label: def.label, ayuda: def.ayuda, texto }];
            }),
        }))
        .filter((grupo) => grupo.filas.length > 0);
}
