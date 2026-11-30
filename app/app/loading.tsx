/** Affiché dès le clic, le temps que l'écran charge ses données. */
export default function Loading() {
  return (
    <main className="screen" aria-busy="true" aria-label="Chargement">
      <div className="skel skel-title" />
      <div className="skel skel-card" />
      <div className="skel skel-row" />
      <div className="skel skel-row" />
      <div className="skel skel-card short" />
    </main>
  );
}
