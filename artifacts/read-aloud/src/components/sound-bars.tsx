import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';

interface SoundBarsProps {
  count: number;
  /** 0 to 1. Bars past this point stay pale. Defaults to all filled. */
  progress?: number;
  active?: boolean;
  className?: string;
  barClassName?: string;
}

function barHeight(index: number): number {
  const wave =
    Math.sin(index * 0.72 + 0.6) * 0.45 + Math.sin(index * 1.93) * 0.3;
  return 0.28 + Math.abs(wave) * 0.96;
}

export function SoundBars({
  count,
  progress = 1,
  active = false,
  className,
  barClassName = 'bg-primary',
}: SoundBarsProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex items-stretch gap-[3px]',
        active && 'sound-bars-active',
        className,
      )}
    >
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={cn(
            'sound-bar min-w-0 flex-1 rounded-full',
            i < Math.round(progress * count) ? barClassName : 'bg-[hsl(203_88%_76%)]',
          )}
          style={
            {
              '--h': barHeight(i).toFixed(3),
              '--d': `${-((i * 0.17) % 1.1).toFixed(2)}s`,
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-3 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
      <SoundBars count={5} className="h-8 w-9" />
      EZ Text to Audio
    </span>
  );
}
