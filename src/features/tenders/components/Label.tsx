'use client';

import type { ReactNode } from 'react';
import { fieldLabelStyle } from '@/features/tenders/tender.constants';
export function Label({
  children,
  optional
}: {
  children: React.ReactNode;
  optional?: boolean;
}) {
  return <div style={fieldLabelStyle}>
      {children}
      {optional ? ' (optional)' : ''}
    </div>;
}
