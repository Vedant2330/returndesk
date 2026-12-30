import { Suspense } from "react";
import Queue from "@/components/Queue";
import { Loading } from "@/components/Common";
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Queue />
    </Suspense>
  );
}
