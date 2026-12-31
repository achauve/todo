import type { Metadata } from "next";

import { UpdateNotice } from "@/components/pwa/update-notice";
import { SignInScreen } from "@/features/auth/sign-in-screen";

export const metadata: Metadata = { title: "Connexion" };

/** A static document like the others, so that it opens offline too. */
export default function SignInPage() {
  return (
    <>
      <UpdateNotice />
      <SignInScreen />
    </>
  );
}
