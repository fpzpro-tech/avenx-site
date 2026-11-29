import type { Metadata } from "next";
import { AuthForm } from "@/components/app/AuthForm";

export const metadata: Metadata = { title: "Nouveau mot de passe · AVENX", robots: { index: false } };

export default function Page() {
  return <AuthForm mode="reset" />;
}
