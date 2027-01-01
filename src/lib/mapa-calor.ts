/** Campo de 105 x 68 atacando hacia la derecha; en los datos, la banda izquierda es y = 100. */
export const puntoCampo = (x: number, y: number): [number, number] => [
    Math.min(105, Math.max(0, x * 1.05)),
    Math.min(68, Math.max(0, 68 - y * 0.68)),
];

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

export function initMapasCalor() {
    document.querySelectorAll<HTMLCanvasElement>("canvas[data-mapa-calor]").forEach((canvas) => {
        if (canvas.dataset.listo === "true") return;
        canvas.dataset.listo = "true";
        const puntos: number[][] = JSON.parse(canvas.dataset.mapaCalor || "[]");
        pintarCalor(canvas, puntos);
        new MutationObserver(() => pintarCalor(canvas, puntos)).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    });
}
