import { places, quota, type Plan, type Seat } from "./florist";

// Polling may reorder members and JSON keys. The item order inside a plan
// is significant because it controls which plants are drawn on top.
function memberRevision({ seat, zone, nickname, plan }: Seat) {
  return JSON.stringify([seat, zone, nickname, plan], (_, value: unknown) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return value;
    const fields = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(fields).sort().map((key) => [key, fields[key]]),
    );
  });
}

export function reviewTeams(seats: Seat[]) {
  const groups = Array.from({ length: quota }, (_, team) => {
    const assigned = seats.filter((member) => member.seat === team);
    const members = assigned
      .filter(
        ({ zone }) => Number.isInteger(zone) && zone >= 0 && zone < places.length,
      )
      .sort((a, b) => a.zone - b.zone);
    const plans: Plan[] = [];
    for (const [i, { zone, plan }] of members.entries()) {
      // Do not choose a winner when a slot has conflicting owners.
      if (members[i - 1]?.zone === zone || members[i + 1]?.zone === zone)
        continue;
      if (plan?.place === zone && Array.isArray(plan.items) && plan.items.length)
        plans.push(plan);
    }
    const ready = assigned.length > 0 && plans.length === assigned.length;
    return { team, members, plans, ready };
  });
  const submitted = groups.reduce(
    (count, group) => count + group.plans.length,
    0,
  );
  const total = seats.length;
  const ready = total > 0 && submitted === total;
  // Compare this snapshot locally only. It contains the full class roster.
  const revision = "[" + seats.map(memberRevision).sort().join(",") + "]";
  return { groups, ready, total, submitted, revision };
}

// Use the same valid, unambiguous plans as the film renderer. Unsubmitted
// reservations and activity in other teams do not change the teacher's cut.
export function filmReview(group: ReturnType<typeof reviewTeams>["groups"][number]) {
  const seats = group.members.filter(member =>
    group.plans.some(plan => plan.place === member.zone),
  );
  return {
    seats,
    revision: JSON.stringify([group.team, ...seats.map(memberRevision)]),
  };
}
