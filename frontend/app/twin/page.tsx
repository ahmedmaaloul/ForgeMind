import { Suspense } from "react";
import TwinView from "@/components/twin/twin-view";
export const metadata = { title: "Digital twin · ForgeMind" };
export default function Page() {
  return (
    <Suspense>
      <TwinView />
    </Suspense>
  );
}
