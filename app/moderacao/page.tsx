import { staffAccess } from '@/lib/nookcare/moderation';
import { getSessionTokenHash } from '@/lib/auth/session';
import { getReprimandAccess } from '@/lib/database/d1-moderation-reprimands';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { redirect } from "next/navigation";
import { moderationStaff } from "@/lib/moderation/staff";
import { hasStaffPermission } from "@/lib/admin/authorization";
import ModerationWorkspace from "./workspace";
export const dynamic = "force-dynamic";
export default async function Page() {
  const db = getD1PreviewDatabase('auth');
  const hash = db ? await getSessionTokenHash() : null;
  const reprimands = db && hash ? await getReprimandAccess(db, hash) : null;
  const triage = db && hash ? await db.prepare('SELECT 1 FROM d1_community_triage_staff WHERE token_hash=?').bind(hash).first() : null;
  const nookCare = db && hash ? await staffAccess(db,hash) : null;
  const staff = await moderationStaff();
  if (!staff) redirect((reprimands?.max_level || triage) ? "/moderacao/repreensoes" : nookCare ? "/moderacao/nookcare" : "/login");
  return (
    <ModerationWorkspace
      canAccessNookCare={Boolean(nookCare)}
      canAccessTriage={Boolean(triage)}
      canAccessReprimands={Boolean(reprimands?.max_level)}
      canManage={
        staff.isPlatformAdmin ||
        (await hasStaffPermission(
          staff,
          "moderation.manage",
          staff.departmentId,
        ))
      }
    />
  );
}
