const strokes = Array.from({ length: 22 }, (_, index) => {
  const offset = index / 21;
  return `M0 52 C54 ${88 - 35 * offset} 76 ${-17 + 48 * offset} 128 ${17 + 21 * offset} S206 ${100 - 80 * offset} 247 ${48 - 25 * offset}`;
});

/** Non-interactive, theme-aware accent shared by the creator and draft review. */
export function DraftSignalWave({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 240 80" preserveAspectRatio="none" fill="none">
      <g stroke="currentColor" strokeWidth=".8">
        {strokes.map((d, i) => <path key={i} d={d} opacity={0.55 - i / 56} />)}
      </g>
      <g fill="currentColor" stroke="var(--background)" strokeWidth="1.4">
        <circle cx="90" cy="15" r="3" />
        <circle cx="128" cy="17" r="3" />
        <circle cx="213" cy="71" r="3" />
      </g>
    </svg>
  );
}
