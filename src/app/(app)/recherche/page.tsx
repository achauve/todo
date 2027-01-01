import type { Metadata } from "next";

import { SearchScreen } from "@/features/search/search-screen";

export const metadata: Metadata = { title: "Recherche" };

export default function SearchPage() {
  return <SearchScreen />;
}
