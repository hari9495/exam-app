import { Check } from 'lucide-react';

export function TickList({ items, className = 'ticks' }: { items: readonly string[]; className?: string }) {
  return (
    <ul className={className}>
      {items.map((i) => (
        <li key={i}><Check size={16} strokeWidth={2} aria-hidden />{i}</li>
      ))}
    </ul>
  );
}
