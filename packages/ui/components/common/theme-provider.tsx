import { createContext, useContext } from "react";
import { ThemeProvider as NextThemesProvider, useTheme as useNextTheme } from "next-themes";
import { TooltipProvider } from "../ui/tooltip";

/** Platforms can own durable preferences while shared controls keep one API. */
export type ThemeAdapter = Pick<ReturnType<typeof useNextTheme>, "theme" | "resolvedTheme" | "systemTheme"> & {
  setTheme: (value: Parameters<ReturnType<typeof useNextTheme>["setTheme"]>[0]) => void | Promise<boolean>;
};
const ThemeAdapterContext = createContext<ThemeAdapter | null>(null);

export function useTheme(): Omit<ReturnType<typeof useNextTheme>, keyof ThemeAdapter> & ThemeAdapter {
  const theme = useNextTheme();
  const adapter = useContext(ThemeAdapterContext);
  return adapter ? { ...theme, ...adapter } : theme;
}

export function ThemeProvider({
  children,
  adapter,
  ...props
}: React.ComponentProps<typeof NextThemesProvider> & { adapter?: ThemeAdapter }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      {...props}
      {...(adapter ? { forcedTheme: adapter.resolvedTheme } : {})}
    >
      <ThemeAdapterContext.Provider value={adapter ?? null}>
        <TooltipProvider delay={500}>{children}</TooltipProvider>
      </ThemeAdapterContext.Provider>
    </NextThemesProvider>
  );
}
