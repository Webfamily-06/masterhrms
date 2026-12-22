import { LoadingState } from "@/components/system-states/loading-state";

export default function CalendarRouteLoading() {
  return (
    <div className="p-6 space-y-6">
      <LoadingState variant="table" />
    </div>
  );
}
