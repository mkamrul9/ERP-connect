'use client';

import type { ReactNode } from 'react';
import { fieldLabelStyle } from '@/features/credentials/credential.constants';
export function FieldLabel({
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
