import Link from "next/link";

import { APP_NAME } from "@/lib/app";
import { ACCOUNT_PAGE } from "@/lib/auth/protocol";

/** Empty home page, until the shell and the screens arrive. */
export default function HomePage() {
  return (
    <main className="mx-auto max-w-2xl px-4 pt-[calc(env(safe-area-inset-top)+1.5rem)]">
      <h1 className="text-2xl font-semibold">{APP_NAME}</h1>
      <Link href={ACCOUNT_PAGE}>Compte</Link>
    </main>
  );
}
