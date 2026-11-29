import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PublicNav } from "@/components/site/PublicNav";
import { BRAND_LABEL } from "@/lib/gyms/brands";
import { fetchGyms, gymTitle, type Gym } from "@/lib/gyms/data";

export const maxDuration = 300;

type Props = { params: Promise<{ id: string }> };

async function load(id: string) {
  if (!/^[nwr]\d+$/.test(id)) return null;
  const gyms = await fetchGyms();
  const gym = gyms.find((g) => g.id === id);
  if (!gym) return null;
  const near = gyms
    .filter((g) => g.id !== id)
    .map((g) => ({ g, d: distanceKm(gym, g) }))
    .filter((x) => x.d < 25)
    .sort((a, b) => a.d - b.d)
    .slice(0, 6);
  return { gym, near, title: gymTitle(gym, BRAND_LABEL[gym.brand]) };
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
  const { gym, near, title } = data;
  const address = [gym.street, [gym.postcode, gym.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");

  return (
    <div className="g-world landing">
      <PublicNav />
      <main className="screen gym-page">
        <p className="g-kicker pink">{BRAND_LABEL[gym.brand]}</p>
        <h1 className="g-title gym-title">{title}</h1>
        <p className="gym-address">{address || "Adresse à compléter"}</p>

        <section className="g-panel crown-card g-bracket">
          <p className="g-kicker gold">King &amp; Queen de la salle</p>
          <h2>Couronne libre</h2>
          <p>Personne ne règne encore ici. Fais de cette salle ta base et prends le trône dès ta première séance validée.</p>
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
            <b>{gym.hours ? formatHours(gym.hours) : "Non renseignés"}</b>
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
          (ODbL). Une info fausse ? Elle sera corrigeable depuis l&apos;app.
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
