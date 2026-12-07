import { PageSkeleton } from "../features/access/skeletons";

/** Shown inside the persistent shell while a route segment streams in. */
export default function Loading() {
  return <PageSkeleton label="Loading page…" />;
}
