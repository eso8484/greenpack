"use client";

import { createContext, useContext, type ReactNode } from "react";

/**
 * The server's FOODSTUFF_ONLY answer, handed to client components.
 *
 * The env var is server-only (src/lib/storefront-mode.ts), so the root layout
 * reads it once per request and passes it down through AppChrome. Client code
 * must read the mode from here, never from `process.env` — in the browser that
 * is always undefined.
 */
interface StorefrontMode {
  foodstuffOnly: boolean;
}

const StorefrontModeContext = createContext<StorefrontMode>({ foodstuffOnly: true });

export function StorefrontModeProvider({
  foodstuffOnly,
  children,
}: StorefrontMode & { children: ReactNode }) {
  return (
    <StorefrontModeContext.Provider value={{ foodstuffOnly }}>
      {children}
    </StorefrontModeContext.Provider>
  );
}

export function useStorefrontMode(): StorefrontMode {
  return useContext(StorefrontModeContext);
}
