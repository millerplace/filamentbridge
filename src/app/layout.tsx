import type { Metadata } from "next";
import Link from "next/link";
import { Database, Home, Settings, SlidersHorizontal } from "lucide-react";
import "./globals.css";

export const metadata: Metadata = {
  title: "FilamentBridge",
  description: "Local TigerTag to Bambu P1S filament bridge"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="min-h-screen">
          <header className="border-b border-line bg-white">
            <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4">
              <Link href="/" className="flex items-center gap-3 font-semibold text-ink">
                <Database className="h-5 w-5 text-mint" aria-hidden="true" />
                <span>FilamentBridge</span>
              </Link>
              <nav className="flex items-center gap-2 text-sm">
                <Link className="focus-ring inline-flex items-center gap-2 rounded-md px-3 py-2 hover:bg-panel" href="/">
                  <Home className="h-4 w-4" aria-hidden="true" />
                  Dashboard
                </Link>
                <Link className="focus-ring inline-flex items-center gap-2 rounded-md px-3 py-2 hover:bg-panel" href="/mappings">
                  <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                  Mappings
                </Link>
                <Link className="focus-ring inline-flex items-center gap-2 rounded-md px-3 py-2 hover:bg-panel" href="/settings">
                  <Settings className="h-4 w-4" aria-hidden="true" />
                  Settings
                </Link>
              </nav>
            </div>
          </header>
          <main className="mx-auto max-w-7xl px-5 py-5">{children}</main>
        </div>
      </body>
    </html>
  );
}
