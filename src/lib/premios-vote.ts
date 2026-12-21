import { AWARDS, EDITION, phaseAt, type Phase, type Votes } from "./premios";

const STORE = `premios_mfx_${EDITION.year}`;
const dateText = (value: string) => new Date(value).toLocaleDateString("es-ES", { day: "numeric", month: "long", timeZone: "Europe/Madrid" });

interface Saved { votes: Votes; sent?: string; }

export function setupPremios() {
    const root = document.querySelector<HTMLElement>("[data-premios]");
    if (!root || root.dataset.ready === "true") return;
    root.dataset.ready = "true";

    const field = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-f="${name}"]`)!;
    const inputs = [...root.querySelectorAll<HTMLInputElement>("input[data-award]")];
    const submit = field<HTMLButtonElement>("submit"), login = field<HTMLButtonElement>("login"), note = field("note"), message = field("message");
    const dialog = root.querySelector<HTMLDialogElement>("dialog")!, screen = field("screen");
    const clerk = () => (window as any).Clerk;

    let saved: Saved = { votes: {} };
    try { saved = { votes: {}, ...JSON.parse(localStorage.getItem(STORE) || "{}") }; } catch { saved = { votes: {} }; }
    let sending = false;
    let phase: Phase = phaseAt(Date.now());

    for (const input of inputs) input.checked = saved.votes[input.dataset.award!] === input.value;
    const store = () => { try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch { return; } };
    const isSent = () => saved.sent !== undefined && saved.sent === JSON.stringify(saved.votes);

    function render() {
        const total = AWARDS.filter((award) => saved.votes[award.id]).length;
        const signedIn = Boolean(clerk()?.user);
        for (const input of inputs) input.disabled = phase === "closed" || sending;
        root!.dataset.phase = phase;
        field("count").textContent = `${total} de ${AWARDS.length} categorías votadas`;
        login.hidden = phase === "closed" || signedIn;
        submit.hidden = phase === "open" && !signedIn;
        submit.disabled = phase !== "open" || total === 0 || sending || isSent();
        submit.textContent = phase === "before" ? `Se abre el ${dateText(EDITION.opens)}` : phase === "closed" ? "Votación cerrada" : sending ? "Enviando…" : isSent() ? "Voto enviado" : saved.sent ? "Actualizar voto" : "Enviar voto";
        note.textContent = phase === "before" ? signedIn ? "Ya estás dentro. Puedes dejar tu voto preparado: se guarda en este navegador." : "Regístrate ya con Google y deja tu voto preparado: se guarda en este navegador."
            : phase === "closed" ? "Gracias por participar."
            : signedIn ? `Un voto por persona. Puedes cambiarlo hasta el ${dateText(EDITION.closes)}.` : "Regístrate con Google para votar: así solo hay un voto por persona.";
    }

    function tick() {
        const now = Date.now(), next = phaseAt(now);
        field("clock-title").textContent = next === "before" ? "La votación se abre en" : next === "open" ? "La votación se cierra en" : "Votación cerrada";
        const left = Math.max(0, Math.floor((Date.parse(next === "before" ? EDITION.opens : EDITION.closes) - now) / 1000));
        const parts = { days: left / 86400, hours: (left / 3600) % 24, minutes: (left / 60) % 60, seconds: left % 60 };
        for (const [name, value] of Object.entries(parts)) field(name).textContent = String(Math.floor(value)).padStart(2, "0");
        field("clock").hidden = next === "closed";
        if (next !== phase) { phase = next; render(); }
    }

    inputs.forEach((input) => input.addEventListener("change", () => {
        saved.votes = { ...saved.votes, [input.dataset.award!]: input.value };
        message.textContent = "";
        store();
        render();
    }));

    inputs.forEach((input) => input.addEventListener("click", () => {
        const award = input.dataset.award!;
        if (saved.votes[award] !== input.value) return;
        input.checked = false;
        const { [award]: removed, ...votes } = saved.votes;
        saved.votes = votes;
        message.textContent = "";
        store();
        render();
    }));

    submit.addEventListener("click", async () => {
        sending = true;
        message.textContent = "";
        render();
        const votes = JSON.stringify(saved.votes);
        try {
            const response = await fetch("/api/season-awards", { method: "POST", headers: { "Content-Type": "application/json" }, body: `{"votes":${votes}}` });
            if (!response.ok) throw new Error((await response.json().catch(() => null))?.error || "");
            saved.sent = votes;
            store();
            message.textContent = "Tu voto se ha guardado. ¡Gracias!";
        } catch (error) {
            message.textContent = (error instanceof TypeError ? "" : (error as Error).message) || "No se ha podido enviar el voto. Inténtalo de nuevo.";
        } finally {
            sending = false;
            render();
        }
    });

    root.querySelectorAll<HTMLButtonElement>("[data-video], [data-youtube]").forEach((button) => button.addEventListener("click", () => {
        if (button.dataset.video) {
            const video = document.createElement("video");
            Object.assign(video, { src: button.dataset.video, controls: true, autoplay: true, playsInline: true });
            screen.replaceChildren(video);
        } else {
            const frame = document.createElement("iframe");
            Object.assign(frame, { src: `https://www.youtube-nocookie.com/embed/${button.dataset.youtube}?autoplay=1`, title: button.getAttribute("aria-label") || "Vídeo", allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", referrerPolicy: "strict-origin-when-cross-origin" });
            screen.replaceChildren(frame);
        }
        dialog.showModal();
    }));
    dialog.addEventListener("close", () => screen.replaceChildren());
    dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
    field("close").addEventListener("click", () => dialog.close());

    let attempts = 0;
    const waitClerk = window.setInterval(() => {
        if (clerk()?.addListener) { clerk().addListener(render); window.clearInterval(waitClerk); }
        else if (++attempts > 60) window.clearInterval(waitClerk);
    }, 250);
    const timer = window.setInterval(() => (root.isConnected ? tick() : window.clearInterval(timer)), 1000);
    render();
    tick();
}
