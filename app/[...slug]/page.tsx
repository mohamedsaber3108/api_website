import { notFound } from "next/navigation";
import WaslApp from "../wasl-app";
import { serverLang } from "../lang-server";
import { parseLocation } from "../../lib/route-state";

export default async function ProductRoute({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params;
  // TE-11b: a path no screen owns gets a real 404 (app/not-found.tsx), not a 200 that swaps to "Page not found".
  if (parseLocation({ pathname: `/${slug.join("/")}`, search: "" }).page === "not-found") notFound();
  return <WaslApp initialLang={await serverLang()} />;
}
