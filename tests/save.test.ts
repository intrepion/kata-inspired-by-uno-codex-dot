import { it, expect } from "vitest";
import { newMatch, act } from "../src/engine";
import { decode, encode } from "../src/save";
it("resumes a drawn choice and rejects corrupted pack identities", () => {
  let s = newMatch(2);
  s = act(s, 0, { type: "draw" });
  expect(decode(encode(s))).toEqual(s);
  const bad = structuredClone(s);
  bad.deck[0] = bad.deck[1];
  expect(decode(JSON.stringify(bad))).toBeNull();
  expect(decode("{")).toBeNull();
  expect(decode(JSON.stringify({ ...s, version: 2 }))).toBeNull();
});
it("rejects mixed numeric/string IDs duplicating a canonical identity", () => {
  const s = newMatch(3);
  const bad = JSON.parse(encode(s));
  bad.deck[0] = { ...bad.deck[1], id: String(bad.deck[1].id) };
  expect(decode(JSON.stringify(bad))).toBeNull();
});
it("rejects a nonwild top discard with a different active spectrum", () => {
  const s = newMatch(3);
  s.active = s.active === "mint" ? "gold" : "mint";
  expect(decode(encode(s))).toBeNull();
});

it("rejects impossible turn metadata without mutating the valid save", () => {
  const valid = newMatch(29);
  const raw = encode(valid);
  const malformed = [
    { current: 3 },
    { direction: 0 },
    { phase: "waiting" },
    { round: 0 },
    { revision: -1 },
    { blocked: 4 },
    { declared: true },
    { scores: [250, 0, 0] },
    { scores: [0, -1, 0] },
    { winner: 1 },
    { drawn: valid.hands[0][0].id },
    { log: ["x".repeat(201)] },
  ];
  for (const patch of malformed) {
    expect(
      decode(JSON.stringify({ ...valid, ...patch })),
      JSON.stringify(patch),
    ).toBeNull();
  }
  expect(decode(raw)).toEqual(valid);
});

it("rejects changed card faces even when all canonical IDs are present", () => {
  const valid = newMatch(34);
  const original = encode(valid);
  const card = valid.deck[0];
  for (const patch of [
    { kind: card.kind === "number" ? "reverse" : "number" },
    { spectrum: card.spectrum === "coral" ? "mint" : "coral" },
    { value: card.value + 1 },
  ]) {
    const changed = { ...card, ...patch };
    expect(
      decode(
        JSON.stringify({ ...valid, deck: [changed, ...valid.deck.slice(1)] }),
      ),
    ).toBeNull();
  }
  expect(decode(original)).toEqual(valid);
});

it("rejects impossible drawn cards, misplaced challenges and invalid winners",()=>{
 const s=newMatch(20);
 for(const patch of [
   {winner:5},
   {phase:"drawn",drawn:s.deck[0].id},
   {challenge:{offender:2,illegal:false,pendingWin:false}},
   {phase:"round",winner:null,blocked:1},
   {phase:"round",winner:0},
 ])expect(decode(JSON.stringify({...s,...patch}))).toBeNull();
});
