import { Suspense } from "react";
import RunView from "@/components/run-view";
export default function Page() {
  return (
    <Suspense>
      <RunView reports />
    </Suspense>
  );
}
