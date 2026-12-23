import { expect, it } from "vitest";
import type { Plan, Seat } from "./florist";
import { filmReview, reviewTeams } from "./team-review";

function plan(place: number, kind = 0): Plan {
  return {
    place, mood: 0, x: 0, y: 0, w: 1, h: 1,
    items: [{ kind, size: 0.2, x: 0.5, y: 0.6 }],
  };
}

function member(seat: number, zone: number, saved?: Plan): Seat {
  return { seat, zone, nickname: "새싹", plan: saved };
}

it("keeps all five teams and never opens an empty class", () => {
  const result = reviewTeams([]);
  expect(result).toMatchObject({ ready: false, total: 0, submitted: 0 });
  expect(result.groups).toEqual(
    [0, 1, 2, 3, 4].map(team => ({ team, members: [], plans: [], ready: false })),
  );
});

it("reviews only occupied zones, ordered within their own team", () => {
  const seats = [member(4, 5, plan(5)), member(0, 5, plan(5, 2)), member(4, 1, plan(1))];
  const original = structuredClone(seats);
  const result = reviewTeams(seats);
  expect(result).toMatchObject({ ready: true, total: 3, submitted: 3 });
  expect(result.groups[4]).toEqual({
    team: 4, members: [seats[2], seats[0]], plans: [plan(1), plan(5)], ready: true,
  });
  expect(result.groups[0].plans).toEqual([plan(5, 2)]);
  expect(result.groups[1].ready).toBe(false);
  expect(seats).toEqual(original);
});

it("requires a nonempty submission for the member's assigned zone", () => {
  const result = reviewTeams([
    member(0, 0, plan(0)), member(1, 0, plan(0)),
    member(1, 1), member(1, 2, { ...plan(2), items: [] }), member(1, 3, plan(2)),
  ]);
  expect(result).toMatchObject({ ready: false, total: 5, submitted: 2 });
  expect(result.groups[0].ready).toBe(true);
  expect(result.groups[1]).toMatchObject({ ready: false, plans: [plan(0)] });
});

it("tracks completion separately from the selected team’s submitted film zones", () => {
  const a = member(0, 0, plan(0));
  const c = member(0, 2);
  const first = reviewTeams([a]);
  expect(first.ready).toBe(true);
  const pending = reviewTeams([a, c]);
  expect(pending).toMatchObject({ ready: false, total: 2, submitted: 1 });
  expect(pending.revision).not.toBe(first.revision);
  const cut = filmReview(pending.groups[0]);
  expect(cut.seats).toEqual([a]);
  expect(cut.revision).toBe(filmReview(first.groups[0]).revision);
  const elsewhere = reviewTeams([a, c, member(2, 1, plan(1))]);
  expect(filmReview(elsewhere.groups[0]).revision).toBe(cut.revision);
  expect(filmReview(elsewhere.groups[2]).revision).not.toBe(cut.revision);
  const done = reviewTeams([{ ...c, plan: plan(2) }, a]);
  expect(done).toMatchObject({ ready: true, total: 2, submitted: 2 });
  expect(done.groups[0].plans).toEqual([plan(0), plan(2)]);
  expect(filmReview(done.groups[0]).revision).not.toBe(cut.revision);
  const revised = reviewTeams([member(0, 0, plan(0, 2)), c]);
  expect(filmReview(revised.groups[0]).revision).not.toBe(cut.revision);
});

it("rejects duplicate reservations even when both have submitted", () => {
  const seats = [member(1, 2, plan(2)), member(1, 2, plan(2, 1))];
  const result = reviewTeams(seats);
  expect(result).toMatchObject({ ready: false, submitted: 0 });
  expect(result.groups[1].ready).toBe(false);
  expect(reviewTeams([...seats].reverse()).revision).toBe(result.revision);
});

it("does not silently ignore an invalid assignment when deciding readiness", () => {
  for (const index of [-1, 0.5, 6, NaN]) {
    const valid = member(1, 0, plan(0));
    const invalidZone = reviewTeams([valid, member(1, index, plan(index))]);
    expect(invalidZone).toMatchObject({ ready: false, submitted: 1 });
    expect(invalidZone.groups[1].ready).toBe(false);
    expect(reviewTeams([valid, member(index, 1, plan(1))]).ready).toBe(false);
  }
  expect(reviewTeams([member(5, 0, plan(0))]).ready).toBe(false);
});

it("ignores polling order, nested key order and the viewer's own seat flag", () => {
  const first = member(0, 0, plan(0));
  const second = member(4, 5);
  const reordered = {
    items: [{ x: 0.5, y: 0.6, size: 0.2, kind: 0 }],
    h: 1, w: 1, y: 0, x: 0, mood: 0, place: 0,
  };
  expect(reviewTeams([second, { ...first, plan: reordered, mine: true }]).revision)
    .toBe(reviewTeams([{ ...first, mine: false }, second]).revision);
});

it("invalidates a previous review on roster changes and edits within a saved plan", () => {
  const saved = plan(1);
  const current = member(2, 1, saved);
  const { revision } = reviewTeams([current]);
  const edited = { ...saved, items: [{ ...saved.items[0], rotation: 15 }] };
  for (const update of [
    [], [current, member(2, 3)], [{ ...current, nickname: "꽃" }],
    [{ ...current, seat: 1 }], [{ ...current, zone: 3 }],
    [member(2, 1)], [member(2, 1, edited)],
    [member(2, 1, { ...saved, mood: 1 })],
  ]) expect(reviewTeams(update).revision).not.toBe(revision);
});
