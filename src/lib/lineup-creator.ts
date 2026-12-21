import { DEFAULT_FORMATION, decodeLineup, encodeLineup, type LineupPlayer, type LineupState } from "./lineup";
import { createBoard } from "./lineup-board";
import { drawLineup } from "./lineup-image";
import { shareImage } from "./share-image";

const STORE = "mfx-alineacion";
const SITE = "madridfemeninoxtra.com/creador-xis";
const DEFAULT_TITLE = "Mi once";
const ALL = "Todas";

export function setupLineupCreator() {
    const root = document.querySelector<HTMLElement>("[data-lineup-creator]");
    if (!root || root.dataset.ready === "true") return;
    root.dataset.ready = "true";

    const field = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-f="${name}"]`)!;
    const all: LineupPlayer[] = JSON.parse(root.querySelector("[data-lineup-players]")!.textContent || "[]");
    const picker = field("season"), titleInput = field<HTMLInputElement>("title"), message = field("message");
    const formations = [...root.querySelectorAll<HTMLButtonElement>("[data-formation]")];

    const stored = () => { try { return localStorage.getItem(STORE) || ""; } catch { return ""; } };
    const shared = decodeLineup(location.hash);
    const initial: LineupState = shared ?? decodeLineup(stored()) ?? { formation: DEFAULT_FORMATION, picks: [], title: "" };
    if (shared) history.replaceState(history.state, "", location.pathname + location.search);

    const trigger = picker.querySelector<HTMLButtonElement>(".custom-select-trigger")!;
    const seasons = [...picker.querySelectorAll<HTMLElement>("[data-value]")];
    let season = seasons[0].dataset.value!;
    const visible = () => {
        if (season !== ALL) return all.filter((player) => player.season === season);
        const seen = new Set<string>();
        return all.filter((player) => !player.minor && !seen.has(player.id) && seen.add(player.id));
    };
    const title = () => titleInput.value.trim() || DEFAULT_TITLE;
    const state = (): LineupState => ({ formation: board.formation, picks: board.picks, title: titleInput.value.trim() });
    const filled = () => board.picks.filter(Boolean).length;

    function update() {
        const total = filled();
        field("count").textContent = `${total} / 11`;
        for (const button of formations) {
            const active = button.dataset.formation === board.formation;
            button.classList.toggle("is-active", active);
            button.setAttribute("aria-pressed", String(active));
        }
        for (const name of ["share", "copy", "clear"]) root!.querySelector<HTMLButtonElement>(`[data-do="${name}"]`)!.disabled = total === 0;
        message.textContent = "";
        try { localStorage.setItem(STORE, encodeLineup(state())); } catch { return; }
    }

    titleInput.value = initial.title;
    const board = createBoard(root.querySelector<HTMLElement>("[data-lineup-board]")!, { all, visible: visible(), formation: initial.formation, picks: initial.picks, onChange: update });
    const link = () => `https://www.${SITE}#${encodeLineup(state())}`;

    async function share(button: HTMLButtonElement) {
        button.disabled = true;
        message.textContent = "Creando la imagen…";
        try {
            const seasons = [...new Set(board.players.flatMap((player) => (player ? [player.season] : [])))];
            const blob = await drawLineup({
                title: title(), subtitle: `Real Madrid Femenino${seasons.length === 1 ? ` ${seasons[0]}` : ""} · ${board.formation}`,
                slots: board.slots, players: board.players, footer: SITE,
            });
            message.textContent = await shareImage(blob, "alineacion-madrid-femenino.png", `${title()} · ${board.formation}\n${link()}`);
        } catch {
            message.textContent = "No se ha podido crear la imagen. Inténtalo de nuevo.";
        } finally {
            button.disabled = false;
        }
    }
    async function copy() {
        try {
            await navigator.clipboard.writeText(link());
            message.textContent = "Enlace copiado.";
        } catch {
            message.textContent = "Tu navegador no permite copiar el enlace.";
        }
    }

    formations.forEach((button) => button.addEventListener("click", () => board.setFormation(button.dataset.formation!)));
    const setOpen = (open: boolean) => {
        picker.classList.toggle("open", open);
        trigger.setAttribute("aria-expanded", String(open));
        if (open) seasons.find((option) => option.dataset.value === season)?.focus({ preventScroll: true });
    };
    const pickSeason = (option: HTMLElement) => {
        season = option.dataset.value!;
        picker.querySelector(".selected-text")!.textContent = season;
        for (const item of seasons) {
            item.classList.toggle("selected", item === option);
            item.setAttribute("aria-selected", String(item === option));
        }
        setOpen(false);
        trigger.focus({ preventScroll: true });
        board.setVisible(visible());
    };
    trigger.addEventListener("click", () => setOpen(!picker.classList.contains("open")));
    seasons.forEach((option) => option.addEventListener("click", () => pickSeason(option)));
    picker.addEventListener("focusout", (event) => { if (!picker.contains(event.relatedTarget as Node | null)) setOpen(false); });
    picker.addEventListener("keydown", (event) => {
        const index = seasons.indexOf(document.activeElement as HTMLElement);
        if (event.key === "Escape") { setOpen(false); trigger.focus(); }
        else if ((event.key === "Enter" || event.key === " ") && index >= 0) { event.preventDefault(); pickSeason(seasons[index]); }
        else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (index < 0) setOpen(true);
            else seasons[(index + (event.key === "ArrowDown" ? 1 : -1) + seasons.length) % seasons.length].focus();
        }
    });
    titleInput.addEventListener("input", update);
    root.querySelector<HTMLButtonElement>('[data-do="share"]')!.addEventListener("click", (event) => void share(event.currentTarget as HTMLButtonElement));
    root.querySelector<HTMLButtonElement>('[data-do="copy"]')!.addEventListener("click", () => void copy());
    root.querySelector<HTMLButtonElement>('[data-do="clear"]')!.addEventListener("click", () => board.clear());
    update();
}
