import { Sunrise } from 'lucide-react';

/** The "early" sunrise icon with a slash through it: "can come, but not early". */
export default function NoEarlyIcon({ size = 14, className = '' }: { size?: number; className?: string }) {
  return (
    <span className={`no-early-icon ${className}`} aria-hidden="true">
      <Sunrise size={size} />
    </span>
  );
}
