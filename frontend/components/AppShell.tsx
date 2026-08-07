"use client";

import { Briefcase, LayoutDashboard, LogOut, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

import { useAuth } from "@/lib/auth";
import { Spinner } from "./ui";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/jobs", label: "Jobs", icon: Briefcase },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading) return <Spinner label="Checking your session…" />;
  if (!user) return null;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-white/5 bg-ink-950/80 backdrop-blur-xl">
        <div className="flex h-20 w-full items-center gap-8 pl-6 pr-10">
          <Link href="/dashboard" className="font-display text-xl font-bold text-white">
            AI Powered Resume Shortlisting
          </Link>

          <nav className="flex items-center gap-2">
            {NAV.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-2 rounded-lg px-4 py-2 text-base transition-colors ${
                    active ? "bg-white/10 text-white" : "text-slate-400 hover:text-white"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  {label}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-4">
            <Link
              href="/jobs/new"
              className="flex items-center gap-1.5 rounded-lg bg-accent-500 px-4 py-2 text-base font-semibold text-ink-950 transition-colors hover:bg-accent-600"
            >
              <Plus className="h-5 w-5" />
              New job
            </Link>
            <div className="hidden text-right sm:block">
              <div className="text-sm font-medium text-white">{user.full_name}</div>
              {user.company_name && (
                <div className="text-xs text-slate-500">{user.company_name}</div>
              )}
            </div>
            <button
              onClick={logout}
              className="rounded-lg p-2.5 text-slate-400 transition-colors hover:bg-white/5 hover:text-white"
              aria-label="Sign out"
            >
              <LogOut className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-6 py-8">{children}</main>
    </div>
  );
}
