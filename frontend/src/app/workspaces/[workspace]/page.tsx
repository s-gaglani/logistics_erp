import { WorkspaceView } from "../../../features/access/workspace-view";

export default async function WorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ workspace: string }>;
  searchParams: Promise<{ section?: string | string[] }>;
}) {
  const { workspace } = await params;
  const { section } = await searchParams;
  return (
    <WorkspaceView
      key={workspace}
      workspaceId={workspace}
      section={typeof section === "string" ? section : undefined}
    />
  );
}
