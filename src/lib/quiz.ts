export const QUIZ_TYPES = ["foto", "dorsal", "duelo", "partido", "pistas"] as const;
export type QuizType = (typeof QUIZ_TYPES)[number];
export const SECONDS = 20;
export const BASE_POINTS = 100;
export const SPEED_POINTS = 50;
export const MAX_POINTS = QUIZ_TYPES.length * (BASE_POINTS + SPEED_POINTS);
export const METRICS = { goles: "goles", asistencias: "asistencias", partidos: "partidos" } as const;
export type Metric = keyof typeof METRICS;

const FIRST_DAY = Date.UTC(2026, 11, 21) / 86_400_000;

export interface QuizPlayer {
    name: string;
    slug: string;
    photo: string;
    position: string;
    games: number;
    goals: number;
    assists: number;
}
interface PlayerQuestion { id: string; answer: string; options: string[] }
export interface PhotoQuestion extends PlayerQuestion { type: "foto" }
export interface NumberQuestion extends PlayerQuestion { type: "dorsal"; number: number; season: string }
export interface DuelQuestion extends PlayerQuestion { type: "duelo"; metric: Metric }
export interface ClueQuestion extends PlayerQuestion { type: "pistas"; clues: string[] }
export interface MatchQuestion extends PlayerQuestion {
    type: "partido"; home: string; away: string; homeCrest: string; awayCrest: string;
    date: string; competition: string; season: string; slug: string;
}
export type Question = PhotoQuestion | NumberQuestion | DuelQuestion | ClueQuestion | MatchQuestion;

export interface QuizBank {
    until: string;
    players: Record<string, QuizPlayer>;
    questions: {
        foto: PhotoQuestion[]; dorsal: NumberQuestion[]; duelo: DuelQuestion[]; partido: MatchQuestion[]; pistas: ClueQuestion[];
    };
}

export interface Answer { pick: string | null; ok: boolean; points: number }
export interface QuizProgress {
    streak: number; best: number; played: number; record: number; last: number;
    day?: { number: number; ids: string[]; answers: Answer[]; clock: boolean; startedAt?: number };
}
export const emptyProgress = (): QuizProgress => ({ streak: 0, best: 0, played: 0, record: 0, last: 0 });

const madridParts = (at: Date) => {
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    }).formatToParts(at);
    const get = (type: string) => Number(parts.find((part) => part.type === type)!.value);
    return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute"), second: get("second") };
};

export function quizNumber(at: Date = new Date()): number {
    const { year, month, day } = madridParts(at);
    return Math.max(1, Date.UTC(year, month - 1, day) / 86_400_000 - FIRST_DAY + 1);
}

export function msUntilNextQuiz(at: Date = new Date()): number {
    const { hour, minute, second } = madridParts(at);
    let ms = (86_400 - hour * 3600 - minute * 60 - second) * 1000 - at.getMilliseconds();
    const landing = madridParts(new Date(at.getTime() + ms)).hour;
    if (landing === 1) ms -= 3_600_000;
    if (landing === 23) ms += 3_600_000;
    return ms;
}

function pick(bank: QuizBank, startFor: (type: QuizType, length: number) => number): Question[] {
    const used = new Set<string>();
    const chosen: Question[] = [];
    for (const type of QUIZ_TYPES) {
        const list = bank.questions[type] as Question[];
        if (list.length === 0) continue;
        const start = startFor(type, list.length);
        const protagonists = (question: Question) => (question.type === "duelo" ? question.options : [question.answer]);
        let question = list[start];
        for (let step = 0; step < list.length; step++) {
            const candidate = list[(start + step) % list.length];
            if (candidate.type === "partido" || !protagonists(candidate).some((id) => used.has(id))) { question = candidate; break; }
        }
        if (question.type !== "partido") protagonists(question).forEach((id) => used.add(id));
        chosen.push(question);
    }
    return chosen;
}

export const dailyQuiz = (bank: QuizBank, number: number): Question[] => pick(bank, (_, length) => (number - 1) % length);
export const randomQuiz = (bank: QuizBank, random: () => number = Math.random): Question[] =>
    pick(bank, (_, length) => Math.floor(random() * length));

export function questionsByIds(bank: QuizBank, ids: string[]): Question[] | null {
    const all = new Map(QUIZ_TYPES.flatMap((type) => (bank.questions[type] as Question[]).map((question) => [question.id, question] as const)));
    const found = ids.map((id) => all.get(id));
    return found.length > 0 && found.every(Boolean) ? (found as Question[]) : null;
}

export function pointsFor(ok: boolean, elapsedMs: number, clock: boolean): number {
    if (!ok) return 0;
    if (!clock) return BASE_POINTS;
    const left = Math.min(1, Math.max(0, 1 - elapsedMs / (SECONDS * 1000)));
    return BASE_POINTS + Math.round(SPEED_POINTS * left);
}

export const currentStreak = (progress: QuizProgress, number: number): number =>
    progress.last >= number - 1 ? progress.streak : 0;

export function finishDay(progress: QuizProgress, number: number, points: number): QuizProgress {
    if (progress.last === number) return progress;
    const streak = currentStreak(progress, number) + 1;
    return {
        ...progress, streak, last: number,
        best: Math.max(progress.best, streak),
        played: progress.played + 1,
        record: Math.max(progress.record, points),
    };
}

export const resultSquares = (answers: Answer[]): string => answers.map((answer) => (answer.ok ? "🟩" : "🟥")).join("");
