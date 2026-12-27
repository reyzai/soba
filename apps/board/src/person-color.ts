import type { CSSProperties } from 'react';

declare module 'react' {
  interface CSSProperties {
    '--person'?: string;
    '--person-strong'?: string;
  }
}

// The colour of a person, and a darker one that white text can stand on.
export function toPersonStyle(color: string): CSSProperties {
  return {
    '--person': color,
    '--person-strong': `color-mix(in oklab, ${color} 70%, black)`,
  };
}
