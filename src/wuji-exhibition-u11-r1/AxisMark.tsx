export function AxisMark({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 64 64"
      width="24"
      height="24"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="u11-axis-metal" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="currentColor" stopOpacity="1" />
          <stop offset="52%" stopColor="currentColor" stopOpacity="0.72" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.96" />
        </linearGradient>
      </defs>
      <g fill="url(#u11-axis-metal)">
        <path d="M11 29.5L21 24v28.5L11 58z" />
        <path d="M27 16.5L37 11v39L27 55.5z" />
        <path d="M43 13.5L53 8v29L43 42.5z" />
      </g>
    </svg>
  );
}
