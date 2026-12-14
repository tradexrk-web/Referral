"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  ChevronDown,
  ChevronRight,
  Clock,
  DollarSign,
  FileBarChart2,
  GitCompareArrows,
  LayoutDashboard,
  LogOut,
  Mail,
  Plus,
  Search,
  Settings,
  Users,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { NotificationLog } from "@/types/crm";

export function AppShell({
  title,
  breadcrumbs,
  children,
}: {
  title: string;
  breadcrumbs?: { label: string; href?: string }[];
  children: React.ReactNode;
}) {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [referralsOpen, setReferralsOpen] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [notifications, setNotifications] = useState<NotificationLog[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    apiRequest<NotificationLog[]>("/notifications?unread_only=true")
      .then(setNotifications)
      .catch(() => {});
  }, [user, pathname]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-sm font-medium text-slate-500">Loading Sandra Rathe CRM...</div>
      </div>
    );
  }

  if (!user) return null;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm.trim()) return;
    router.push(`/referrals/inbound?search=${encodeURIComponent(searchTerm.trim())}`);
  };

  const handleMarkRead = async (id: number) => {
    await apiRequest(`/notifications/${id}/read`, { method: "PATCH" }).catch(() => {});
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  const navLinkClass = (active: boolean) =>
    cn(
      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-200",
      active
        ? "bg-gold-500/15 text-gold-400 border-l-2 border-gold-500"
        : "text-zinc-300 hover:bg-white/5 hover:text-white"
    );

  return (
    <div className="flex min-h-screen foritus-bg">
      {/* Persistent Left Sidebar - Foritus Obsidian & Gold */}
      <aside className="fixed inset-y-0 left-0 z-30 flex w-64 flex-col bg-[#111111] text-white border-r border-zinc-800">
        <div className="flex h-16 items-center gap-3 border-b border-zinc-800 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-gold-400 to-gold-600 text-sm font-bold text-[#111111] shadow-sm">
            SR
          </div>
          <div className="min-w-0">
            <div className="truncate font-serif text-sm font-semibold tracking-tight text-white">
              Sandra Rathe Team
            </div>
            <div className="truncate text-[11px] text-gold-400/90">Referral Management CRM</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          <Link href="/" className={navLinkClass(pathname === "/")}>
            <LayoutDashboard className="h-4 w-4" />
            Dashboard
          </Link>

          <div>
            <button
              type="button"
              onClick={() => setReferralsOpen(!referralsOpen)}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-navy-100 hover:bg-navy-800/70 hover:text-white"
            >
              <span className="flex items-center gap-3">
                <GitCompareArrows className="h-4 w-4" />
                Referrals
              </span>
              {referralsOpen ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </button>
            {referralsOpen && (
              <div className="mt-1 space-y-1 pl-6">
                <Link
                  href="/referrals/inbound"
                  className={navLinkClass(pathname.startsWith("/referrals/inbound"))}
                >
                  <ArrowDownLeft className="h-4 w-4 text-emerald-300" />
                  Inbound
                </Link>
                <Link
                  href="/referrals/outbound"
                  className={navLinkClass(pathname.startsWith("/referrals/outbound"))}
                >
                  <ArrowUpRight className="h-4 w-4 text-sky-300" />
                  Outbound
                </Link>
              </div>
            )}
          </div>

          <Link href="/agents" className={navLinkClass(pathname.startsWith("/agents"))}>
            <Users className="h-4 w-4" />
            Outside Agents
          </Link>

          <Link href="/follow-ups" className={navLinkClass(pathname.startsWith("/follow-ups"))}>
            <Clock className="h-4 w-4" />
            Follow-up Center
          </Link>

          <Link href="/commissions" className={navLinkClass(pathname.startsWith("/commissions"))}>
            <DollarSign className="h-4 w-4" />
            Commissions
          </Link>

          <Link
            href="/email-templates"
            className={navLinkClass(pathname.startsWith("/email-templates"))}
          >
            <Mail className="h-4 w-4" />
            Email Templates
          </Link>

          <Link href="/reports" className={navLinkClass(pathname.startsWith("/reports"))}>
            <FileBarChart2 className="h-4 w-4" />
            Reports
          </Link>

          <Link href="/settings" className={navLinkClass(pathname.startsWith("/settings"))}>
            <Settings className="h-4 w-4" />
            Settings
          </Link>
        </nav>

        <div className="border-t border-navy-800 p-3 text-xs text-navy-200">
          <div className="truncate font-medium text-white">{user.full_name}</div>
          <div className="truncate capitalize text-navy-200">{user.role}</div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col pl-64">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-zinc-200/80 bg-[#fefeff]/90 px-6 backdrop-blur-md">
          <div>
            {breadcrumbs && breadcrumbs.length > 0 && (
              <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                {breadcrumbs.map((b, i) => (
                  <React.Fragment key={i}>
                    {i > 0 && <span>/</span>}
                    {b.href ? (
                      <Link href={b.href} className="hover:text-gold-700 transition-colors">
                        {b.label}
                      </Link>
                    ) : (
                      <span>{b.label}</span>
                    )}
                  </React.Fragment>
                ))}
              </div>
            )}
            <h1 className="font-serif text-lg font-semibold text-[#111111]">{title}</h1>
          </div>

          <div className="flex items-center gap-3">
            <form onSubmit={handleSearchSubmit} className="relative hidden md:block">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search referrals, clients, agents..."
                className="w-64 rounded-lg border border-zinc-200 bg-white py-1.5 pl-9 pr-3 text-sm focus:border-gold-500 focus:outline-none"
              />
            </form>

            <Link
              href="/referrals/new"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#111111] px-3.5 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-gold-600"
            >
              <Plus className="h-4 w-4 text-gold-400" />
              New Referral
            </Link>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen(!notifOpen)}
                className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
              >
                <Bell className="h-4 w-4" />
                {notifications.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white">
                    {notifications.length}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
                  <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>Notifications</span>
                    <Link
                      href="/follow-ups"
                      onClick={() => setNotifOpen(false)}
                      className="text-navy-700 hover:underline"
                    >
                      Follow-up Center
                    </Link>
                  </div>
                  {notifications.length === 0 ? (
                    <div className="py-4 text-center text-xs text-slate-400">
                      No unread notifications
                    </div>
                  ) : (
                    <div className="max-h-64 space-y-2 overflow-y-auto">
                      {notifications.map((n) => (
                        <div
                          key={n.id}
                          className="flex items-start justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 p-2 text-xs"
                        >
                          <span className="text-slate-700">{n.message}</span>
                          <button
                            onClick={() => handleMarkRead(n.id)}
                            className="shrink-0 text-[11px] font-medium text-navy-700 hover:underline"
                          >
                            Dismiss
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={logout}
              title="Sign Out"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
