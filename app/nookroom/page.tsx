import { redirect } from 'next/navigation';
import { nookroomAccess } from '@/lib/community/nookroom-access';
import Room from './room';
import './room.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'NookRoom', robots: { index: false, follow: false } };

export default async function NookRoomPage() {
  const access = await nookroomAccess();
  if (!access) redirect('/login?next=%2Fnookroom');
  return <Room initial={await access.state()} />;
}
