const petals = [0, 72, 144, 216, 288];

/** The five-petal mark of the personal app: its logo, and a quiet decoration on cards. */
export default function Flower({ className, veins = false }: { className?: string; veins?: boolean }) {
  return (
    <svg viewBox="-50 -50 100 100" className={className} aria-hidden="true" focusable="false">
      {petals.map((angle) => (
        <g key={angle} transform={`rotate(${angle})`}>
          <path d="M0-4C-20-14-22-34 0-49 22-34 20-14 0-4Z" fill="currentColor" />
          {veins && <path d="M0-9V-38M0-18l-7-8M0-18l7-8M0-27l-6-6M0-27l6-6" fill="none" stroke="var(--flower-vein)" strokeWidth="1.1" strokeLinecap="round" />}
        </g>
      ))}
    </svg>
  );
}
