"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import RequestForm from "@/components/RequestForm";
import { Loading } from "@/components/Common";
import { listUrl } from "@/client/listUrl";
function NewRequest() {
  const back = listUrl(useSearchParams());
  return (
    <div className="grid gap-5 max-w-3xl mx-auto">
      <Link className="link w-fit" href={back}>
        ← Back to requests
      </Link>
      <h1>New request</h1>
      <RequestForm back={back} allowScan />
    </div>
  );
}
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <NewRequest />
    </Suspense>
  );
}
