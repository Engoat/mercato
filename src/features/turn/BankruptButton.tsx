import { useState } from "react";

export function BankruptButton({ onConfirm, creditor }: { onConfirm: () => void; creditor: string }) {
  const [sure, setSure] = useState(false);
  if (!sure)
    return (
      <button type="button" className="btn btn-ghost text-loss" onClick={() => setSure(true)}>
        Déclarer faillite
      </button>
    );
  return (
    <div className="w-full rounded-xl border border-loss/40 bg-loss/10 p-3 text-sm">
      Tout part à {creditor} et le joueur est éliminé. Sûr ?
      <div className="mt-2 flex gap-2">
        <button type="button" className="btn btn-danger" onClick={onConfirm}>
          Oui, faillite
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setSure(false)}>
          Non
        </button>
      </div>
    </div>
  );
}
