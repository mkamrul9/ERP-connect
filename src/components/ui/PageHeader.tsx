import type { ReactNode } from 'react';
export default function PageHeader({
  title,
  description,
  children
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return <div className="page-intro"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{children && <div className="page-intro-actions">{children}</div>}</div>;
}
