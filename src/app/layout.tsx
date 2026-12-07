import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { DEMO_MODE, REPO_URL } from "@/lib/demo";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Meeting to Backlog",
  description: "Turn a stakeholder meeting transcript into reviewed user stories for Jira or Azure DevOps.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <header className="border-b border-line bg-surface">
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
            <Link href="/" className="flex shrink-0 items-center gap-2 whitespace-nowrap font-semibold tracking-tight">
              <span aria-hidden className="grid size-7 place-items-center rounded-md bg-accent text-sm text-white">
                M→B
              </span>
              Meeting to Backlog
              {DEMO_MODE && (
                <span className="hidden rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent sm:inline">
                  Live demo
                </span>
              )}
            </Link>
            {DEMO_MODE ? (
              <nav className="flex gap-4 whitespace-nowrap text-sm text-muted sm:gap-6">
                <Link href="/" className="hover:text-foreground">
                  <span className="sm:hidden">Samples</span>
                  <span className="hidden sm:inline">Sample meetings</span>
                </Link>
                <a href={REPO_URL} target="_blank" rel="noreferrer" className="hover:text-foreground">
                  <span className="sm:hidden">Code ↗</span>
                  <span className="hidden sm:inline">Get the code ↗</span>
                </a>
              </nav>
            ) : (
              <nav className="flex gap-4 whitespace-nowrap text-sm text-muted sm:gap-6">
                <Link href="/" className="hover:text-foreground">
                  New meeting
                </Link>
                <Link href="/metrics" className="hover:text-foreground">
                  Metrics
                </Link>
              </nav>
            )}
          </div>
        </header>
        <main className="flex-1">{children}</main>
      </body>
    </html>
  );
}
