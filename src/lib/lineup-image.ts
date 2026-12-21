import { shortName, type LineupPlayer, type Slot } from "./lineup";

const WIDTH = 1080, HEIGHT = 1350, MEDIA = "https://media.madridfemeninoxtra.com/";
const PITCH = { x: 80, y: 205, w: 920, h: 1050 };

function tryImage(src: string): Promise<HTMLImageElement | null> {
    return new Promise((done) => {
        const image = new Image();
        image.crossOrigin = "anonymous";
        image.onload = () => done(image);
        image.onerror = () => done(null);
        image.src = src;
    });
}
async function loadPhoto(src: string) {
    if (!src) return null;
    if (!src.startsWith(MEDIA)) return tryImage(src);
    if (location.hostname !== "www.madridfemeninoxtra.com") return tryImage(`/api/img-proxy?url=${encodeURIComponent(src)}`);
    return tryImage(`${src}?export=1`);
}

export async function drawLineup(options: { title: string; subtitle: string; slots: Slot[]; players: (LineupPlayer | null)[]; footer: string }): Promise<Blob> {
    const { title, subtitle, slots, players, footer } = options;
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext("2d")!;
    const [photos, logo] = await Promise.all([
        Promise.all(players.map((player) => (player ? loadPhoto(player.photo) : null))),
        tryImage("/icon.webp"),
        document.fonts.load("700 60px Cinzel").catch(() => []),
        document.fonts.load("700 30px 'DM Sans'").catch(() => []),
    ]);

    const background = ctx.createRadialGradient(540, 200, 40, 540, 600, 1100);
    background.addColorStop(0, "#16244a");
    background.addColorStop(1, "#050913");
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    const write = (text: string, x: number, y: number, size: number, font: string, color: string, maxWidth: number, align: CanvasTextAlign = "center") => {
        let current = size;
        do { ctx.font = `700 ${current}px ${font}`; current -= 1; } while (ctx.measureText(text).width > maxWidth && current > 12);
        ctx.fillStyle = color;
        ctx.textAlign = align;
        ctx.fillText(text, x, y);
    };
    if (logo) ctx.drawImage(logo, 80, 42, 130, 130);
    write(title.toUpperCase(), 235, 112, 58, "Cinzel, serif", "#d4a843", 765, "left");
    write(subtitle, 235, 158, 28, "'DM Sans', sans-serif", "rgba(230,235,245,0.75)", 765, "left");

    const { x, y, w, h } = PITCH;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 18);
    ctx.clip();
    for (let stripe = 0; stripe < 10; stripe++) {
        ctx.fillStyle = stripe % 2 ? "#2f6a46" : "#37734e";
        ctx.fillRect(x, y + (h / 10) * stripe, w, h / 10 + 1);
    }
    ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineWidth = 3;
    const inset = 24, left = x + inset, top = y + inset, innerW = w - inset * 2, innerH = h - inset * 2;
    ctx.strokeRect(left, top, innerW, innerH);
    ctx.beginPath();
    ctx.moveTo(left, top + innerH / 2);
    ctx.lineTo(left + innerW, top + innerH / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 115, 0, Math.PI * 2);
    ctx.stroke();
    for (const [boxW, boxH] of [[innerW * 0.58, 150], [innerW * 0.28, 55]]) {
        ctx.strokeRect(x + (w - boxW) / 2, top, boxW, boxH);
        ctx.strokeRect(x + (w - boxW) / 2, top + innerH - boxH, boxW, boxH);
    }

    slots.forEach((slot, index) => {
        const player = players[index], photo = photos[index];
        const cx = x + (slot.x / 100) * w, cy = y + (slot.y / 100) * h - 14, radius = 60;
        const crowded = slots.filter((other) => Math.abs(other.y - slot.y) < 9).length;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = player ? "#f3f0e8" : "rgba(5,12,24,0.35)";
        ctx.fill();
        if (photo) {
            ctx.save();
            ctx.clip();
            const side = Math.min(photo.naturalWidth, photo.naturalHeight);
            ctx.drawImage(photo, (photo.naturalWidth - side) / 2, 0, side, side, cx - radius, cy - radius, radius * 2, radius * 2);
            ctx.restore();
        }
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.setLineDash(player ? [] : [10, 8]);
        ctx.strokeStyle = player ? "#d4a843" : "rgba(255,255,255,0.6)";
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.setLineDash([]);
        if (!player) {
            write(slot.label, cx, cy + 10, 28, "'DM Sans', sans-serif", "rgba(255,255,255,0.8)", 100);
            return;
        }
        const label = `${player.number ? `${player.number} ` : ""}${shortName(player.name)}`.toUpperCase();
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.75)";
        ctx.shadowBlur = 8;
        write(label, cx, cy + radius + 34, 27, "'DM Sans', sans-serif", "#ffffff", Math.min(w / crowded - 14, 260));
        ctx.restore();
    });

    write(footer, 540, 1312, 30, "'DM Sans', sans-serif", "#d4a843", 900);
    return new Promise((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error("canvas"))), "image/png"));
}
