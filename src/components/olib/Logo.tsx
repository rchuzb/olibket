export function LogoMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="9" fill="currentColor" />
      <path d="M9 13h14l-1.4 11.2a2 2 0 0 1-2 1.8h-7.2a2 2 0 0 1-2-1.8L9 13Z" fill="none" stroke="white" strokeWidth="2" strokeLinejoin="round" />
      <path d="M12.5 19.5l2.5 2.5 4.5-5" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 10h16M13.5 10V8h5v2" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
