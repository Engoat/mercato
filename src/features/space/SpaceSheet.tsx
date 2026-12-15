import { BOARD, CONFIG, GROUPS, isProperty } from "../../core/data";
import { money } from "../../core/game";
import { sharesStatus, unmortgageCost } from "../../core/rules";
import type { GameState } from "../../core/types";
import { PlayerChip } from "../../shared/ui/Chip";
import { Modal } from "../../shared/ui/Modal";

const STATUS_LABEL = {
  active: "actives",
  inactive: "inactives (aucune construction)",
  suspended: "suspendues (hypothèque)",
} as const;

// ----------------------------------------------------------------------------- space sheet

export function SpaceSheet({
  state,
  space,
  onClose,
}: {
  state: GameState;
  space: number;
  onClose: () => void;
}) {
  const s = BOARD[space];
  const holding = state.holdings[space];
  const band = s.kind === "club" ? GROUPS[s.group] : null;
  return (
    <Modal
      title={
        <span className="flex items-center gap-3">
          {band && <span className="h-6 w-2 rounded" style={{ background: band.hex }} />}
          {s.name}
        </span>
      }
      onClose={onClose}
    >
      {band && (
        <p className="-mt-1 mb-3 text-sm text-ink-2">
          {band.league} · {band.colour}
        </p>
      )}
      {s.kind === "club" && (
        <table className="w-full text-sm">
          <tbody>
            {[
              "Loyer nu",
              "1 Centre d'entraînement",
              "2 Centres",
              "3 Centres",
              "4 Centres",
              "Stade nouvelle génération",
            ].map((label, level) => (
              <tr
                key={label}
                className={`border-b border-edge ${holding.level === level && holding.owner !== null ? "font-bold text-stamp" : ""}`}
              >
                <td className="py-1.5">{label}</td>
                <td className="py-1.5 text-right">{money(s.rents[level])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {s.kind === "club" && (
        <p className="mt-2 text-xs text-ink-2">
          Loyer nu doublé quand un président possède tout le championnat sans hypothèque.
        </p>
      )}
      {s.kind === "stadium" && (
        <ul className="space-y-1 text-sm">
          {[1, 2, 3, 4].map((n) => (
            <li key={n} className="flex justify-between border-b border-edge py-1">
              <span>
                {n} stade{n > 1 ? "s" : ""} possédé{n > 1 ? "s" : ""}
              </span>
              <span>{money(CONFIG.stadiumRents[n])}</span>
            </li>
          ))}
        </ul>
      )}
      {s.kind === "supplier" && (
        <p className="text-sm">
          Loyer : total des dés × 4, ou × 10 si le même président possède Nike et Adidas.
        </p>
      )}
      {s.kind === "card" && (
        <p className="text-sm">Tirez une carte {s.deck === "mercato" ? "Mercato" : "FIFA"}.</p>
      )}
      {s.kind === "tax" && (
        <p className="text-sm">
          Payez {money(s.amount)}, versés dans la cagnotte de la Trêve Internationale.
        </p>
      )}
      {s.kind === "pot" && (
        <p className="text-sm">S'arrêter ici rapporte toute la cagnotte : {money(state.pot)} en ce moment.</p>
      )}
      {s.kind === "start" && (
        <p className="text-sm">Passer ou s'arrêter ici rapporte {money(CONFIG.tvRights)}.</p>
      )}
      {s.kind === "jail" && (
        <p className="text-sm">
          Simple visite, sauf pour les relégués. Pour sortir : un double, {money(CONFIG.jailFine)} ou une
          carte Remontée directe.
        </p>
      )}
      {s.kind === "gotojail" && (
        <p className="text-sm">Direction la Relégation, sans toucher les Droits TV.</p>
      )}

      {isProperty(s) && (
        <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
          <Fact label="Prix" value={money(s.price)} />
          <Fact label="Hypothèque" value={money(s.mortgage)} />
          {s.kind === "club" && <Fact label="Construction" value={money(s.build)} />}
          <Fact label="Levée d'hypothèque" value={money(unmortgageCost(space))} />
          <Fact
            label="Propriétaire"
            value={holding.owner === null ? "La banque" : <PlayerChip state={state} id={holding.owner} />}
          />
          {holding.mortgaged && <Fact label="État" value={<span className="text-loss">Hypothéqué</span>} />}
        </dl>
      )}
      {Object.keys(holding.shares).length > 0 && (
        <div className="mt-4 rounded-xl bg-ink/5 p-3 text-sm">
          <p className="mb-1 font-semibold">Parts {STATUS_LABEL[sharesStatus(state, space)]}</p>
          {Object.entries(holding.shares).map(([id, pct]) => (
            <p key={id} className="flex justify-between">
              <PlayerChip state={state} id={Number(id)} />
              <span>{pct} %</span>
            </p>
          ))}
        </div>
      )}
    </Modal>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-ink/5 px-3 py-2">
      <dt className="text-xs uppercase tracking-wide text-ink-2">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}
