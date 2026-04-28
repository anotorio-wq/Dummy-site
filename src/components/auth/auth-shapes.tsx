export function AuthShapes() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden>
      {/* Outer ring — top-right corner bleed */}
      <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full border border-white/[0.07]" />
      {/* Mid ring — same center, tighter */}
      <div className="absolute -top-8 -right-8 w-56 h-56 rounded-full border border-white/[0.06]" />
      {/* Small accent ring — floating mid-panel */}
      <div className="absolute top-1/2 right-20 -translate-y-1/2 w-24 h-24 rounded-full border border-white/[0.09]" />

      {/* Diamond — lower left */}
      <div className="absolute bottom-32 left-16 w-10 h-10 border border-white/[0.12] rotate-45" />
      {/* Tiny diamond — upper area */}
      <div className="absolute top-36 left-10 w-5 h-5 border border-white/[0.1] rotate-45" />

      {/* Cross markers */}
      <svg
        className="absolute top-24 left-14 opacity-20"
        width="14" height="14" viewBox="0 0 14 14"
        fill="none" stroke="white" strokeWidth="1.2"
      >
        <line x1="7" y1="0" x2="7" y2="14" />
        <line x1="0" y1="7" x2="14" y2="7" />
      </svg>
      <svg
        className="absolute bottom-40 right-24 opacity-15"
        width="14" height="14" viewBox="0 0 14 14"
        fill="none" stroke="white" strokeWidth="1.2"
      >
        <line x1="7" y1="0" x2="7" y2="14" />
        <line x1="0" y1="7" x2="14" y2="7" />
      </svg>
      <svg
        className="absolute top-1/2 left-1/3 opacity-10"
        width="10" height="10" viewBox="0 0 10 10"
        fill="none" stroke="white" strokeWidth="1"
      >
        <line x1="5" y1="0" x2="5" y2="10" />
        <line x1="0" y1="5" x2="10" y2="5" />
      </svg>

      {/* Scattered dots */}
      <div className="absolute top-1/4 left-6 w-1.5 h-1.5 rounded-full bg-white/25" />
      <div className="absolute top-2/3 left-1/4 w-1 h-1 rounded-full bg-white/20" />
      <div className="absolute bottom-1/3 right-14 w-1.5 h-1.5 rounded-full bg-white/25" />
      <div className="absolute top-2/5 right-1/3 w-1 h-1 rounded-full bg-white/15" />

      {/* Blue glow — bottom left depth */}
      <div
        className="absolute -bottom-12 -left-12 w-64 h-64 rounded-full opacity-20"
        style={{ background: 'var(--dept)', filter: 'blur(70px)' }}
      />
    </div>
  );
}
