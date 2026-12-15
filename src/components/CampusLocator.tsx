"use client";
import { useId } from "react";
import s from "./CampusLocator.module.css";

// Keep the same north-up coordinate system as the 820 × 680 aerial reference.
// Pin anchors, not inferred garden shapes, identify the six views.
const pins = [
  [319, 337],
  [557, 277],
  [208, 212],
  [235, 406],
  [366, 410],
  [485, 395],
];
const labels = [
  [362, 219, "운동장"],
  [554, 201, "체육관"],
  [419, 363, "본관"],
  [448, 451, "별관"],
] as const;
const origin = (x: number, y: number) => ({
  left: ((x - 125) / 560) * 100 + "%",
  top: ((y - 62) / 456) * 100 + "%",
});

const trees = [
  [190, 143, 9],
  [202, 161, 10],
  [206, 178, 13],
  [201, 192, 9],
  [204, 214, 12],
  [208, 236, 11],
  [210, 254, 10],
  [211, 274, 12],
  [212, 296, 8],
  [218, 308, 11],
  [220, 324, 13],
  [230, 340, 14],
  [241, 350, 10],
  [221, 138, 11],
  [248, 134, 8],
  [267, 131, 12],
  [282, 130, 8],
  [361, 122, 8],
  [421, 117, 6],
  [452, 111, 7],
  [485, 111, 11],
  [502, 106, 7],
  [530, 102, 8],
  [550, 102, 7],
  [573, 96, 9],
  [587, 96, 11],
  [599, 104, 11],
  [601, 118, 10],
  [601, 132, 9],
  [605, 152, 6],
  [606, 191, 6],
  [608, 208, 8],
  [610, 229, 9],
  [612, 244, 8],
  [585, 277, 8],
  [585, 289, 14],
  [576, 302, 10],
  [589, 311, 8],
  [597, 287, 9],
  [264, 407, 6],
  [292, 404, 7],
  [314, 401, 7],
  [337, 401, 9],
  [359, 397, 10],
  [378, 397, 8],
  [393, 395, 7],
  [434, 392, 8],
  [447, 388, 6],
  [467, 387, 9],
  [482, 383, 6],
  [501, 382, 8],
  [517, 381, 7],
  [256, 486, 9],
  [272, 490, 8],
  [552, 456, 7],
  [603, 451, 6],
];

function SitePlan() {
  const prefix = useId();
  const url = (id: string) => "url(#" + prefix + id + ")";
  return (
    <svg
      className={s.plan}
      viewBox="125 62 560 456"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern
          id={prefix + "field"}
          width="17"
          height="19"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="2" cy="3" r=".75" fill="#b08e54" opacity=".3" />
          <circle cx="12" cy="11" r="1" fill="#ffffe9" opacity=".4" />
        </pattern>
        <pattern
          id={prefix + "roof"}
          width="9"
          height="9"
          patternUnits="userSpaceOnUse"
        >
          <rect width="9" height="9" fill="#78a596" />
          <path d="M0 0V10M3 0V10" stroke="#f9fff8" opacity=".2" />
        </pattern>
        <pattern
          id={prefix + "awning"}
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
        >
          <rect width="8" height="8" fill="#729c75" />
          <rect width="4" height="8" fill="#e6edcf" />
        </pattern>
        <g id={prefix + "tree"}>
          <circle cx="2.7" cy="3.2" r="10.7" fill="#395a40" opacity=".14" />
          <path
            d="M-10 2Q-12 -2 -8 -5Q-8 -9 -3 -9Q0 -12 4 -9Q9 -10 9 -4Q13 0 9 5Q7 10 1 10Q-4 12 -7 7Q-11 7 -10 2"
            fill="currentColor"
          />
          <path
            d="M-7 -2Q-8 -6 -4 -6Q1 -11 4 -5Q8 -4 5 0Q3 4 -1 2Q-5 5 -7 -2"
            fill="#eff199"
            opacity=".38"
          />
          <path
            d="M-5 0L-1 -4M3 3L2 6"
            stroke="#fff9b4"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity=".45"
          />
        </g>
      </defs>
      <rect x="125" y="62" width="560" height="456" fill="#f5f3eb" />
      {/* Quiet adjacent blocks frame the school boundary. */}
      <g
        fill="#e2e4db"
        stroke="#d6d9d1"
        strokeWidth="1"
        transform="rotate(-5.7 410 290)"
      >
        <path d="M82 37H313V77H82ZM89 106H166V213H89ZM80 226H166V319H80ZM78 333H166V469H78ZM81 502H280V564H81ZM296 502H588V567H296ZM643 32H767V78H643ZM643 106H779V210H643ZM643 222H782V468H643ZM643 502H782V596H643ZM322 29H445V77H322ZM458 32H627V77H458Z" />
        <path
          fill="#eff0e8"
          d="M119 113H158V154H119ZM116 160H159V184H116ZM125 191H158V209H125ZM116 234H155V267H116ZM116 275H160V309H116ZM118 340H157V377H118ZM111 390H163V430H111ZM112 437H150V461H112ZM156 511H205V560H156ZM214 511H254V550H214ZM318 509H355V557H318ZM365 509H414V556H365ZM466 512H505V550H466ZM521 511H568V550H521ZM648 114H681V159H648ZM653 168H689V201H653ZM652 231H696V271H652ZM650 283H686V302H650ZM655 313H686V364H655ZM652 376H680V411H652ZM648 414H680V461H648ZM459 34H491V73H459ZM504 36H554V72H504ZM566 40H610V72H566Z"
        />
        <path
          d="M122 91H694M178 48V558M636 47V548M102 486H696"
          stroke="#dedecf"
          strokeDasharray="7 5"
          strokeWidth="1.6"
          fill="none"
        />
      </g>
      <path
        d="M182 144Q181 133 195 131L581 90Q599 89 602 108L613 245L606 331L614 445Q615 464 595 466L232 501Q216 502 215 483Z"
        fill="#dad9c8"
        stroke="#b7bdb2"
        strokeWidth="2"
      />
      <path
        d="M201 141L589 99L598 135L500 149L543 297L231 330Z"
        fill="#efdcba"
      />
      <path
        d="M201 141L589 99L598 135L500 149L543 297L231 330Z"
        fill={url("field")}
      />
      <path
        d="M200 142L225 331L233 355M209 133L298 124M414 114L592 96L605 244M575 273L584 319M254 408L392 394M430 392L520 380"
        fill="none"
        stroke="#adbf91"
        strokeWidth="11"
      />
      <g transform="translate(228 364) rotate(-5.7)">
        <path d="M0 40H361V86H0Z" fill="#e7e4d7" />
        <path d="M18 44H162V54H18ZM197 44H285V54H197Z" fill="#b9c9a2" />
        <path d="M20 57H337M18 80H339" stroke="#d6d2bf" strokeWidth="1.4" />
        <path
          d="M180 27V105M339 -189V-25H31"
          fill="none"
          stroke="#7c8f85"
          strokeWidth="14"
        />
        <path
          d="M180 27V105M339 -189V-25H31"
          fill="none"
          stroke="#f3f3e4"
          strokeWidth="9"
        />
        <g fill="#50614f" opacity=".22" transform="translate(3 6)">
          <rect width="359" height="40" />
          <rect x="115" y="89" width="190" height="39" />
          <rect x="305" y="-181" width="72" height="104" />
          <rect x="20" y="-36" width="308" height="19" />
        </g>
        <g stroke="#64877c" strokeWidth="1.4" fill={url("roof")}>
          <rect width="359" height="40" rx="2" />
          <rect x="115" y="89" width="190" height="39" rx="2" />
          <rect x="305" y="-181" width="72" height="104" rx="3" />
        </g>
        <g fill="none" stroke="#dcebe1" strokeWidth="1.6">
          <path d="M4 4H355V36H4ZM119 93H301V124H119ZM309 -177H373V-81H309Z" />
          <path d="M142 4V36M287 4V36M311 -167H373M311 -91H373" opacity=".5" />
        </g>
        <path d="M20 -36H328V-17H20Z" fill={url("awning")} stroke="#90a88b" />
        <path d="M20 -25H328" stroke="#ffffff" strokeWidth="2" />
        <path
          d="M160 -41H189V-13H160Z"
          fill="#7d9e83"
          stroke="#eef2e8"
          strokeWidth="2"
        />
        <g fill="#bfcbbe" stroke="#f7f8ec" strokeWidth="2">
          <path d="M31 82H103V112H31ZM46 117H101V129H46ZM-17 65H0V121H-17Z" />
        </g>
      </g>
      {trees.map(([x, y, r], i) => (
        <use
          key={i}
          href={"#" + prefix + "tree"}
          color={["#60916b", "#8eab69", "#749974", "#91ad73"][i % 4]}
          transform={`translate(${x} ${y}) scale(${r / 10})`}
        />
      ))}
    </svg>
  );
}

export function CampusLocator({
  selected,
  onPick,
  names,
  compact = false,
}: {
  selected: number;
  onPick: (i: number) => void;
  names: string[];
  compact?: boolean;
}) {
  return (
    <div
      className={s.map}
      role="group"
      aria-label="봉선중학교 공간 지도"
      data-compact={compact}
    >
      <SitePlan />
      {labels.map(([x, y, name]) => (
        <span
          key={name}
          className={s.label}
          data-field={name === "운동장"}
          style={origin(x, y)}
        >
          {name}
        </span>
      ))}
      <span aria-label="위쪽이 북쪽" className={s.north}>
        N
        <svg width="15" height="18" viewBox="0 0 15 18" aria-hidden="true">
          <path d="M7.5 0L15 18L7.5 14L0 18Z" fill="currentColor" />
          <path d="M7.5 0V14L15 18Z" fill="#7d988c" />
        </svg>
      </span>
      {pins.map(([x, y], i) => {
        const letter = "ABCDEF"[i],
          caption = letter + " · " + names[i];
        return (
          <button
            key={letter}
            type="button"
            aria-label={caption}
            title={caption}
            aria-pressed={selected === i}
            className={s.pin}
            style={origin(x, y)}
            onClick={() => onPick(i)}
          >
            <span>{letter}</span>
          </button>
        );
      })}
    </div>
  );
}
