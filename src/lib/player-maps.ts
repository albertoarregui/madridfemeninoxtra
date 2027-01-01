import type { MapasCompeticion, TipoMapa } from "../utils/mapas-jugadora";

export type VistaMapa = "calor" | "progresivos" | "clave" | "conducciones" | "regates" | "defensa";
export type DatosMapa = Partial<Record<TipoMapa, number[][]>>;

export const PASE = { completado: 1, clave: 2, progresivo: 4, centro: 8 } as const;
export const CONDUCCION = { progresiva: 1, perdida: 2 } as const;
const VISTAS: Array<{ value: VistaMapa; label: string; tipo: TipoMapa }> = [
    { value: "calor", label: "Mapa de calor", tipo: "toques" },
    { value: "progresivos", label: "Pases progresivos", tipo: "pases" },
    { value: "clave", label: "Pases clave", tipo: "pases" },
    { value: "conducciones", label: "Conducciones", tipo: "conducciones" },
    { value: "regates", label: "Regates", tipo: "regates" },
    { value: "defensa", label: "Defensa", tipo: "defensa" },
];

/** Campo de 105 x 68 atacando hacia la derecha; en los datos, la banda izquierda es y = 100. */
export const puntoCampo = (x: number, y: number, escala = 1): [number, number] => [
    Math.min(105, Math.max(0, (x / escala) * 1.05)),
    Math.min(68, Math.max(0, 68 - (y / escala) * 0.68)),
];

export function unirMapas(mapas: MapasCompeticion[], competicion: string): DatosMapa {
    const out: DatosMapa = {};
    for (const mapa of mapas) {
        if (competicion && mapa.competicion !== competicion) continue;
        for (const [tipo, puntos] of Object.entries(mapa.datos) as Array<[TipoMapa, number[][]]>) out[tipo] = [...(out[tipo] ?? []), ...puntos];
    }
    return out;
}

const filtrar = (vista: VistaMapa, datos: DatosMapa): number[][] => {
    if (vista === "progresivos") return (datos.pases ?? []).filter((p) => p[4] & PASE.progresivo);
    if (vista === "clave") return (datos.pases ?? []).filter((p) => p[4] & PASE.clave);
    return datos[VISTAS.find((v) => v.value === vista)!.tipo] ?? [];
};

export const vistasDisponibles = (datos: DatosMapa) => VISTAS.filter((v) => filtrar(v.value, datos).length > 0);

const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString("es-ES")} ${n === 1 ? uno : varios}`;
const pct = (a: number, b: number) => `${Math.round((a / b) * 100)} %`;

export function resumenMapa(vista: VistaMapa, datos: DatosMapa): string {
    const puntos = filtrar(vista, datos);
    const n = puntos.length;
    switch (vista) {
        case "calor": return plural(n, "acción", "acciones");
        case "progresivos": {
            const pases = datos.pases ?? [];
            return `${plural(n, "pase progresivo", "pases progresivos")} de ${plural(pases.length, "pase", "pases")} (${pct(n, pases.length)})`;
        }
        case "clave": return plural(n, "pase que acabó en tiro", "pases que acabaron en tiro");
        case "conducciones": return `${plural(n, "conducción", "conducciones")}, ${plural(puntos.filter((p) => p[4] & CONDUCCION.progresiva).length, "progresiva", "progresivas")}`;
        case "regates": {
            const ok = puntos.filter((p) => p[2] === 1).length;
            return `${ok} de ${plural(n, "regate completado", "regates completados")} (${pct(ok, n)})`;
        }
        case "defensa": {
            const c = [0, 1, 2, 3].map((t) => puntos.filter((p) => p[2] === t).length);
            return [[c[0], "recuperación", "recuperaciones"], [c[1], "entrada", "entradas"], [c[2], "intercepción", "intercepciones"], [c[3], "despeje", "despejes"]]
                .filter(([v]) => Number(v) > 0).map(([v, a, b]) => plural(Number(v), String(a), String(b))).join(" · ");
        }
    }
}

const f = (v: number) => v.toFixed(1);
const flecha = (p: number[], clase: string, punta = true) => {
    const [x1, y1] = puntoCampo(p[0], p[1], 10), [x2, y2] = puntoCampo(p[2], p[3], 10);
    return `<line class="mv ${clase}" x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}"/>${punta ? `<circle class="mv-end ${clase}" cx="${f(x2)}" cy="${f(y2)}" r="0.75"/>` : ""}`;
};
const marca = (forma: number, cx: number, cy: number, clase: string) => {
    if (forma === 1) return `<rect class="dot ${clase}" x="${f(cx - 0.95)}" y="${f(cy - 0.95)}" width="1.9" height="1.9"/>`;
    if (forma === 2) return `<path class="dot ${clase}" d="M ${f(cx)} ${f(cy - 1.3)} L ${f(cx + 1.25)} ${f(cy + 0.9)} L ${f(cx - 1.25)} ${f(cy + 0.9)} Z"/>`;
    return `<circle class="dot ${clase}" cx="${f(cx)}" cy="${f(cy)}" r="1.1"/>`;
};
const DEFENSA = [
    { label: "Recuperación", forma: 0, clase: "" }, { label: "Entrada", forma: 1, clase: "is-blue" },
    { label: "Intercepción", forma: 2, clase: "is-ink" }, { label: "Despeje", forma: 0, clase: "is-ink is-hollow" },
];

export function capaMapa(vista: VistaMapa, datos: DatosMapa): string {
    const puntos = filtrar(vista, datos);
    if (vista === "calor") return "";
    if (vista === "progresivos" || vista === "clave") return puntos.map((p) => flecha(p, "is-ok")).join("");
    if (vista === "conducciones") {
        const resto = puntos.filter((p) => !(p[4] & CONDUCCION.progresiva));
        return resto.map((p) => flecha(p, "is-soft", false)).join("") + puntos.filter((p) => p[4] & CONDUCCION.progresiva).map((p) => flecha(p, "is-ok")).join("");
    }
    return puntos.map((p) => {
        const [cx, cy] = puntoCampo(p[0], p[1], 10);
        if (vista === "regates") return marca(0, cx, cy, p[2] ? "" : "is-hollow");
        const d = DEFENSA[p[2]] ?? DEFENSA[0];
        return marca(d.forma, cx, cy, d.clase);
    }).join("");
}

function leyenda(vista: VistaMapa): string {
    const item = (svg: string, texto: string) => `<span><svg class="hm-svg" viewBox="-1.6 -1.6 3.2 3.2" style="position:static" aria-hidden="true">${svg}</svg>${texto}</span>`;
    const punto = (clase: string) => `<circle class="mv-end ${clase}" r="1.1"/>`;
    if (vista === "calor") return '<span>Menos</span><i class="hm-ramp"></i><span>Más</span>';
    if (vista === "progresivos" || vista === "clave") return item(punto("is-ok"), "El punto marca dónde llega el pase");
    if (vista === "conducciones") return item(punto("is-ok"), "Progresiva") + item('<circle class="mv-end" r="1.1" style="opacity:.3"/>', "Resto");
    if (vista === "regates") return item(marca(0, 0, 0, ""), "Completado") + item(marca(0, 0, 0, "is-hollow"), "Fallado");
    return DEFENSA.map((d) => item(marca(d.forma, 0, 0, d.clase), d.label)).join("");
}

/** Densidad suavizada (gaussiana separable) en una rejilla de GW x GH. */
export function densidad(puntos: number[][], GW = 210, GH = 136, sigma = 7.5): Float32Array {
    const base = new Float32Array(GW * GH);
    for (const [x, y] of puntos) {
        const [cx, cy] = puntoCampo(x, y);
        const i = Math.min(GW - 1, Math.floor((cx / 105) * GW)), j = Math.min(GH - 1, Math.floor((cy / 68) * GH));
        base[j * GW + i] += 1;
    }
    const radio = Math.ceil(sigma * 3);
    const nucleo = Array.from({ length: radio * 2 + 1 }, (_, k) => Math.exp(-((k - radio) ** 2) / (2 * sigma * sigma)));
    const pasar = (src: Float32Array, horizontal: boolean) => {
        const out = new Float32Array(GW * GH);
        for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
            const v = src[j * GW + i];
            if (v === 0) continue;
            for (let k = -radio; k <= radio; k++) {
                const a = horizontal ? i + k : i, b = horizontal ? j : j + k;
                if (a >= 0 && a < GW && b >= 0 && b < GH) out[b * GW + a] += v * nucleo[k + radio];
            }
        }
        return out;
    };
    return pasar(pasar(base, true), false);
}

const OSCURO = [[0.0, 138, 90, 20, 0], [0.12, 138, 90, 20, 0.28], [0.4, 176, 124, 36, 0.62], [0.7, 212, 168, 67, 0.86], [1, 255, 240, 184, 0.96]];
const CLARO = [[0.0, 224, 182, 80, 0], [0.12, 224, 182, 80, 0.35], [0.4, 212, 156, 46, 0.68], [0.7, 185, 122, 18, 0.86], [1, 107, 58, 0, 0.95]];
function color(t: number, rampa: number[][]): [number, number, number, number] {
    let k = 1;
    while (k < rampa.length - 1 && t > rampa[k][0]) k++;
    const a = rampa[k - 1], b = rampa[k], u = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
    const m = (i: number) => a[i] + (b[i] - a[i]) * u;
    return [m(1), m(2), m(3), m(4) * 255];
}

function pintarCalor(canvas: HTMLCanvasElement, puntos: number[][]) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (puntos.length === 0) return;
    const GW = 210, GH = 136;
    const d = densidad(puntos, GW, GH);
    const orden = Float32Array.from(d).sort();
    const max = orden[Math.floor(orden.length * 0.999)] || orden[orden.length - 1] || 1;
    const rampa = document.documentElement.dataset.theme === "light" ? CLARO : OSCURO;
    const tmp = document.createElement("canvas");
    tmp.width = GW; tmp.height = GH;
    const tctx = tmp.getContext("2d")!;
    const img = tctx.createImageData(GW, GH);
    d.forEach((v, i) => img.data.set(color(Math.min(1, v / max), rampa), i * 4));
    tctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(tmp, 0, 0, canvas.width, canvas.height);
}

function montar(root: HTMLElement) {
    const fuente = root.querySelector("[data-maps-data]");
    const canvas = root.querySelector<HTMLCanvasElement>("[data-maps-canvas]");
    const capa = root.querySelector<SVGGElement>("[data-maps-layer]");
    const controles = root.querySelector<HTMLElement>("[data-maps-controls]");
    const info = root.querySelector<HTMLElement>("[data-maps-info]");
    const leyendaBox = root.querySelector<HTMLElement>("[data-maps-legend]");
    if (!fuente || !canvas || !capa || !controles || !info || !leyendaBox) return;
    const mapas: MapasCompeticion[] = JSON.parse(fuente.textContent || "[]");
    const estado = { competicion: "", vista: "calor" as VistaMapa };

    const botones = (etiqueta: string, opciones: Array<[string, string]>, valor: string, alCambiar: (v: string) => void) => {
        const box = document.createElement("div");
        box.className = "pt-pills";
        box.setAttribute("role", "group");
        box.setAttribute("aria-label", etiqueta);
        opciones.forEach(([v, texto]) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = `pt-pill${v === valor ? " is-active" : ""}`;
            b.setAttribute("aria-pressed", String(v === valor));
            b.textContent = texto;
            b.addEventListener("click", () => alCambiar(v));
            box.append(b);
        });
        return box;
    };

    const pintar = () => {
        const datos = unirMapas(mapas, estado.competicion);
        const vistas = vistasDisponibles(datos);
        if (!vistas.some((v) => v.value === estado.vista)) estado.vista = vistas[0]?.value ?? "calor";
        controles.replaceChildren(
            ...(vistas.length > 1 ? [botones("Tipo de mapa", vistas.map((v) => [v.value, v.label]), estado.vista, (v) => { estado.vista = v as VistaMapa; pintar(); })] : []),
            ...(mapas.length > 1 ? [botones("Competición del mapa", [["", "Todas"], ...mapas.map((m) => [m.competicion, m.competicion] as [string, string])], estado.competicion, (v) => { estado.competicion = v; pintar(); })] : []),
        );
        const partidos = mapas.filter((m) => !estado.competicion || m.competicion === estado.competicion).reduce((a, m) => a + m.partidos, 0);
        info.textContent = `${resumenMapa(estado.vista, datos)}${partidos ? ` en ${plural(partidos, "partido", "partidos")}` : ""}`;
        pintarCalor(canvas, estado.vista === "calor" ? datos.toques ?? [] : []);
        capa.innerHTML = capaMapa(estado.vista, datos);
        leyendaBox.innerHTML = leyenda(estado.vista);
    };
    pintar();
    new MutationObserver(pintar).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
}

export function initPlayerMaps() {
    document.querySelectorAll<HTMLElement>("[data-player-maps]").forEach((root) => {
        if (root.dataset.mapsReady === "true") return;
        root.dataset.mapsReady = "true";
        montar(root);
    });
}
