import { useRef, useState } from "react";
import { classCodePattern, normalizeClassCode } from "@/lib/class-code";

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (code: string) => void;
  autoFocus?: boolean;
  disabled?: boolean;
  hint?: string;
  demo?: { code: string; label: string };
};

export function ClassCodeInput({
  id, label, value, onChange, autoFocus, disabled, hint, demo,
}: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [legacy, setLegacy] = useState(() => value.length > 4 || /[A-Z]/i.test(value));
  const [problem, warn] = useState("");

  function change(code: string, old: boolean) {
    setLegacy(old);
    warn("");
    onChange(code);
  }

  return (
    <div className="class-code-field">
      <label htmlFor={id}><span>{label}</span></label>
      <input
        ref={input}
        id={id}
        type="text"
        inputMode={legacy ? "text" : "numeric"}
        autoCapitalize={legacy ? "characters" : "off"}
        autoComplete="off"
        spellCheck={false}
        maxLength={legacy ? 10 : 4}
        autoFocus={autoFocus}
        disabled={disabled}
        aria-describedby={id + "-help"}
        placeholder={legacy ? "이전 코드 6~10자리" : "숫자 4자리"}
        value={value}
        onChange={(e) => {
          const code = e.target.value.normalize("NFKC");
          if (!legacy && !/^\d*$/.test(code)) {
            warn("숫자만 입력해 주세요. 영문은 이전 코드 입력을 눌러 주세요.");
            return;
          }
          // A previous code may start with a complete demo alias. Resolve it
          // only once the student submits, so the last character can be typed.
          change(legacy ? code.toUpperCase().replace(/[\s-]/g, "") : code, legacy);
        }}
        onPaste={(e) => {
          // Read the whole clipboard before the four-character limit truncates it.
          e.preventDefault();
          const code = normalizeClassCode(e.clipboardData.getData("text"));
          if (!classCodePattern.test(code)) {
            onChange("");
            warn("붙여 넣은 코드를 확인해 주세요.");
            return;
          }
          change(code, code.length > 4);
        }}
      />
      <small id={id + "-help"} role={problem ? "alert" : undefined}>
        {problem || hint || (legacy
          ? "예전에 받은 영문·숫자 코드를 입력하세요."
          : "선생님이 알려 준 숫자 4자리를 입력하세요.")}
      </small>
      <div className="class-code-options">
        <button
          type="button"
          disabled={disabled}
          aria-controls={id}
          aria-expanded={legacy}
          onClick={() => {
            change("", !legacy);
            input.current?.focus();
          }}
        >
          {legacy ? "숫자 4자리로 돌아가기" : "이전 코드 입력"}
        </button>
        {demo && (
          <button type="button" disabled={disabled} onClick={() => change(demo.code, false)}>
            {demo.label}
          </button>
        )}
      </div>
    </div>
  );
}
