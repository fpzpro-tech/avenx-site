"use client";

import { useState, type InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "min" | "max" | "type"> & {
  value: number | null;
  onChange: (v: number | null) => void;
  min?: number;
  max?: number;
  /** Accepte les décimales (virgule ou point), pour les charges. */
  decimal?: boolean;
  /** Champ vide = null (charge au poids du corps). Sinon, le champ vide reprend la dernière valeur à la sortie. */
  allowEmpty?: boolean;
};

/**
 * Champ numérique qu'on peut vider pour retaper un nombre : pendant la saisie on garde le texte tel quel,
 * la valeur n'est bornée qu'à la sortie du champ. Le contenu est sélectionné au toucher.
 */
export function NumberInput({ value, onChange, min = 0, max = 9999, decimal = false, allowEmpty = false, onFocus, onBlur, ...rest }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (value === null ? "" : String(value));
  const clamp = (n: number) => Math.min(max, Math.max(min, n));

  return (
    <input
      {...rest}
      inputMode={decimal ? "decimal" : "numeric"}
      value={shown}
      onFocus={(e) => {
        e.currentTarget.select();
        onFocus?.(e);
      }}
      onChange={(e) => {
        const raw = e.target.value.replace(decimal ? /[^\d.,]/g : /\D/g, "").slice(0, 6);
        setDraft(raw);
        if (raw === "") {
          if (allowEmpty) onChange(null);
          return;
        }
        const n = Number(raw.replace(",", "."));
        if (Number.isFinite(n) && n >= min) onChange(Math.min(max, decimal ? Math.round(n * 10) / 10 : Math.round(n)));
      }}
      onBlur={(e) => {
        if (draft !== null && draft !== "" && Number(draft.replace(",", ".")) < min) onChange(clamp(Number(draft.replace(",", "."))));
        setDraft(null);
        onBlur?.(e);
      }}
    />
  );
}
