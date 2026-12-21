import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildQuizBank } from "../src/lib/quiz-bank";
import { QUIZ_TYPES, currentStreak, dailyQuiz, emptyProgress, finishDay, msUntilNextQuiz, pointsFor, questionsByIds, quizNumber, type Question } from "../src/lib/quiz";

const positions = ["Portera", "Defensa central", "Centrocampista", "Delantera"];
const players = Array.from({ length: 24 }, (_, index) => ({
    id_jugadora: index + 1, nombre: `Jugadora ${index + 1}`, slug: `jugadora-${index + 1}`, posicion: positions[index % 4], pais_origen: "España",
    season_info: { "2024/25": { id_categoria: 4, dorsal: index + 1 }, "2026/27": { id_categoria: 4, dorsal: 50 + index } },
    season_photos: { "2024/25": `https://fotos/${index + 1}-24.webp`, "2026/27": `https://fotos/${index + 1}-26.webp` },
}));
const totals = Object.fromEntries(players.map((player, index) => [String(player.id_jugadora), { partidos: 40 + index * 3, goles: 8 + index * 2, asistencias: 7 + index * 2 }]));
const game = (id: number, season: string, rm: number, rival: number) => ({
    id_partido: id, isPlayed: true, temporada_nombre: season, competicion_nombre: "Liga F", club_local: id % 2 ? "Real Madrid" : "Rival", club_visitante: id % 2 ? "Rival" : "Real Madrid",
    goles_rm: rm, goles_rival: rival, slug: `partido-${id}`, fecha: "2025-02-01", local_shield_url: "a", visitante_shield_url: "b",
});
const games = [game(1, "2024/25", 3, 1), game(2, "2024/25", 0, 0), game(3, "2024/25", 1, 2), game(4, "2026/27", 5, 0)];
const bank = buildQuizBank({ season: "2026/27", players, games, totals, previousClubs: { "1": "Club A" } });

test("cada pregunta incluye su respuesta una sola vez y opciones distintas", () => {
    for (const type of QUIZ_TYPES) {
        assert.ok(bank.questions[type].length > 0, type);
        for (const question of bank.questions[type] as Question[]) {
            assert.equal(new Set(question.options).size, type === "duelo" ? 2 : 4, question.id);
            assert.ok(question.options.includes(question.answer), question.id);
        }
    }
});

test("el quiz solo usa temporadas terminadas", () => {
    assert.equal(bank.until, "2024/25");
    assert.ok(bank.questions.dorsal.every((question) => question.season < "2026/27"));
    assert.ok(!bank.questions.partido.some((question) => question.id === "partido-4"));
    assert.ok(Object.values(bank.players).every((player) => player.photo.endsWith("-24.webp")));
});

test("el resultado del partido se muestra en orden local - visitante", () => {
    assert.equal(bank.questions.partido.find((question) => question.id === "partido-1")!.answer, "3-1");
    assert.equal(bank.questions.partido.find((question) => question.id === "partido-3")!.answer, "1-2");
});

test("en los duelos gana quien tiene la cifra más alta", () => {
    const key = { goles: "goals", asistencias: "assists", partidos: "games" } as const;
    for (const question of bank.questions.duelo) {
        const other = question.options.find((id) => id !== question.answer)!;
        assert.ok(bank.players[question.answer][key[question.metric]] > bank.players[other][key[question.metric]]);
    }
});

test("el quiz diario es igual para todos, no repite protagonista y se puede recuperar", () => {
    for (let number = 1; number <= 60; number++) {
        const quiz = dailyQuiz(bank, number);
        assert.deepEqual(quiz.map((question) => question.type), [...QUIZ_TYPES]);
        assert.deepEqual(quiz, dailyQuiz(bank, number));
        const names = quiz.flatMap((question) => (question.type === "partido" ? [] : question.type === "duelo" ? question.options : [question.answer]));
        assert.equal(new Set(names).size, names.length);
        assert.deepEqual(questionsByIds(bank, quiz.map((question) => question.id)), quiz);
    }
    assert.equal(questionsByIds(bank, ["no-existe"]), null);
});

test("el día cambia a medianoche en la península, también con cambio de hora", () => {
    assert.equal(quizNumber(new Date("2026-12-21T22:59:59Z")), 1);
    assert.equal(quizNumber(new Date("2026-12-21T23:00:00Z")), 2);
    for (const at of ["2026-12-21T12:00:00Z", "2027-03-27T23:30:00Z", "2027-10-30T22:30:00Z", "2027-07-01T09:15:20Z"]) {
        const now = new Date(at);
        const next = new Date(now.getTime() + msUntilNextQuiz(now));
        assert.equal(quizNumber(next), quizNumber(now) + 1, at);
        assert.equal(quizNumber(new Date(next.getTime() - 1000)), quizNumber(now), at);
    }
});

test("puntos y racha", () => {
    assert.equal(pointsFor(true, 0, true), 150);
    assert.equal(pointsFor(true, 20_000, true), 100);
    assert.equal(pointsFor(true, 0, false), 100);
    assert.equal(pointsFor(false, 0, true), 0);
    const first = finishDay(emptyProgress(), 5, 300);
    const second = finishDay(first, 6, 200);
    assert.deepEqual([second.streak, second.best, second.played, second.record], [2, 2, 2, 300]);
    assert.equal(finishDay(second, 6, 700), second);
    assert.equal(currentStreak(second, 8), 0);
    assert.equal(finishDay(second, 8, 100).streak, 1);
});

test("la página del quiz no llama al servidor durante la partida", () => {
    assert.doesNotMatch(readFileSync("src/lib/quiz-game.ts", "utf8"), /fetch\(|\/api\//);
    assert.match(readFileSync("src/utils/quiz.ts", "utf8"), /cached\(`quiz:banco-v3:/);
    assert.doesNotMatch(readFileSync("astro.config.mjs", "utf8"), /quiz/);
});
