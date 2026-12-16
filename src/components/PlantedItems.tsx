import {
  groundAsset,
  groundSize,
  groundAnchor,
  itemScale,
} from "@/lib/campus-tour";
import { asset, isTree, isGravel, type Plan } from "@/lib/florist";
import s from "./CampusWalk.module.css";
const pct = (n: number) => n * 100 + "%";

export function PlantedItems({
  items,
  active = -1,
  grounded = false,
}: {
  items: Plan["items"];
  active?: number;
  grounded?: boolean;
}) {
  return items.map((item, i) => {
    const size = grounded ? groundSize(item) : itemScale(item);
    const yAnchor = grounded ? groundAnchor(item.kind) : 0.5;
    const gravel = isGravel(item.kind);
    return (
      <span
        className={s.plant}
        data-idx={i}
        data-gravel={gravel}
        data-tree={isTree(item.kind)}
        data-grounded={grounded}
        data-selected={active === i}
        key={i}
        style={{
          left: pct(item.x),
          top: pct(item.y),
          height: pct(size),
          width: grounded ? "auto" : pct(size),
          transform: "translate(-50%,-" + pct(yAnchor) + ")",
          zIndex: gravel ? 1 : 2 + Math.round(item.y * 1000),
        }}
      >
        <i
          data-kind={item.kind}
          style={
            {
              backgroundImage:
                "url(" + (grounded ? groundAsset : asset)(item.kind) + ")",
              "--base": pct(yAnchor),
              transformOrigin: "50% " + pct(yAnchor),
              transform: "rotate(" + (item.rotation ?? 0) + "deg)",
            } as React.CSSProperties
          }
        />
      </span>
    );
  });
}
