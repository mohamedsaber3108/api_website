'use client';
import { createContext, type ReactNode } from 'react';
import type { Screen } from './route-state';

/** TE-11b: the screen the server already decided (today only "not-found"), so the first client render matches it. */
export const RouteInitialContext = createContext<Screen | null>(null);

export function RouteInitial({ screen, children }: { screen: Screen; children: ReactNode }) {
  return <RouteInitialContext.Provider value={screen}>{children}</RouteInitialContext.Provider>;
}
