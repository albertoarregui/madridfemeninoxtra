import { LINE_NAMES, LINES, pickKey, refit, shortName, slotsFor, type Line, type LineupPlayer, type Slot } from "./lineup";

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
};
const photo = (player: LineupPlayer, lazy: boolean) => {
    const img = el("img");
    img.alt = "";
    img.width = 72;
    img.height = 72;
    img.decoding = "async";
    if (lazy) img.loading = "lazy";
    img.onerror = () => { img.style.visibility = "hidden"; };
    if (player.photo) img.src = player.photo;
    return img;
};
const plain = (text: string) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export interface BoardOptions {
    all: LineupPlayer[];
    visible?: LineupPlayer[];
    formation: string;
    picks?: (string | null)[];
    onChange?: () => void;
}

export function createBoard(root: HTMLElement, options: BoardOptions) {
    const part = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-lu="${name}"]`)!;
    const pitch = part("slots"), picker = part("picker"), list = part("list"), tabs = part("tabs"), current = part("current");
    const search = part<HTMLInputElement>("search"), backdrop = part("backdrop"), remove = part<HTMLButtonElement>("remove"), move = part<HTMLButtonElement>("move");
    const byKey = new Map(options.all.map((player) => [pickKey(player), player]));

    let formation = options.formation;
    let slots: Slot[] = slotsFor(formation);
    let picks = slots.map((_, index) => { const pick = options.picks?.[index] ?? null; return pick && byKey.has(pick) ? pick : null; });
    let visible = options.visible ?? options.all;
    let active = -1;
    let moving = false;
    let filter: Line | "todas" = "todas";

    const playerAt = (index: number) => (picks[index] ? byKey.get(picks[index]!)! : null);
    const describe = (index: number) => { const player = playerAt(index); return `${slots[index].label}: ${player ? player.name : "sin jugadora"}`; };

    function changed() {
        renderSlots();
        renderPicker();
        options.onChange?.();
    }
    function swap(from: number, to: number) {
        [picks[from], picks[to]] = [picks[to], picks[from]];
        moving = false;
        active = -1;
        changed();
    }
    function place(player: LineupPlayer, index: number) {
        picks = picks.map((pick) => (pick && pick.split(".")[0] === player.id ? null : pick));
        picks[index] = pickKey(player);
        active = -1;
        closeSheet();
        changed();
    }
    function choose(player: LineupPlayer) {
        const placed = picks.findIndex((pick) => pick?.split(".")[0] === player.id);
        if (placed >= 0 && (active < 0 || active === placed) && picks[placed] === pickKey(player)) {
            picks[placed] = null;
            changed();
            return;
        }
        if (active >= 0) return place(player, active);
        const free = [slots.findIndex((slot, index) => !picks[index] && slot.line === player.line)];
        if (player.line !== "portera") free.push(slots.findIndex((slot, index) => !picks[index] && slot.line !== "portera"));
        const target = free.find((index) => index >= 0);
        if (target !== undefined) return place(player, target);
        current.textContent = "No quedan huecos: toca en el campo a quien quieras cambiar.";
    }
    function select(index: number) {
        if (moving && active >= 0) {
            if (index !== active) return swap(active, index);
            moving = false;
        }
        if (active !== index) {
            active = index;
            filter = slots[index].line;
            search.value = "";
        }
        renderSlots();
        renderPicker();
        openSheet();
    }

    const narrow = matchMedia("(max-width: 900px)");
    function openSheet() {
        if (!narrow.matches) return;
        picker.classList.add("is-open");
        backdrop.hidden = false;
        list.scrollTop = 0;
        picker.focus({ preventScroll: true });
    }
    function closeSheet() {
        if (!picker.classList.contains("is-open")) return;
        picker.classList.remove("is-open");
        backdrop.hidden = true;
        pitch.querySelectorAll<HTMLButtonElement>("button")[Math.max(active, 0)]?.focus({ preventScroll: true });
    }

    function renderSlots() {
        const focused = [...pitch.children].indexOf(document.activeElement as Element);
        pitch.replaceChildren(...slots.map((slot, index) => {
            const player = playerAt(index);
            const button = el("button", `lu-slot${player ? "" : " is-empty"}${index === active ? " is-active" : ""}${moving && index !== active ? " is-target" : ""}`);
            button.type = "button";
            button.style.setProperty("--x", String(slot.x));
            button.style.setProperty("--y", String(slot.y));
            button.style.setProperty("--n", String(Math.max(3, slots.filter((other) => Math.abs(other.y - slot.y) < 9).length)));
            button.setAttribute("aria-label", describe(index));
            const face = el("span", "lu-face");
            if (player) face.append(photo(player, false));
            else face.textContent = "+";
            const name = el("span", "lu-name", player ? shortName(player.name) : slot.label);
            if (player) name.style.setProperty("--len", String(Math.max(5, ...shortName(player.name).split(/[\s-]+/).map((word) => word.length))));
            button.append(face, name);
            button.addEventListener("click", () => select(index));
            button.draggable = Boolean(player);
            button.addEventListener("dragstart", (event) => event.dataTransfer?.setData("text/plain", `slot:${index}`));
            button.addEventListener("dragover", (event) => { event.preventDefault(); button.classList.add("is-over"); });
            button.addEventListener("dragleave", () => button.classList.remove("is-over"));
            button.addEventListener("drop", (event) => {
                event.preventDefault();
                button.classList.remove("is-over");
                const [kind, value] = (event.dataTransfer?.getData("text/plain") ?? "").split(":");
                if (kind === "slot" && Number(value) !== index && slots[Number(value)]) swap(Number(value), index);
                else if (kind === "player" && byKey.has(value)) place(byKey.get(value)!, index);
            });
            return button;
        }));
        if (focused >= 0) (pitch.children[focused] as HTMLElement | undefined)?.focus({ preventScroll: true });
    }

    function renderPicker() {
        const names: [Line | "todas", string][] = [["todas", "Todas"], ...LINES.map((line) => [line, LINE_NAMES[line]] as [Line, string])];
        tabs.replaceChildren(...names.map(([key, label]) => {
            const button = el("button", `pt-pill${key === filter ? " is-active" : ""}`, label);
            button.type = "button";
            button.setAttribute("aria-pressed", String(key === filter));
            button.addEventListener("click", () => {
                filter = key;
                renderPicker();
            });
            return button;
        }));

        const player = active >= 0 ? playerAt(active) : null;
        current.textContent = moving ? "Toca el puesto con el que quieres cambiarla." : active >= 0 ? describe(active) : "Toca un puesto del campo o elige directamente una jugadora.";
        remove.hidden = move.hidden = !player || moving;

        const needle = plain(search.value.trim());
        const items = visible.filter((item) => (needle ? plain(item.name).includes(needle) : filter === "todas" || item.line === filter));
        list.replaceChildren(...items.map((item) => {
            const used = picks.includes(pickKey(item));
            const button = el("button", `lu-pick${used ? " is-used" : ""}`);
            button.type = "button";
            button.setAttribute("aria-pressed", String(used));
            const face = el("span", "lu-pick-face");
            face.append(photo(item, true));
            const name = el("span", "lu-pick-name", item.name);
            button.append(face, name);
            if (item.number) button.append(el("span", "lu-pick-number", item.number));
            button.addEventListener("click", () => choose(item));
            button.draggable = true;
            button.addEventListener("dragstart", (event) => event.dataTransfer?.setData("text/plain", `player:${pickKey(item)}`));
            return button;
        }));
        if (!items.length) list.append(el("p", "lu-none", "No hay jugadoras con ese filtro."));
    }

    search.addEventListener("input", renderPicker);
    remove.addEventListener("click", () => { if (active >= 0) { picks[active] = null; changed(); } });
    move.addEventListener("click", () => {
        moving = true;
        closeSheet();
        renderSlots();
        renderPicker();
    });
    const dismiss = () => { closeSheet(); active = -1; moving = false; renderSlots(); renderPicker(); };
    part("close").addEventListener("click", dismiss);
    backdrop.addEventListener("click", dismiss);
    root.addEventListener("keydown", (event) => { if (event.key === "Escape" && (active >= 0 || moving)) dismiss(); });
    narrow.addEventListener("change", closeSheet);

    renderSlots();
    renderPicker();

    return {
        get formation() { return formation; },
        get slots() { return slots; },
        get picks() { return [...picks]; },
        get players() { return slots.map((_, index) => playerAt(index)); },
        setFormation(value: string) {
            const next = slotsFor(value);
            picks = refit(picks, slots, next);
            formation = value;
            slots = next;
            active = -1;
            moving = false;
            changed();
        },
        setVisible(players: LineupPlayer[]) { visible = players; renderPicker(); },
        clear() { picks = slots.map(() => null); active = -1; moving = false; changed(); },
    };
}
