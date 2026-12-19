import React from 'react';
import type { ProjectColorKey } from '../../types/schema';

interface ProjectMarkProps {
  colorKey: ProjectColorKey;
  size?: 'sm' | 'md' | 'lg';
  inverted?: boolean;
  className?: string;
}

/**
 * Dual-coded project marker (de-conflicted hue + distinct geometric shape via clip-path).
 * Pure decorative mark (no text inside, respecting the 12px typography floor).
 *
 * Shape mapping by persisted ProjectColorKey:
 * - indigo  -> circle
 * - teal    -> rounded square
 * - amber   -> triangle
 * - purple  -> diamond
 * - rose    -> hexagon
 * - emerald -> pentagon
 */
const SHAPE_CLIP_PATH: Record<ProjectColorKey, string> = {
  indigo: 'circle(50% at 50% 50%)',
  teal: 'inset(6% round 2px)',
  amber: 'polygon(50% 4%, 96% 92%, 4% 92%)',
  purple: 'polygon(50% 2%, 98% 50%, 50% 98%, 2% 50%)',
  rose: 'polygon(25% 5%, 75% 5%, 100% 50%, 75% 95%, 25% 95%, 0% 50%)',
  emerald: 'polygon(50% 2%, 98% 38%, 80% 96%, 20% 96%, 2% 38%)',
};

const COLOR_VAR_MAP: Record<ProjectColorKey, string> = {
  indigo: 'var(--proj-indigo)',
  teal: 'var(--proj-teal)',
  amber: 'var(--proj-amber)',
  purple: 'var(--proj-purple)',
  rose: 'var(--proj-rose)',
  emerald: 'var(--proj-emerald)',
};

const SIZE_CLASS: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-2.5 w-2.5',
  md: 'h-3 w-3',
  lg: 'h-3.5 w-3.5',
};

export function ProjectMark({
  colorKey,
  size = 'sm',
  inverted = false,
  className = '',
}: ProjectMarkProps) {
  const safeKey: ProjectColorKey = colorKey in SHAPE_CLIP_PATH ? colorKey : 'indigo';
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 ${SIZE_CLASS[size]} ${className}`}
      style={{
        backgroundColor: inverted ? 'var(--on-accent)' : COLOR_VAR_MAP[safeKey],
        clipPath: SHAPE_CLIP_PATH[safeKey],
      }}
    />
  );
}
