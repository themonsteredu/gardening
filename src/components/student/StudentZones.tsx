import { letters } from "@/components/GardenZones";
import type { Seat, Zone } from "@/lib/florist";
import s from "./StudentZones.module.css";

type Props = {
  zones: Zone[];
  members: Seat[];
  owned: Seat[];
  current?: number;
  busy: boolean;
  error: string;
  adding: boolean;
  onAdd: () => void;
  picks: number[];
  onToggle: (i: number) => void;
  onEnter: (seat: Seat) => void;
  onReserve: () => void;
};

export function StudentZones({
  zones, members, owned, current, busy, error, adding,
  onAdd, picks, onToggle, onEnter, onReserve,
}: Props) {
  const slots = zones.map((z, i) => ({
    title: z.name, open: !!z.outline, seat: members.find(m => m.zone === i),
  }));
  const available = slots.some(v => v.open && !v.seat);
  const conflict = picks.some(i => slots[i].seat);
  const initial = owned.length === 0;
  return (
    <section className={s.panel} aria-label="내 담당 구역">
      {!initial && (
        <div className={s.tabs}>
          <strong>내 구역</strong>
          {owned.map(seat => (
            <button key={seat.zone} type="button"
              aria-label={letters[seat.zone] + " 구역 꾸미기"}
              aria-pressed={current === seat.zone}
              disabled={busy}
              onClick={() => onEnter(seat)}>
              <b>{letters[seat.zone]}</b>
              <span>{seat.plan ? "✓ 제출" : "미제출"}</span>
            </button>
          ))}
          {(available || adding) && (
            <button type="button" className={s.add} disabled={busy}
              aria-label={adding ? "구역 추가 취소" : "구역 추가"}
              aria-expanded={adding} onClick={onAdd}>
              {adding ? "취소" : "＋ 구역 추가"}
            </button>
          )}
        </div>
      )}
      {(initial || adding) && (
        <div className={s.pick}>
          <strong>{initial ? "맡을 구역을 모두 골라요" : "더 맡을 구역을 골라요"}</strong>
          <div className={s.zones}>
            {slots.map(({ title, open, seat }, i) => {
              const picked = picks.includes(i);
              return (
                <button key={i} type="button"
                  aria-label={letters[i] + " 구역 선택"}
                  aria-pressed={picked && !seat}
                  aria-describedby={"zone-owner-" + i}
                  disabled={busy || !open || (!!seat && !picked)}
                  onClick={() => onToggle(i)}>
                  <b>{letters[i]}{picked && !seat ? " ✓" : ""}</b>
                  <span id={"zone-owner-" + i}>
                    {!open ? "준비 중" : seat?.mine ? "내 구역" : seat ? seat.nickname + " 담당" : title}
                  </span>
                </button>
              );
            })}
          </div>
          <div className={s.footer}>
            <span role="status">
              {conflict ? "이미 맡은 구역을 눌러 선택을 해제해 주세요."
                : !available ? "빈 구역이 없어요."
                  : picks.length ? picks.map(i => letters[i]).join(" · ") + " 구역을 각각 꾸미고 제출해요."
                    : "여러 곳을 고를 수 있어요."}
            </span>
            <button type="button" disabled={busy || !picks.length || conflict} onClick={onReserve}>
              {busy ? "확인 중…" : !picks.length ? "구역을 골라 주세요"
                : "선택한 " + picks.length + "개 구역 " + (initial ? "꾸미기" : "추가하기")}
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
        </div>
      )}
    </section>
  );
}
