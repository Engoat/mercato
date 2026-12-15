import { useEffect, useRef, useState } from "react";
import { money } from "../../core/game";

// ----------------------------------------------------------------------------- players

export function Money({ value }: { value: number }) {
  const previous = useRef(value);
  const [flash, setFlash] = useState("");
  useEffect(() => {
    if (value === previous.current) return;
    setFlash(value > previous.current ? "flash-gain" : "flash-loss");
    previous.current = value;
    const timer = setTimeout(() => setFlash(""), 900);
    return () => clearTimeout(timer);
  }, [value]);
  return <span className={flash}>{money(value)}</span>;
}
