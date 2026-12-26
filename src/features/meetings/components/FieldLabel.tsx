'use client';

import type { ReactNode } from 'react';
import { fieldLabelStyle } from '@/features/meetings/meeting.constants';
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
