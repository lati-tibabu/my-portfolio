/** Small line drawings for the three solutions. Dashed `flow` paths animate on hover. */
const drawings = {
  // Business modules connected to one core system.
  erp: (
    <>
      <path className="flow" d="M160 70 L62 32 M160 70 L62 108 M160 70 L258 32 M160 70 L258 108" />
      <rect className="solid" x="132" y="48" width="56" height="44" rx="10" />
      {[[34, 18], [34, 94], [230, 18], [230, 94]].map(([x, y]) => (
        <rect key={`${x}-${y}`} className="node" x={x} y={y} width="56" height="28" rx="7" />
      ))}
    </>
  ),
  // Stacked app windows.
  product: (
    <>
      <rect className="node back" x="98" y="14" width="164" height="92" rx="10" />
      <rect className="node" x="58" y="34" width="164" height="92" rx="10" />
      <path d="M58 54 H222" />
      {[70, 80, 90].map((x) => <circle key={x} className="solid" cx={x} cy="44" r="2.5" />)}
      <path d="M74 74 H146 M74 90 H122" />
      <rect className="solid" x="168" y="88" width="38" height="20" rx="10" />
    </>
  ),
  // A task that loops through steps by itself.
  automation: (
    <>
      <path className="flow" d="M92 70 C92 18 228 18 228 70 C228 122 92 122 92 70" />
      <circle className="node" cx="92" cy="70" r="18" />
      <circle className="node" cx="228" cy="70" r="18" />
      <circle className="solid" cx="160" cy="70" r="22" />
      <path className="knockout" d="M163 56 L151 73 H161 L157 85 L170 67 H160 Z" />
    </>
  ),
};

export type SolutionKind = keyof typeof drawings;

export default function SolutionArt({ kind }: { kind: SolutionKind }) {
  return (
    <svg className="sol-art" viewBox="0 0 320 140" aria-hidden="true">
      {drawings[kind]}
    </svg>
  );
}
