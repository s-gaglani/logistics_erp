import { AccessPortal } from "../../../features/access/access-portal";

export default async function WorkspacePage({
  params,
}: {
  params: Promise<{ workspace: string }>;
}) {
  const { workspace } = await params;
  return <AccessPortal workspaceId={workspace} />;
}
