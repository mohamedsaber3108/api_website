import WaslApp from "./wasl-app";
import { serverLang } from "./lang-server";
import { RouteInitial } from "../lib/route-initial";
import { screenFor } from "../lib/route-state";

// TE-11b: an unknown path answers 404 and paints "Page not found" at once, instead of 200 with the home screen first.
export default async function NotFound() {
  return <RouteInitial screen={screenFor("not-found")}><WaslApp initialLang={await serverLang()} /></RouteInitial>;
}
