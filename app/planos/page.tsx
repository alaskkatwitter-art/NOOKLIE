import { notFound } from 'next/navigation';
import { getAuthenticatedUserContext } from '@/lib/auth/session';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { canTestPlans } from '@/lib/plans/pilot-access';
import PlansPilot from './pilot';
import './plans.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Planos do Nooklie', robots: { index: false, follow: false } };

export default async function PlansPage() {
  if (!getD1PreviewDatabase('auth')) notFound();
  const viewer = await getAuthenticatedUserContext();
  if (!viewer || !canTestPlans(viewer.userId)) notFound();
  return <PlansPilot key={viewer.userId} accountId={viewer.userId} />;
}
