"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { GeoJSONSource, Map as MlMap } from "maplibre-gl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BRANDS, BRAND_LABEL, type BrandKey } from "@/lib/gyms/brands";
import type { GymRow } from "@/lib/gyms/data";
import { NEON_STYLE } from "@/lib/map/neonStyle";
import { createClient } from "@/lib/supabase/client";

type World = "salle" | "spot";
type Place = {
  id: string;
  kind: World;
  lat: number;
  lon: number;
  name: string;
  brand?: BrandKey;
  street?: string;
  postcode?: string;
  city?: string;
};
export type MyGym = { id: string; name: string; brand: BrandKey; city: string; lat: number; lon: number; since?: string } | null;

const FRANCE: [number, number] = [2.45, 46.6];

function toFeatures(places: Place[], myId: string | null) {
  return {
    type: "FeatureCollection" as const,
    features: places.map((p) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [p.lon, p.lat] },
      properties: { id: p.id, mine: p.id === myId ? 1 : 0, brand: p.brand ?? "spot" },
    })),
  };
}

export function GymMap({
  mode = "app",
  defaultWorld = "salle",
  myGym = null,
  focusId = null,
}: {
  mode?: "app" | "public";
  defaultWorld?: World;
  myGym?: MyGym;
  focusId?: string | null;
}) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const [ready, setReady] = useState(false);
  const [world, setWorld] = useState<World>(defaultWorld);
  const [gyms, setGyms] = useState<Place[] | null>(null);
  const [spots, setSpots] = useState<Place[] | null>(null);
  const [brand, setBrand] = useState<BrandKey | "all">("all");
  const [selected, setSelected] = useState<Place | null>(null);
  const [mine, setMine] = useState<MyGym>(myGym);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Données
  useEffect(() => {
    let off = false;
    fetch("/data/gyms.json")
      .then((r) => r.json())
      .then((d: { rows: GymRow[] }) => {
        if (off) return;
        const list: Place[] = d.rows.map(([id, lat, lon, name, b, street, postcode, city]) => ({
            id,
            kind: "salle",
            lat,
            lon,
            name: name || BRAND_LABEL[b],
            brand: b,
            street,
            postcode,
            city,
          }));
        setGyms(list);
        const focus = focusId ? list.find((x) => x.id === focusId) : undefined;
        if (focus) setSelected(focus);
      })
      .catch(() => !off && setError("Impossible de charger les salles pour le moment."));
    return () => {
      off = true;
    };
  }, [focusId]);

  useEffect(() => {
    if (world !== "spot" || spots || mode !== "app") return;
    (async () => {
      const supabase = createClient();
      const all: Place[] = [];
      for (let from = 0; from < 20000; from += 1000) {
        const { data, error } = await supabase
          .from("spots")
          .select("id, name, city, latitude, longitude")
          .eq("verified", true)
          .range(from, from + 999);
        if (error || !data?.length) break;
        for (const s of data)
          if (s.latitude && s.longitude)
            all.push({ id: `s${s.id}`, kind: "spot", lat: s.latitude, lon: s.longitude, name: s.name ?? "Spot", city: s.city ?? "" });
        if (data.length < 1000) break;
      }
      setSpots(all);
    })();
  }, [world, spots, mode]);

  const visible = useMemo(() => {
    if (world === "spot") return spots ?? [];
    const list = gyms ?? [];
    return brand === "all" ? list : list.filter((g) => g.brand === brand);
  }, [world, gyms, spots, brand]);

  // Carte
  useEffect(() => {
    if (!box.current || map.current) return;
    let cancelled = false;
    import("maplibre-gl").then(({ default: maplibregl }) => {
      if (cancelled || !box.current) return;
      const m = new maplibregl.Map({
        container: box.current,
        style: NEON_STYLE,
        center: myGym ? [myGym.lon, myGym.lat] : FRANCE,
        zoom: myGym ? 13 : 5,
        attributionControl: false,
        pitchWithRotate: false,
      });
      m.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: "© OpenStreetMap · OpenFreeMap" }), "bottom-left");
      m.on("load", () => {
        m.addSource("places", {
          type: "geojson",
          data: toFeatures([], null),
          cluster: true,
          clusterRadius: 46,
          clusterMaxZoom: 12,
        });
        m.addLayer({
          id: "cluster-glow",
          type: "circle",
          source: "places",
          filter: ["has", "point_count"],
          paint: {
            "circle-color": ["case", ["==", ["get", "w"], 1], "#22d3ee", "#8b5cf6"],
            "circle-radius": ["step", ["get", "point_count"], 22, 20, 28, 100, 36],
            "circle-blur": 0.9,
            "circle-opacity": 0.55,
          },
        });
        m.addLayer({
          id: "cluster",
          type: "circle",
          source: "places",
          filter: ["has", "point_count"],
          paint: {
            "circle-color": "#120d22",
            "circle-stroke-color": "#a78bfa",
            "circle-stroke-width": 2,
            "circle-radius": ["step", ["get", "point_count"], 14, 20, 18, 100, 23],
          },
        });
        m.addLayer({
          id: "cluster-count",
          type: "symbol",
          source: "places",
          filter: ["has", "point_count"],
          layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": ["Noto Sans Bold"], "text-size": 13 },
          paint: { "text-color": "#f4f0ff" },
        });
        m.addLayer({
          id: "pt-glow",
          type: "circle",
          source: "places",
          filter: ["!", ["has", "point_count"]],
          paint: {
            "circle-color": ["case", ["==", ["get", "mine"], 1], "#f5d76e", ["==", ["get", "brand"], "spot"], "#22d3ee", "#a78bfa"],
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 8, 8, 15, 18],
            "circle-blur": 1,
            "circle-opacity": 0.7,
          },
        });
        m.addLayer({
          id: "pt",
          type: "circle",
          source: "places",
          filter: ["!", ["has", "point_count"]],
          paint: {
            "circle-color": "#0b0816",
            "circle-stroke-color": ["case", ["==", ["get", "mine"], 1], "#f5d76e", ["==", ["get", "brand"], "spot"], "#22d3ee", "#c4b5fd"],
            "circle-stroke-width": 2.5,
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 8, 4, 15, 8],
          },
        });
        m.on("click", "cluster", (e) => {
          const f = e.features?.[0];
          if (!f) return;
          const src = m.getSource("places") as GeoJSONSource;
          src.getClusterExpansionZoom(f.properties.cluster_id as number).then((z) => {
            m.easeTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom: z + 0.5 });
          });
        });
        for (const l of ["cluster", "pt"]) {
          m.on("mouseenter", l, () => (m.getCanvas().style.cursor = "pointer"));
          m.on("mouseleave", l, () => (m.getCanvas().style.cursor = ""));
        }
        setReady(true);
      });
      map.current = m;
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
    // la carte n'est créée qu'une fois
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const byId = useMemo(() => new Map(visible.map((p) => [p.id, p])), [visible]);

  // Clic sur un repère
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const onClick = (e: maplibregl.MapLayerMouseEvent) => {
      const id = e.features?.[0]?.properties?.id as string | undefined;
      const p = id ? byId.get(id) : undefined;
      if (p) {
        setSelected(p);
        m.easeTo({ center: [p.lon, p.lat], zoom: Math.max(m.getZoom(), 14) });
      }
    };
    m.on("click", "pt", onClick);
    return () => {
      m.off("click", "pt", onClick);
    };
  }, [ready, byId]);

  // Mise à jour des données affichées
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    (m.getSource("places") as GeoJSONSource).setData(toFeatures(visible, mine?.id ?? null));
  }, [ready, visible, mine]);

  // Focus initial (lien depuis une fiche)
  useEffect(() => {
    if (!ready || !focusId || !gyms) return;
    const g = gyms.find((x) => x.id === focusId);
    if (g) map.current?.jumpTo({ center: [g.lon, g.lat], zoom: 15 });
  }, [ready, focusId, gyms]);

  const locate = useCallback(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => map.current?.flyTo({ center: [pos.coords.longitude, pos.coords.latitude], zoom: 13 }),
      () => setError("Localisation refusée. Cherche ta ville à la place."),
      { enableHighAccuracy: false, timeout: 8000 },
    );
  }, []);

  function search(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim().toLowerCase();
    if (!q) return;
    const hits = visible.filter((p) => (p.city ?? "").toLowerCase().includes(q) || p.name.toLowerCase().includes(q));
    if (!hits.length) {
      setError(`Aucun lieu trouvé pour « ${query} ».`);
      return;
    }
    setError(null);
    const lats = hits.map((h) => h.lat);
    const lons = hits.map((h) => h.lon);
    map.current?.fitBounds(
      [
        [Math.min(...lons), Math.min(...lats)],
        [Math.max(...lons), Math.max(...lats)],
      ],
      { padding: 60, maxZoom: 14 },
    );
    if (hits.length === 1) setSelected(hits[0]);
  }

  async function claim(p: Place) {
    setSaving(true);
    // « since » : date d'arrivée dans la salle, pour la carte « Nouveaux dans ta salle ».
    const since = mine?.id === p.id && mine.since ? mine.since : new Date().toISOString();
    const gym = { id: p.id, name: p.name, brand: p.brand!, city: p.city ?? "", lat: p.lat, lon: p.lon, since };
    const { error } = await createClient().auth.updateUser({ data: { avenx_gym: gym } });
    setSaving(false);
    if (error) {
      setError("Impossible d'enregistrer ta salle. Réessaie.");
      return;
    }
    setMine(gym);
    router.refresh();
  }

  function chooseWorld(w: World) {
    setWorld(w);
    setSelected(null);
    document.cookie = `avenx_world=${w}; path=/; max-age=31536000; samesite=lax`;
  }

  const count = world === "salle" ? gyms?.length : spots?.length;
  const loading = world === "salle" ? gyms === null : spots === null;

  return (
    <div className={`world gm ${mode}`}>
      <div ref={box} className="gm-canvas" aria-label="Carte des salles et des spots" />

      <div className="world-ui">
        <div style={{ display: "grid", gap: 8 }}>
          {mode === "app" && (
            <div className="g-panel seg" role="tablist" aria-label="Type de lieu">
              <button role="tab" aria-selected={world === "salle"} className={world === "salle" ? "on" : ""} onClick={() => chooseWorld("salle")}>
                Salle de sport
              </button>
              <button role="tab" aria-selected={world === "spot"} className={world === "spot" ? "on" : ""} onClick={() => chooseWorld("spot")}>
                Spot
              </button>
            </div>
          )}
          <form className="gm-search g-panel" onSubmit={search} role="search">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={world === "salle" ? "Ville ou salle (ex. Montélimar)" : "Ville ou spot"}
              aria-label="Rechercher"
              enterKeyHint="search"
            />
            <button type="submit" aria-label="Rechercher">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="11" cy="11" r="6.5" />
                <path d="m16 16 4.5 4.5" />
              </svg>
            </button>
            <button type="button" onClick={locate} aria-label="Me localiser">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="3.5" />
                <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
              </svg>
            </button>
          </form>
          {world === "salle" && (
            <div className="gm-brands" role="toolbar" aria-label="Filtrer par enseigne">
              <button className={brand === "all" ? "on" : ""} onClick={() => setBrand("all")}>
                Toutes
              </button>
              {BRANDS.map((b) => (
                <button key={b.key} className={brand === b.key ? "on" : ""} onClick={() => setBrand(b.key)}>
                  {b.label}
                </button>
              ))}
              <button className={brand === "independante" ? "on" : ""} onClick={() => setBrand("independante")}>
                Indépendantes
              </button>
            </div>
          )}
        </div>

        <div />

        {selected ? (
          <div className="g-panel info-card g-bracket">
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "start" }}>
              <p className="g-kicker gold">{selected.kind === "salle" ? BRAND_LABEL[selected.brand!] : "Spot street workout"}</p>
              <button className="gm-close" onClick={() => setSelected(null)} aria-label="Fermer">
                ✕
              </button>
            </div>
            <h3>{selected.name}</h3>
            <p>{[selected.street, [selected.postcode, selected.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") || "Adresse à compléter"}</p>
            {selected.kind === "salle" && (
              <div className="gm-actions">
                {mode === "app" ? (
                  mine?.id === selected.id ? (
                    <span className="g-tag" style={{ ["--rank" as string]: "var(--gold-2)" }}>
                      ★ Ta salle
                    </span>
                  ) : (
                    <button className="g-btn gold" onClick={() => claim(selected)} disabled={saving}>
                      {saving ? "…" : "C'est ma salle"}
                    </button>
                  )
                ) : (
                  <Link className="g-btn gold" href="/inscription">
                    Rejoindre cette salle
                  </Link>
                )}
                <Link className="g-btn ghost" href={`/salle/${selected.id}`}>
                  Fiche
                </Link>
              </div>
            )}
            {selected.kind === "spot" && mode === "app" && (
              <div className="gm-actions">
                <Link className="g-btn gold" href={`/app/spot/${selected.id.slice(1).split("/").map(encodeURIComponent).join("/")}`} prefetch>
                  Communauté du spot
                </Link>
              </div>
            )}
            <div className="info-rows">
              <span>Membres AVENX : bientôt</span>
              <span>Couronne : libre</span>
            </div>
          </div>
        ) : (
          <div className="g-panel info-card">
            <p className="g-kicker gold">{world === "salle" ? "Open world" : "Street workout"}</p>
            <h3>
              {loading
                ? "Chargement de la carte…"
                : count
                  ? `${count.toLocaleString("fr-FR")} ${world === "salle" ? "salles" : "spots"} en France`
                  : world === "salle"
                    ? "Les salles arrivent"
                    : "Aucun spot pour l'instant"}
            </h3>
            {error ? (
              <p className="gm-error">{error}</p>
            ) : (
              <p>
                {mine && world === "salle"
                  ? `Ta salle : ${mine.name}. Touche un repère pour voir une autre salle.`
                  : "Cherche ta ville ou localise-toi, puis touche un repère pour ouvrir sa fiche."}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
