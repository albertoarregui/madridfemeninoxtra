import {
    MAX_POINTS, METRICS, SECONDS, currentStreak, dailyQuiz, emptyProgress, finishDay, msUntilNextQuiz, pointsFor,
    questionsByIds, quizNumber, randomQuiz, resultSquares,
    type Answer, type Question, type QuizBank, type QuizPlayer, type QuizProgress,
} from "./quiz";
import { shareImage } from "./share-image";

const STORE = "mfx-quiz";
const ROUND_NAMES = { foto: "La foto", dorsal: "El dorsal", duelo: "El duelo", partido: "El partido", pistas: "Las pistas" };
const LETTERS = ["A", "B", "C", "D"];
const LIMIT_MS = SECONDS * 1000;
const CLUE_MS = 4000;
const MEDIA_WAIT_MS = 2500;
const SITE = "madridfemeninoxtra.com/quiz";

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
};
const picture = (src: string, className: string, size: number) => {
    const img = el("img", className);
    img.alt = "";
    img.width = size;
    img.height = size;
    img.decoding = "async";
    img.onerror = () => { img.style.visibility = "hidden"; };
    img.src = src;
    return img;
};
const hideClue = (clue: Element, hidden: boolean) => {
    clue.classList.toggle("is-hidden", hidden);
    if (hidden) clue.setAttribute("aria-hidden", "true");
    else clue.removeAttribute("aria-hidden");
};
const plural = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;
const longDate = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function load(): QuizProgress {
    try {
        const value = JSON.parse(localStorage.getItem(STORE) || "null");
        return value && typeof value === "object" ? { ...emptyProgress(), ...value } : emptyProgress();
    } catch { return emptyProgress(); }
}
function save(progress: QuizProgress) {
    try { localStorage.setItem(STORE, JSON.stringify(progress)); } catch { return; }
}

export function setupQuiz() {
    const root = document.querySelector<HTMLElement>("[data-quiz]");
    if (!root || root.dataset.ready === "true") return;
    root.dataset.ready = "true";

    const bank: QuizBank = JSON.parse(root.querySelector("[data-quiz-bank]")!.textContent || "{}");
    const field = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-f="${name}"]`)!;
    const clockInput = field<HTMLInputElement>("clock");
    const views = [...root.querySelectorAll<HTMLElement>("[data-view]")];
    const player = (id: string): QuizPlayer => bank.players[id];

    let progress = load();
    let mode: "daily" | "free" = "daily";
    let number = quizNumber();
    let questions: Question[] = [];
    let answers: Answer[] = [];
    let clock = true;
    let startedAt = 0;
    let waiting = false;
    let turn = 0;
    let ticker: number | undefined;

    const show = (name: string) => {
        views.forEach((view) => { view.hidden = view.dataset.view !== name; });
        root.dataset.state = name;
    };
    const bringIntoView = () => {
        const top = root.getBoundingClientRect().top;
        const below = root.dataset.state === "play" && field("options").getBoundingClientRect().bottom > innerHeight - 12;
        if (top < 0 || top > innerHeight * 0.45 || below) {
            const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
            scrollTo({ top: scrollY + top - (innerWidth <= 1100 ? 84 : 96), behavior });
        }
    };
    const total = (list: Answer[]) => list.reduce((sum, answer) => sum + answer.points, 0);
    const today = () => (progress.day?.number === number ? progress.day : undefined);
    const store = (change: Partial<NonNullable<QuizProgress["day"]>>) => {
        if (mode !== "daily") return;
        progress = { ...progress, day: { number, ids: questions.map((question) => question.id), answers, clock, ...change } };
        save(progress);
    };

    function renderIntro() {
        number = quizNumber();
        const day = today();
        field("date").textContent = `Quiz del día n.º ${number} · ${new Date().toLocaleDateString("es-ES", { day: "numeric", month: "long", timeZone: "Europe/Madrid" })}`;
        const stats: Record<string, number> = { streak: currentStreak(progress, number), best: progress.best, played: progress.played, record: progress.record };
        root!.querySelectorAll<HTMLElement>("[data-stat]").forEach((node) => { node.textContent = String(stats[node.dataset.stat!]); });
        const daily = root!.querySelector<HTMLButtonElement>('.qz-intro [data-do="daily"]')!;
        const started = Boolean(day && (day.answers.length > 0 || day.startedAt));
        daily.textContent = progress.last === number ? "Ver mi resultado" : started ? "Continuar" : "Empezar";
        clockInput.disabled = started;
        if (day && started) clockInput.checked = day.clock;
        show("intro");
    }

    function start(next: "daily" | "free") {
        mode = next;
        number = quizNumber();
        const day = next === "daily" ? today() : undefined;
        questions = (day && questionsByIds(bank, day.ids)) || (next === "daily" ? dailyQuiz(bank, number) : randomQuiz(bank));
        answers = day ? day.answers.slice(0, questions.length) : [];
        clock = day ? day.clock : clockInput.checked;
        if (answers.length >= questions.length) return renderResult();
        questions.forEach((question) => {
            if (question.type === "foto") new Image().src = player(question.answer).photo;
            if (question.type === "duelo") question.options.forEach((id) => { new Image().src = player(id).photo; });
        });
        show("play");
        renderQuestion(day?.startedAt);
        bringIntoView();
    }

    function optionButton(question: Question, option: string, index: number) {
        const button = el("button", "qz-option");
        button.type = "button";
        button.dataset.option = option;
        if (question.type === "duelo") {
            button.classList.add("is-duel");
            const photo = el("span", "qz-duel-photo");
            photo.append(picture(player(option).photo, "", 300));
            button.append(photo, el("span", "qz-option-text", player(option).name), el("span", "qz-duel-value"));
        } else {
            const letter = el("span", "qz-letter", LETTERS[index]);
            letter.setAttribute("aria-hidden", "true");
            button.append(letter, el("span", "qz-option-text", question.type === "partido" ? option.replace("-", " - ") : player(option).name));
        }
        button.addEventListener("click", () => answer(option));
        return button;
    }

    function mediaFor(question: Question): Node[] {
        if (question.type === "foto") {
            const box = el("div", "qz-photo");
            box.append(picture(player(question.answer).photo, "", 400));
            return [box];
        }
        if (question.type === "dorsal") {
            const box = el("div", "qz-shirt");
            box.append(el("b", "", String(question.number)), el("span", "", question.season));
            return [box];
        }
        if (question.type === "partido") {
            const box = el("div", "qz-match");
            const team = (name: string, crest: string) => {
                const side = el("div", "qz-team");
                side.append(picture(crest, "", 96), el("span", "", name));
                return side;
            };
            const middle = el("div", "qz-versus");
            middle.append(el("b", "", "? - ?"), el("span", "", question.competition), el("span", "", longDate(question.date)));
            box.append(team(question.home, question.homeCrest), middle, team(question.away, question.awayCrest));
            return [box];
        }
        if (question.type === "pistas") {
            const list = el("ol", "qz-clues");
            question.clues.forEach((clue) => list.append(el("li", "", clue)));
            return [list];
        }
        return [];
    }

    const questionText = (question: Question): string => {
        switch (question.type) {
            case "foto": return "¿Quién es esta jugadora?";
            case "dorsal": return `¿Quién llevó el ${question.number} en la ${question.season}?`;
            case "duelo": return question.metric === "partidos"
                ? `¿Quién jugó más partidos oficiales con el Real Madrid hasta la ${bank.until}?`
                : `¿Quién sumó más ${METRICS[question.metric]} en partidos oficiales con el Real Madrid hasta la ${bank.until}?`;
            case "partido": return "¿Cómo acabó este partido?";
            case "pistas": return "¿De qué jugadora hablamos?";
        }
    };

    function renderProgress() {
        [...field("progress").children].forEach((step, index) => {
            step.className = index < answers.length ? (answers[index].ok ? "is-ok" : "is-ko") : index === answers.length ? "is-now" : "";
        });
        field("points").textContent = String(total(answers));
    }

    async function renderQuestion(resumeFrom?: number) {
        const current = ++turn;
        clearInterval(ticker);
        startedAt = 0;
        const question = questions[answers.length];
        waiting = true;
        renderProgress();
        field("round").textContent = `${answers.length + 1} de ${questions.length} · ${ROUND_NAMES[question.type]}`;
        field("question").textContent = questionText(question);
        field("board").dataset.type = question.type;
        field("media").replaceChildren(...mediaFor(question));
        field("options").replaceChildren(...question.options.map((option, index) => optionButton(question, option, index)));
        field("feedback").hidden = true;
        field("timer").hidden = !clock;
        field("timer").classList.remove("is-low");
        field("bar").style.transform = "scaleX(1)";
        field("seconds").textContent = String(SECONDS);
        if (question.type === "pistas" && clock) field("media").querySelectorAll("li").forEach((clue, index) => { if (index > 0) hideClue(clue, true); });
        if (answers.length > 0) field("question").focus({ preventScroll: true });

        const images = [...field("board").querySelectorAll("img")].filter((img) => !img.complete);
        await Promise.race([
            Promise.all(images.map((img) => new Promise((done) => { img.addEventListener("load", done); img.addEventListener("error", done); }))),
            new Promise((done) => setTimeout(done, MEDIA_WAIT_MS)),
        ]);
        if (current !== turn) return;
        waiting = false;
        startedAt = resumeFrom || Date.now();
        store({ startedAt });
        if (clock) tick();
        if (clock && startedAt) ticker = window.setInterval(tick, 100);
    }

    function tick() {
        const elapsed = Date.now() - startedAt;
        const left = Math.max(0, LIMIT_MS - elapsed);
        field("bar").style.transform = `scaleX(${left / LIMIT_MS})`;
        field("seconds").textContent = String(Math.ceil(left / 1000));
        field("timer").classList.toggle("is-low", left <= 5000);
        field("media").querySelectorAll(".qz-clues li").forEach((clue, index) => { if (elapsed >= index * CLUE_MS) hideClue(clue, false); });
        if (left === 0) answer(null);
    }

    function factFor(question: Question): { text: string; href: string; label: string } {
        if (question.type === "partido") {
            return {
                text: `${question.home} ${question.answer.replace("-", " - ")} ${question.away}, ${question.competition} ${question.season}.`,
                href: `/partidos/${question.slug}`, label: "Ver el partido",
            };
        }
        const who = player(question.answer);
        const href = `/jugadoras/${who.slug}`;
        if (question.type === "duelo") {
            const key = { goles: "goals", asistencias: "assists", partidos: "games" }[question.metric] as "goals" | "assists" | "games";
            const other = player(question.options.find((id) => id !== question.answer)!);
            return { text: `${who.name}, ${who[key]}. ${other.name}, ${other[key]}.`, href, label: "Ver ficha" };
        }
        const numbers = who.position === "Portera"
            ? plural(who.games, "partido oficial", "partidos oficiales")
            : `${plural(who.games, "partido oficial", "partidos oficiales")}, ${plural(who.goals, "gol", "goles")} y ${plural(who.assists, "asistencia", "asistencias")}`;
        return { text: `${who.name}: ${numbers} hasta la ${bank.until}.`, href, label: "Ver ficha" };
    }

    function answer(pick: string | null) {
        if (waiting || !startedAt) return;
        clearInterval(ticker);
        const question = questions[answers.length];
        const ok = pick === question.answer;
        answers = [...answers, { pick, ok, points: pointsFor(ok, Date.now() - startedAt, clock) }];
        startedAt = 0;
        store({ startedAt: undefined });
        const last = answers.length === questions.length;
        if (last && mode === "daily") {
            progress = finishDay(progress, number, total(answers));
            save(progress);
        }

        field("options").querySelectorAll<HTMLButtonElement>("button").forEach((button) => {
            const option = button.dataset.option!;
            button.disabled = true;
            button.classList.add(option === question.answer ? "is-right" : option === pick ? "is-wrong" : "is-dim");
            if (question.type === "duelo") {
                const who = player(option);
                button.querySelector(".qz-duel-value")!.textContent = String({ goles: who.goals, asistencias: who.assists, partidos: who.games }[question.metric]);
            }
        });
        field("media").querySelectorAll(".is-hidden").forEach((clue) => hideClue(clue, false));
        const score = field("media").querySelector(".qz-versus b");
        if (score && question.type === "partido") score.textContent = question.answer.replace("-", " - ");

        renderProgress();
        const fact = factFor(question);
        const gained = answers[answers.length - 1].points;
        const verdict = field("verdict");
        verdict.textContent = ok ? `¡Correcto! +${gained}` : pick === null ? "Se acabó el tiempo" : "No es correcto";
        verdict.className = ok ? "is-ok" : "is-ko";
        field("fact").textContent = fact.text;
        const more = field<HTMLAnchorElement>("more");
        more.href = fact.href;
        more.textContent = fact.label;
        const next = root!.querySelector<HTMLButtonElement>('[data-do="next"]')!;
        next.textContent = last ? "Ver resultado" : "Siguiente";
        field("feedback").hidden = false;
        next.focus({ preventScroll: true });
        const overflow = field("feedback").getBoundingClientRect().bottom + 16 - innerHeight;
        if (overflow > 0) scrollBy({ top: overflow, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }

    const titleFor = (hits: number) => ["Mañana será otro día", "Vas calentando", "Buen intento", "Nivel de titular", "Casi perfecto", "¡Pleno madridista!"][hits] ?? "";

    function renderResult() {
        const hits = answers.filter((item) => item.ok).length;
        field("result-label").textContent = mode === "daily" ? `Quiz del día n.º ${number}` : "Partida libre";
        field("result-title").textContent = titleFor(hits);
        field("total").textContent = String(total(answers));
        field("total-max").textContent = `${hits} de ${questions.length} aciertos`;
        field("review").replaceChildren(...questions.map((question, index) => {
            const item = el("li", answers[index].ok ? "is-ok" : "is-ko");
            const link = el("a");
            const fact = factFor(question);
            link.href = fact.href;
            const mark = el("span", "qz-mark", answers[index].ok ? "✓" : "✕");
            mark.setAttribute("aria-label", answers[index].ok ? "Acertada" : "Fallada");
            mark.setAttribute("role", "img");
            const text = question.type === "partido" ? `${question.home} ${question.answer.replace("-", " - ")} ${question.away}` : player(question.answer).name;
            link.append(mark, el("span", "qz-review-round", ROUND_NAMES[question.type]), el("strong", "", text), el("span", "qz-review-points", `+${answers[index].points}`));
            item.append(link);
            return item;
        }));
        const daily = mode === "daily";
        const streak = currentStreak(progress, number);
        field("streak-line").textContent = daily ? `Llevas ${plural(streak, "día seguido", "días seguidos")}` : "Las partidas libres no cuentan para la racha";
        field("share-row").hidden = !daily;
        field("home").hidden = daily;
        field("next-quiz").hidden = !daily;
        field("message").textContent = "";
        show("result");
        field("result-title").focus({ preventScroll: true });
        bringIntoView();
    }

    const shareText = () => {
        const hits = answers.filter((item) => item.ok).length;
        return `Quiz Madrid Femenino Xtra n.º ${number}\n${resultSquares(answers)} ${hits}/${questions.length} · ${total(answers)} puntos\nRacha: ${plural(currentStreak(progress, number), "día", "días")}\nhttps://www.${SITE}`;
    };

    async function drawCard(): Promise<Blob> {
        const canvas = document.createElement("canvas");
        canvas.width = 1080;
        canvas.height = 1350;
        const ctx = canvas.getContext("2d")!;
        await Promise.all([document.fonts.load("700 60px Cinzel"), document.fonts.load("500 30px 'DM Sans'"), document.fonts.load("700 30px 'DM Sans'")]).catch(() => {});
        const gradient = ctx.createRadialGradient(540, 200, 40, 540, 600, 1100);
        gradient.addColorStop(0, "#16244a");
        gradient.addColorStop(1, "#050913");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 1080, 1350);
        ctx.strokeStyle = "#d4a843";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(60, 170); ctx.lineTo(60, 60); ctx.lineTo(170, 60);
        ctx.moveTo(1020, 1180); ctx.lineTo(1020, 1290); ctx.lineTo(910, 1290);
        ctx.stroke();
        const logo = new Image();
        logo.src = "/icon.webp";
        await logo.decode().then(() => ctx.drawImage(logo, 465, 95, 150, 150)).catch(() => {});
        const write = (text: string, y: number, font: string, color: string, spacing = "0px") => {
            ctx.font = font;
            ctx.fillStyle = color;
            ctx.textAlign = "center";
            if ("letterSpacing" in ctx) ctx.letterSpacing = spacing;
            ctx.fillText(text, 540, y);
        };
        const hits = answers.filter((item) => item.ok).length;
        write("QUIZ DEL DÍA", 345, "700 72px Cinzel, serif", "#d4a843", "6px");
        write(`REAL MADRID FEMENINO · N.º ${number}`, 402, "500 28px 'DM Sans', sans-serif", "rgba(230,235,245,0.7)", "4px");
        write(String(total(answers)), 655, "700 220px Cinzel, serif", "#ffffff");
        write(`PUNTOS DE ${MAX_POINTS}`, 715, "700 30px 'DM Sans', sans-serif", "#d4a843", "5px");
        const size = 112, gap = 26, left = (1080 - (size * answers.length + gap * (answers.length - 1))) / 2;
        answers.forEach((item, index) => {
            const x = left + index * (size + gap);
            ctx.fillStyle = item.ok ? "#1f9d6b" : "#b23a3a";
            ctx.beginPath();
            ctx.roundRect(x, 800, size, size, 16);
            ctx.fill();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 10;
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.beginPath();
            if (item.ok) { ctx.moveTo(x + 32, 858); ctx.lineTo(x + 50, 876); ctx.lineTo(x + 82, 836); }
            else { ctx.moveTo(x + 38, 838); ctx.lineTo(x + 74, 874); ctx.moveTo(x + 74, 838); ctx.lineTo(x + 38, 874); }
            ctx.stroke();
        });
        write(`${hits} de ${answers.length} aciertos`, 1010, "700 44px 'DM Sans', sans-serif", "#ffffff");
        write(`Racha: ${plural(currentStreak(progress, number), "día", "días")}`, 1072, "500 36px 'DM Sans', sans-serif", "rgba(230,235,245,0.8)");
        write(SITE, 1225, "700 34px 'DM Sans', sans-serif", "#d4a843");
        return new Promise((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error("canvas"))), "image/png"));
    }

    async function share() {
        const message = field("message");
        try {
            const blob = await drawCard();
            message.textContent = await shareImage(blob, `quiz-madrid-femenino-${number}.png`, shareText());
        } catch {
            message.textContent = "No se ha podido crear la imagen. Prueba a copiar el resultado.";
        }
    }
    async function copy() {
        try {
            await navigator.clipboard.writeText(shareText());
            field("message").textContent = "Resultado copiado.";
        } catch {
            field("message").textContent = "Tu navegador no permite copiar el resultado.";
        }
    }

    const actions: Record<string, () => void> = {
        daily: () => start("daily"),
        free: () => start("free"),
        next: () => (answers.length >= questions.length ? renderResult() : (void renderQuestion(), bringIntoView())),
        home: renderIntro,
        share: () => void share(),
        copy: () => void copy(),
    };
    root.querySelectorAll<HTMLButtonElement>("[data-do]").forEach((button) => {
        button.disabled = false;
        button.addEventListener("click", () => actions[button.dataset.do!]());
    });
    document.addEventListener("keydown", (event) => {
        if (root.dataset.state !== "play" || !startedAt || event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.target instanceof HTMLElement && event.target.closest("input, textarea, [contenteditable]")) return;
        const index = "1234".indexOf(event.key) >= 0 ? "1234".indexOf(event.key) : "abcd".indexOf(event.key.toLowerCase());
        if (index >= 0) field("options").querySelectorAll<HTMLButtonElement>("button")[index]?.click();
    });

    window.setInterval(() => {
        if (!root.isConnected) return;
        const seconds = Math.floor(msUntilNextQuiz() / 1000);
        field("countdown").textContent = [seconds / 3600, (seconds / 60) % 60, seconds % 60].map((part) => String(Math.floor(part)).padStart(2, "0")).join(":");
        if (root.dataset.state !== "play" && mode === "daily" && quizNumber() !== number) renderIntro();
    }, 1000);

    renderIntro();
}
