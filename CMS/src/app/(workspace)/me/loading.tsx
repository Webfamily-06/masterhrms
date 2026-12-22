import { LoadingState } from "@/components/system-states/loading-state";

export default function EmployeePortalLoading() {
  return (
    <div className="p-6 space-y-6">
      <LoadingState variant="stats" />
      <LoadingState variant="cards" />
    </div>
  );
}
