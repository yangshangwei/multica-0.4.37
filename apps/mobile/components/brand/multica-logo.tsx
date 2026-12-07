/**
 * Multica Enhanced wordmark / sigil (Monolith M+ with warm molten-orange "+").
 * 1:1 vector copy of docs/assets/logo-light.svg — keep this file and the SVG in sync.
 *
 * react-native-svg does not resolve CSS `currentColor`, so callers must pass
 * `color` explicitly. For theme-aware usage, pair with `useColorScheme` +
 * `THEME` token from `@/lib/theme`.
 */
import Svg, { Path, Rect } from "react-native-svg";
import { THEME } from "@/lib/theme";
import { useColorScheme } from "@/lib/use-color-scheme";

interface MulticaLogoProps {
  size?: number;
  color?: string;
}

export function MulticaLogo({ size = 48, color }: MulticaLogoProps) {
  const { isDarkColorScheme } = useColorScheme();
  const resolvedColor =
    color ?? (isDarkColorScheme ? THEME.dark.foreground : THEME.light.foreground);
  const accentColor = isDarkColorScheme ? "#F97316" : "#EA580C";

  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Path
        fill={resolvedColor}
        d="M10 53V13H20L32 30.5L38.2 22L44 29.6L32 46.2L19.5 29V53H10Z"
      />
      <Rect x="44.5" y="32" width="9.5" height="21" fill={resolvedColor} />
      <Path
        fill={accentColor}
        d="M46.75 10.5H51.75V16H57.25V21H51.75V26.5H46.75V21H41.25V16H46.75V10.5Z"
      />
    </Svg>
  );
}
