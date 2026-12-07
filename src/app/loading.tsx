import { DashboardSkeleton } from "@/components/dash/Skeleton";

/** Shown the instant a page is clicked, while its data loads. */
export default function Loading() {
  return (
    <div className="space-y-6">
      <div className="skel" style={{ height: 56, maxWidth: 420 }} />
      <DashboardSkeleton />
    </div>
  );
}
