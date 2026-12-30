import Link from "next/link";
import "./globals.css";
export const metadata = {
  title: "ReturnDesk · Returns workspace",
  description: "Find, review and resolve store returns.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="bg-white border-b border-line h-14">
          <div className="wrap flex h-full items-center justify-between">
            <Link
              href="/"
              className="flex items-center gap-2 text-lg font-bold tracking-tight"
            >
              <span className="logo" aria-hidden />
              ReturnDesk
            </Link>
            <span className="text-xs font-medium text-muted">
              Demo · fictional data
            </span>
          </div>
        </header>
        <main className="wrap py-6 md:py-8">{children}</main>
      </body>
    </html>
  );
}
