/**
 * A onda do Screen: barrinhas de som. Ativa (tem gente falando/na call), sobem e descem em
 * ritmos diferentes; parada, viram pontinhos. Com animações desligadas fica parada na altura média.
 */
export function Wave({ active = false, className = '' }: { active?: boolean; className?: string }) {
  return (
    <span aria-hidden="true" className={`wave ${className}`} data-active={active || undefined}>
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}
