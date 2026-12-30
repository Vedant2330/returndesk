"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="alert" role="alert">
      Couldn’t display this page. <button onClick={reset}>Retry</button>
    </section>
  );
}
