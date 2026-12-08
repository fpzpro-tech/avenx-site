import Link from "next/link";
import { prem } from "@/lib/premium/members";
import type { GymNewcomers } from "@/lib/social/newcomers";

/** Carte « 3 nouvelles personnes dans ta salle » : ouvre la liste pour les suivre ou les encourager. */
export function NewcomersCard({ data, gymName }: { data: GymNewcomers; gymName: string }) {
  if (data.count === 0) return null;
  const n = data.count;
  const faces = data.people.slice(0, 4);
  return (
    <Link href="/app/social/nouveaux" className="g-panel pad fig-cta newcomers-cta rise">
      <span className="newcomers-faces" aria-hidden>
        {faces.map((p) => (
          <span key={p.id} className={prem("athlete-pic", p.premium)} style={{ ["--rank" as string]: p.rank.color }}>
            {p.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.avatarUrl} alt="" loading="lazy" />
            ) : (
              p.username.slice(0, 1).toUpperCase()
            )}
          </span>
        ))}
      </span>
      <span>
        <span className="g-kicker gold">Nouveaux dans ta salle</span>
        <b>
          {n === 1 ? "1 nouvelle personne a rejoint" : `${n} nouvelles personnes ont rejoint`} {gymName} : dis-leur bienvenue
        </b>
      </span>
      <span aria-hidden>›</span>
    </Link>
  );
}
