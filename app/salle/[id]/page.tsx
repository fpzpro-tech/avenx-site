import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { PublicNav } from "@/components/site/PublicNav";
import { getGymBoard } from "@/lib/game/competition";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/config";
import { BRAND_LABEL } from "@/lib/gyms/brands";
import { fetchCommunityGyms, fetchGymStatuses, isCommunityGymId, statusLine } from "@/lib/gyms/community";
import { fetchGyms, gymTitle, type Gym } from "@/lib/gyms/data";

type Props = { params: Promise<{ id: string }> };

const anon = () => createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });

async function load(id: string) {
  if (!/^([nwr]\d+|c\d+)$/.test(id)) return null;
  const gyms = await fetchGyms();
  let gym = gyms.find((g) => g.id === id);
  let brandLabel: string | null = null;
  let rawHours = false;
  if (!gym && isCommunityGymId(id)) {
    // Salle ajoutée par un athlète et publiée par l'admin.
    const c = (await fetchCommunityGyms(anon(), id).catch(() => []))[0];
    if (c) {
      gym = { id: c.id, lat: c.lat, lon: c.lon, name: c.name, brand: c.brand, street: c.street, postcode: c.postcode, city: c.city, hours: c.hours, website: c.website };
      rawHours = true; // texte libre de l'athlète, pas le format OpenStreetMap
      if (c.brand === "autre" && c.brandName) brandLabel = c.brandName;
    }
  }
  if (!gym) return null;
  const near = gyms
    .filter((g) => g.id !== id)
    .map((g) => ({ g, d: distanceKm(gym, g) }))
    .filter((x) => x.d < 25)
    .sort((a, b) => a.d - b.d)
    .slice(0, 6);
  const label = brandLabel ?? BRAND_LABEL[gym.brand];
  return { gym, near, label, rawHours, community: isCommunityGymId(id), title: gymTitle(gym, label) };
}

function distanceKm(a: Gym, b: Gym) {
  const r = Math.PI / 180;
  const x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  const y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await load((await params).id);
  if (!data) return { title: "Salle introuvable · AVENX" };
  const where = data.gym.city ? ` à ${data.gym.city}` : "";
  return {
    title: `${data.title}${where} · AVENX`,
    description: `${data.title}${where} : adresse, horaires et classement des athlètes AVENX de la salle. Rejoins-la et vise la couronne.`,
    alternates: { canonical: `/salle/${data.gym.id}` },
  };
}

export default async function SallePage({ params }: Props) {
  const data = await load((await params).id);
  if (!data) notFound();
  const { gym, near, title, label, community, rawHours } = data;
  const [board, statuses] = await Promise.all([
    getGymBoard(anon(), gym.id).catch(() => null),
    fetchGymStatuses(anon(), [gym.id]).catch(() => new Map()),
  ]);
  const live = statusLine(statuses.get(gym.id));
  const king = board?.king ?? null;
  const queen = board?.queen ?? null;
  const address = [gym.street, [gym.postcode, gym.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");

  return (
    <div className="g-world landing">
      <PublicNav back="/salles" />
      <main className="screen gym-page">
        <p className="g-kicker pink">{label}</p>
        <h1 className="g-title gym-title">{title}</h1>
        <p className="gym-address">{address || "Adresse à compléter"}</p>
        <p className={`gc-status gym-status ${live.tone}`}>
          {live.text}
          {community && <span> · ajoutée par la communauté</span>}
        </p>

        <section className="g-panel crown-card g-bracket">
          <p className="g-kicker gold">King &amp; Queen de la salle</p>
          {king || queen ? (
            <>
              <div className="gym-champions">
                <p>
                  <small>King</small>
                  <b>{king?.username ?? "Trône libre"}</b>
                </p>
                <p className="pink">
                  <small>Queen</small>
                  <b>{queen?.username ?? "Trône libre"}</b>
                </p>
              </div>
              <p>
                {board?.count ?? 0} athlète{(board?.count ?? 0) > 1 ? "s" : ""} AVENX en course ce mois-ci. Les titres se
                remettent en jeu le 1er du mois.
              </p>
            </>
          ) : (
            <>
              <h2>Couronne libre</h2>
              <p>Personne ne règne encore ici. Fais de cette salle ta base et prends le trône dès ta première séance validée.</p>
            </>
          )}
          <div className="gm-actions">
            <Link className="g-btn gold" href={`/app/monde?salle=${gym.id}`}>
              C&apos;est ma salle
            </Link>
            <a
              className="g-btn ghost"
              href={`https://www.openstreetmap.org/?mlat=${gym.lat}&mlon=${gym.lon}#map=18/${gym.lat}/${gym.lon}`}
              target="_blank"
              rel="noreferrer"
            >
              Itinéraire
            </a>
          </div>
        </section>

        <section className="g-panel gym-facts">
          <div>
            <span>Horaires</span>
            <b>{gym.hours ? (rawHours ? gym.hours : formatHours(gym.hours)) : "Non renseignés"}</b>
          </div>
          <div>
            <span>Site</span>
            <b>
              {gym.website ? (
                <a href={gym.website} target="_blank" rel="noreferrer nofollow">
                  {gym.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
                </a>
              ) : (
                "Non renseigné"
              )}
            </b>
          </div>
          <div>
            <span>Membres AVENX</span>
            <b>Bientôt</b>
          </div>
          <div>
            <span>Appareils</span>
            <b>Catalogue en préparation</b>
          </div>
        </section>

        {near.length > 0 && (
          <section className="gym-near">
            <h2 className="g-kicker">Salles proches</h2>
            <ul>
              {near.map(({ g, d }) => (
                <li key={g.id}>
                  <Link href={`/salle/${g.id}`} className="g-panel">
                    <span>{gymTitle(g, BRAND_LABEL[g.brand])}</span>
                    <small>
                      {g.city || BRAND_LABEL[g.brand]} · {d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1).replace(".", ",")} km`}
                    </small>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="gym-source">
          Données : © contributeurs{" "}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            OpenStreetMap
          </a>{" "}
          (ODbL) et athlètes AVENX. Salle fermée ou manquante ? Signale-le depuis la carte de l&apos;app, l&apos;équipe vérifie
          chaque contribution.
        </p>
      </main>
    </div>
  );
}

const DAYS: Record<string, string> = { Mo: "lun", Tu: "mar", We: "mer", Th: "jeu", Fr: "ven", Sa: "sam", Su: "dim", PH: "fériés" };

function formatHours(h: string) {
  if (h === "24/7") return "24 h/24, 7 j/7";
  return h
    .replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, (m) => DAYS[m])
    .replace(/off/g, "fermé")
    .replace(/;\s*/g, " · ")
    .replace(/:00/g, " h")
    .replace(/(\d{2}):(\d{2})/g, "$1 h $2");
}
