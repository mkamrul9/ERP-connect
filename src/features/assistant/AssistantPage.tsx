'use client';

import AppHeader from '@/components/layout/AppHeader';
import AssistantChat from './AssistantChat';
export default function AssistantPage() {
  return <><AppHeader /><div className="assistant-page"><h1 className="sr-only">Assistant</h1><AssistantChat /></div></>;
}
