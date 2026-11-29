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
  const staff = await moderationStaff();
  if (!staff) redirect(reprimands?.max_level ? "/moderacao/repreensoes" : "/login");
  return (
    <ModerationWorkspace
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
