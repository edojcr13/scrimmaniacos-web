"use client";

import { useEffect, useState } from "react";

/**
 * El usuario elige fecha y hora en su zona local; se envía en ISO (UTC)
 * para que todos vean la misma hora convertida a su país.
 */
export default function DateTimeInput({ name, required, defaultValue }: { name: string; required?: boolean; defaultValue?: string }) {
  const [iso, setIso] = useState(defaultValue ?? "");
  const [local, setLocal] = useState("");

  // La hora local solo se conoce en el navegador, por eso se completa al montar.
  useEffect(() => {
    if (!defaultValue) return;
    const d = new Date(defaultValue);
    setLocal(new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16));
  }, [defaultValue]);

  return (
    <>
      <input
        type="datetime-local"
        className="input"
        required={required}
        value={local}
        onChange={(e) => {
          setLocal(e.target.value);
          setIso(e.target.value ? new Date(e.target.value).toISOString() : "");
        }}
      />
      <input type="hidden" name={name} value={iso} />
    </>
  );
}
