import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export function StaffHeader({ title, description, icon: Icon, children }: {
  title: string; description?: string; icon: LucideIcon; children?: ReactNode;
}) {
  return (
    <header className="staff-banner">
      <span className="staff-banner-icon"><Icon size={30} aria-hidden="true" /></span>
      <div className="min-w-0 flex-1">
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {children && <div className="staff-banner-actions">{children}</div>}
    </header>
  );
}

export function StaffMetric({ icon: Icon, label, value }: {
  icon: LucideIcon; label: string; value: number | string;
}) {
  return (
    <span className="staff-metric">
      <Icon size={18} aria-hidden="true" />
      <strong>{value}</strong>
      <span>{label}</span>
    </span>
  );
}

export function StaffStatus({ state, children }: { state: string; children: ReactNode }) {
  const tone = ['pending', 'todo', 'draft'].includes(state) ? 'waiting'
    : ['in_review', 'review', 'doing'].includes(state) ? 'progress'
      : ['resolved', 'reviewed', 'published', 'approved', 'done', 'active'].includes(state) ? 'done' : 'neutral';
  return <span className="staff-status" data-tone={tone}>{children}</span>;
}
