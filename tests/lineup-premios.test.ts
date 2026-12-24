import assert from "node:assert/strict";
import test from "node:test";
import { FORMATIONS, decodeLineup, encodeLineup, lineOf, refit, slotsFor } from "../src/lib/lineup";
import { AWARDS, EDITION, phaseAt, voteRows } from "../src/lib/premios";

test("todos los dibujos tienen once puestos, una portera y ninguno repetido", () => {
    for (const formation of FORMATIONS) {
        const slots = slotsFor(formation);
        assert.equal(slots.length, 11, formation);
        assert.equal(slots.filter((slot) => slot.line === "portera").length, 1, formation);
        assert.equal(new Set(slots.map((slot) => `${slot.x}-${slot.y}`)).size, 11, formation);
    }
});

test("al cambiar de dibujo no se pierde ninguna jugadora", () => {
    const picks = Array.from({ length: 11 }, (_, index) => String(index));
    for (const from of FORMATIONS) for (const to of FORMATIONS) {
        const next = refit(picks, slotsFor(from), slotsFor(to));
        assert.deepEqual([...next].sort(), [...picks].sort(), `${from} a ${to}`);
        assert.equal(next[0], "0");
    }
});

test("el enlace compartido recupera el once y descarta lo que no es válido", () => {
    const state = { formation: "4-4-2", picks: ["1.25", null, "46.26", ...Array(8).fill(null)], title: "Mi once & más" };
    assert.deepEqual(decodeLineup(`#${encodeLineup(state)}`), state);
    assert.equal(decodeLineup("#f=9-9-9&j=1.25"), null);
    assert.deepEqual(decodeLineup("#f=4-3-3&j=1.25_1.26_<b>")?.picks.filter(Boolean), ["1.25"]);
});

test("las posiciones de la base de datos se asignan a su línea", () => {
    assert.deepEqual(["Portera", "Lateral izquierda", "Defensa central", "Centrocampista", "Extremo", "Delantera"].map(lineOf),
        ["portera", "defensa", "defensa", "centrocampista", "delantera", "delantera"]);
});

test("los premios tienen las ocho categorías con sus nominados", () => {
    assert.deepEqual(AWARDS.map((award) => [award.id, award.nominees.length]), [
        ["jugadora", 5], ["revelacion", 5], ["portera", 3], ["defensa", 3], ["centrocampista", 3], ["delantera", 3], ["gol", 5], ["partido", 4],
    ]);
    for (const award of AWARDS) assert.equal(new Set(award.nominees).size, award.nominees.length, award.id);
});

test("solo se aceptan votos a nominados y dentro del plazo", () => {
    assert.deepEqual(voteRows({ votes: { jugadora: "46", gol: "598", partido: 316 } }), [
        { category_id: "jugadora-2026", candidate_id: "46" }, { category_id: "gol-2026", candidate_id: "598" }, { category_id: "partido-2026", candidate_id: "316" },
    ]);
    assert.equal(voteRows({ votes: { gol: "1" } }), null);
    assert.deepEqual(voteRows({ votes: { otra: "46" } }), []);
    assert.deepEqual(voteRows(null), []);
    assert.equal(phaseAt(Date.parse(EDITION.opens) - 1), "before");
    assert.equal(phaseAt(Date.parse(EDITION.opens)), "open");
    assert.equal(phaseAt(Date.parse(EDITION.closes) + 1), "closed");
});
