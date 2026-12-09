import Link from "next/link";

/** Entrée « Ma fiche binôme » du profil : état de la fiche + demandes en attente. */
export function PartnerEntry({ premium, active, pending }: { premium: boolean; active: boolean; pending: number }) {
  const waiting = pending > 0 ? (pending === 1 ? "1 athlète veut s'entraîner avec toi" : `${pending} athlètes veulent s'entraîner avec toi`) : null;
  const href = !premium ? "/app/premium?f=binome" : active ? (pending > 0 ? "/app/social/binome?vue=demandes" : "/app/social/binome?vue=fiche") : "/app/social/binome?vue=fiche";
  const kicker = premium ? (active ? "Ma fiche binôme · active" : "Ma fiche binôme · inactive") : "Ma fiche binôme ★";
  const line = waiting
    ? active
      ? `${waiting} : réponds-lui`
      : premium
        ? `${waiting} : active ta fiche pour voir qui`
        : `${waiting} : passe Premium pour lui répondre`
    : active
      ? "Les athlètes de ta salle et de ta ville peuvent te proposer de t'entraîner ensemble"
      : premium
        ? "Active ta fiche pour trouver un partenaire aux mêmes créneaux que toi"
        : "Trouve un partenaire d'entraînement dans ta salle avec Premium";
  return (
    <Link href={href} className={`g-panel pad fig-cta partner-entry rise${waiting ? " hot" : ""}`}>
      <span>
        <span className="g-kicker gold">
          {kicker} {waiting && <span className="react-badge">{pending > 99 ? "99+" : pending}</span>}
        </span>
        <b>{line}</b>
      </span>
      <span aria-hidden>›</span>
    </Link>
  );
}
