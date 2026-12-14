import type { Metadata } from "next";
import { LegalPage } from "@/components/site/LegalPage";

export const metadata: Metadata = {
  title: "Politique de confidentialité · AVENX",
  description: "Quelles données AVENX garde, pourquoi, avec qui elles sont partagées, et comment les récupérer ou les effacer.",
  alternates: { canonical: "/confidentialite" },
};

const UPDATED = "14 décembre 2026";

export default function ConfidentialitePage() {
  return (
    <LegalPage
      kicker="Confidentialité"
      title="Politique de confidentialité"
      intro={<>Ce que l&apos;app et le site AVENX gardent sur toi, et pourquoi. Mise à jour le {UPDATED}.</>}
      sections={[
        {
          title: "Qui est responsable",
          body: (
            <p>
              AVENX (www.avenx.fr, applications iPhone et Android). Pour toute question ou demande sur tes données :{" "}
              <a className="g-link" href="mailto:contact@avenx.app">
                contact@avenx.app
              </a>
              .
            </p>
          ),
        },
        {
          title: "Les données que nous gardons",
          body: (
            <ul>
              <li>Ton compte : e-mail et mot de passe (chiffré).</li>
              <li>Ton profil : pseudo, photo, sexe, âge, taille, poids, niveau, salle principale, matériel disponible.</li>
              <li>Ton entraînement : séances, séries, charges, programmes, XP, missions, défis, records, ressenti et gênes signalées au bilan.</li>
              <li>Le social : amis, réactions, avis et salles ou spots proposés, fiche binôme, messages privés et signalements.</li>
              <li>Ton abonnement : statut Premium et dates. Les paiements sont traités par Stripe, Apple ou Google : AVENX ne voit jamais ta carte.</li>
              <li>Sur l&apos;app iPhone / Android : un identifiant technique du téléphone pour t&apos;envoyer des notifications, si tu les acceptes.</li>
            </ul>
          ),
        },
        {
          title: "Ce qui n'est jamais gardé ni montré",
          body: (
            <ul>
              <li>Ta position : elle sert seulement, sur ton téléphone, à centrer la carte. Elle n&apos;est ni enregistrée ni montrée aux autres.</li>
              <li>Ton e-mail, ton âge, ton poids et ta taille ne sont jamais publics.</li>
              <li>Aucune publicité, aucune revente de données.</li>
            </ul>
          ),
        },
        {
          title: "Pourquoi",
          body: (
            <ul>
              <li>Faire marcher l&apos;app : programmes adaptés, suivi des séances, classements, messagerie (exécution du service).</li>
              <li>Protéger la communauté : modération des messages, des avis et des photos (intérêt légitime).</li>
              <li>Mesurer l&apos;audience avec Google Analytics, seulement si tu l&apos;as accepté (consentement, modifiable via « Cookies »).</li>
            </ul>
          ),
        },
        {
          title: "Intelligence artificielle",
          body: (
            <p>
              Certaines fonctions envoient le strict nécessaire à un modèle d&apos;IA, via Vercel AI Gateway : le texte d&apos;une gêne
              signalée au bilan et les messages privés (modèles Anthropic Claude) pour adapter le programme et filtrer les abus, et
              ta photo si tu demandes l&apos;avatar IA (modèles d&apos;image OpenAI), avec ton accord explicite. Ces données ne
              servent pas à entraîner les modèles.
            </p>
          ),
        },
        {
          title: "Nos prestataires",
          body: (
            <ul>
              <li>Supabase (base de données et comptes, hébergée à Paris) et Vercel (hébergement du site).</li>
              <li>Stripe (paiement sur le web), Apple et Google via RevenueCat (abonnements dans les apps).</li>
              <li>Apple Push Notification service et Firebase Cloud Messaging (notifications).</li>
              <li>Brevo et Resend (e-mails), Google Analytics (audience, si accepté).</li>
            </ul>
          ),
        },
        {
          title: "Combien de temps",
          body: <p>Tant que ton compte existe. À la suppression du compte, tout est effacé, sauf les factures que la loi nous oblige à garder.</p>,
        },
        {
          title: "Tes droits",
          body: (
            <p>
              Tu peux consulter, corriger, télécharger ou effacer tes données à tout moment : Profil &gt; Confidentialité dans
              l&apos;app (« Télécharger mes données », « Supprimer mon compte »), ou par e-mail à{" "}
              <a className="g-link" href="mailto:contact@avenx.app">
                contact@avenx.app
              </a>
              . Tu peux aussi saisir la CNIL (cnil.fr). Voir aussi{" "}
              <a className="g-link" href="/suppression-compte">
                la suppression de compte
              </a>
              .
            </p>
          ),
        },
        {
          title: "Mineurs",
          body: <p>La messagerie privée et la recherche de binôme sont réservées aux athlètes majeurs.</p>,
        },
      ]}
    />
  );
}
