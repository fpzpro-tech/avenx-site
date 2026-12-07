"use client";

import type { Map as MlMap } from "maplibre-gl";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BRANDS, type BrandKey } from "@/lib/gyms/brands";
import { addGym } from "@/lib/gyms/community";
import { createClient } from "@/lib/supabase/client";

type Spot = {
  id: string;
  kind: "salle" | "spot";
  lat: number;
  lon: number;
  name: string;
  brand?: BrandKey;
  brandName?: string;
  street?: string;
  postcode?: string;
  city?: string;
  community?: "verified" | "pending";
};

function distM(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = Math.PI / 180;
  const x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  const y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371000;
}

/**
 * Proposer une salle absente de la carte : 1) placer le viseur, en voyant les salles déjà
 * connues juste à côté (pour éviter les doublons) ; 2) nom, type, puis adresse, site et horaires
 * (facultatifs, si l'athlète les connaît). La salle part en
 * validation chez l'admin.
 */
export function AddGymPanel({
  map,
  gyms,
  onCancel,
  onPick,
  onAdded,
}: {
  map: MlMap;
  gyms: Spot[];
  onCancel: () => void;
  onPick: (g: Spot) => void;
  onAdded: (g: Spot) => void;
}) {
  const [step, setStep] = useState<"place" | "form">("place");
  const panel = useRef<HTMLDivElement & HTMLFormElement>(null);
  // Le viseur est placé au milieu de l'espace libre au-dessus du panneau ; la position
  // envoyée est celle du point de carte sous le viseur.
  const [crossY, setCrossY] = useState<number | null>(null);
  const [center, setCenter] = useState(() => {
    const c = map.getCenter();
    return { lat: c.lat, lon: c.lng, zoom: map.getZoom() };
  });
  const [name, setName] = useState("");
  const [type, setType] = useState<BrandKey>("independante");
  const [brandName, setBrandName] = useState("");
  const [street, setStreet] = useState("");
  const [postcode, setPostcode] = useState("");
  const [city, setCity] = useState("");
  const [website, setWebsite] = useState("");
  const [hours, setHours] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (step !== "place") return;
    const el = panel.current;
    const box = map.getContainer();
    let y = box.clientHeight / 2;
    const read = () => {
      const c = map.unproject([box.clientWidth / 2, y]);
      setCenter({ lat: c.lat, lon: c.lng, zoom: map.getZoom() });
    };
    const measure = () => {
      if (!el) return;
      const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top;
      y = Math.max(48, Math.round((top + 12) / 2));
      setCrossY(y);
      read();
    };
    const ro = new ResizeObserver(measure);
    if (el) ro.observe(el);
    ro.observe(box);
    map.on("moveend", read);
    return () => {
      ro.disconnect();
      map.off("moveend", read);
    };
  }, [map, step]);

  const near = useMemo(
    () =>
      gyms
        .map((g) => ({ g, d: distM(center, g) }))
        .filter((x) => x.d < 150)
        .sort((a, b) => a.d - b.d)
        .slice(0, 3),
    [gyms, center],
  );

  function next() {
    // Ville et code postal pré-remplis depuis la salle connue la plus proche (moins de 5 km).
    const ref = gyms
      .filter((g) => g.city)
      .map((g) => ({ g, d: distM(center, g) }))
      .filter((x) => x.d < 5000)
      .sort((a, b) => a.d - b.d)[0];
    if (ref && !city) {
      setCity(ref.g.city ?? "");
      setPostcode(ref.g.postcode ?? "");
    }
    setErr(null);
    setStep("form");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) return setErr("Donne un nom à la salle.");
    if (type === "autre" && brandName.trim().length < 2) return setErr("Indique le nom de l'enseigne.");
    setBusy(true);
    setErr(null);
    const res = await addGym(createClient(), {
      name: name.trim(),
      brand: type,
      brandName: brandName.trim(),
      street,
      postcode,
      city,
      website,
      hours,
      lat: center.lat,
      lon: center.lon,
    });
    setBusy(false);
    if (res.error || !res.id) return setErr(res.error ?? "Impossible pour le moment. Réessaie.");
    onAdded({
      id: res.id,
      kind: "salle",
      lat: center.lat,
      lon: center.lon,
      name: name.trim(),
      brand: type,
      brandName: type === "autre" ? brandName.trim() : "",
      street: street.trim(),
      postcode: postcode.trim(),
      city: city.trim(),
      community: "pending",
    });
  }

  function locate() {
    navigator.geolocation?.getCurrentPosition(
      (pos) =>
        map.flyTo({
          center: [pos.coords.longitude, pos.coords.latitude],
          zoom: 17,
          offset: [0, (crossY ?? map.getContainer().clientHeight / 2) - map.getContainer().clientHeight / 2],
        }),
      () => setErr("Localisation refusée. Déplace la carte à la main."),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  if (step === "place") {
    const tooFar = center.zoom < 14;
    return (
      <div className="g-panel info-card g-bracket gc-add" ref={panel}>
        {crossY !== null && createPortal(<div className="gc-cross" style={{ top: crossY }} aria-hidden="true" />, map.getContainer())}
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "start" }}>
          <p className="g-kicker gold">Ajouter une salle · 1/2</p>
          <button className="gm-close" onClick={onCancel} aria-label="Annuler">
            ✕
          </button>
        </div>
        <h3>Place le viseur sur la salle</h3>
        <p>{tooFar ? "Zoome jusqu'à la rue de la salle, ou localise-toi si tu y es." : "Déplace la carte pour mettre le viseur sur l'entrée."}</p>
        {near.length > 0 && (
          <div className="gc-near">
            <small>Déjà sur la carte, juste ici :</small>
            {near.map(({ g, d }) => (
              <button key={g.id} onClick={() => onPick(g)}>
                <b>{g.name}</b>
                <span>{Math.round(d)} m</span>
              </button>
            ))}
          </div>
        )}
        {err && <p className="gm-error">{err}</p>}
        <div className="gm-actions">
          <button className="g-btn gold" onClick={next} disabled={tooFar}>
            C&apos;est ici
          </button>
          <button className="g-btn ghost" onClick={locate}>
            Me localiser
          </button>
        </div>
      </div>
    );
  }

  return (
    <form className="g-panel info-card g-bracket gc-add" onSubmit={submit} ref={panel}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "start" }}>
        <p className="g-kicker gold">Ajouter une salle · 2/2</p>
        <button type="button" className="gm-close" onClick={onCancel} aria-label="Annuler">
          ✕
        </button>
      </div>
      <div className="gc-form">
        <label className="wide">
          <span>Nom de la salle</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required autoFocus placeholder="ex. Iron Club" />
        </label>
        <label className={type === "autre" ? "" : "wide"}>
          <span>Type</span>
          <select value={type} onChange={(e) => setType(e.target.value as BrandKey)}>
            <option value="independante">Salle indépendante</option>
            <option value="autre">Autre enseigne</option>
            {BRANDS.map((b) => (
              <option key={b.key} value={b.key}>
                {b.label}
              </option>
            ))}
          </select>
        </label>
        {type === "autre" && (
          <label>
            <span>Enseigne</span>
            <input value={brandName} onChange={(e) => setBrandName(e.target.value)} maxLength={60} placeholder="ex. Movida" />
          </label>
        )}
        <label className="wide">
          <span>Adresse (facultatif)</span>
          <input value={street} onChange={(e) => setStreet(e.target.value)} maxLength={120} placeholder="N° et rue" autoComplete="street-address" />
        </label>
        <label>
          <span>Code postal</span>
          <input value={postcode} onChange={(e) => setPostcode(e.target.value)} maxLength={10} inputMode="numeric" autoComplete="postal-code" />
        </label>
        <label>
          <span>Ville</span>
          <input value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} autoComplete="address-level2" />
        </label>
        <label className="wide">
          <span>Site ou Instagram (facultatif)</span>
          <input value={website} onChange={(e) => setWebsite(e.target.value)} maxLength={200} inputMode="url" placeholder="https://" />
        </label>
        <label className="wide">
          <span>Horaires d&apos;ouverture (facultatif)</span>
          <input value={hours} onChange={(e) => setHours(e.target.value)} maxLength={160} placeholder="ex. lun-ven 6 h-23 h · sam-dim 8 h-20 h" />
        </label>
      </div>
      <p className="gc-hint">Seul le nom est obligatoire : ajoute le reste si tu le connais. Chaque salle proposée est vérifiée par l&apos;équipe AVENX avant d&apos;apparaître pour tous.</p>
      {err && <p className="gm-error">{err}</p>}
      <div className="gm-actions">
        <button type="submit" className="g-btn gold" disabled={busy}>
          {busy ? "…" : "Envoyer"}
        </button>
        <button type="button" className="g-btn ghost" onClick={() => setStep("place")}>
          Retour
        </button>
      </div>
    </form>
  );
}
