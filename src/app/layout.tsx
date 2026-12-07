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
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-6">
            <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
              <span aria-hidden className="grid size-7 place-items-center rounded-md bg-accent text-sm text-white">
                M→B
              </span>
              Meeting to Backlog
              {DEMO_MODE && (
                <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">Live demo</span>
              )}
            </Link>
            {DEMO_MODE ? (
              <nav className="flex gap-6 text-sm text-muted">
                <Link href="/" className="hover:text-foreground">
                  Sample meetings
                </Link>
                <a href={REPO_URL} target="_blank" rel="noreferrer" className="hover:text-foreground">
                  Get the code ↗
                </a>
              </nav>
            ) : (
              <nav className="flex gap-6 text-sm text-muted">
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
