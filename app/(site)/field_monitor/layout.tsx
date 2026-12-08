"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { FaBars } from "react-icons/fa";
import NotificationBadge from "@/components/NotificationBadge";
import FieldMonitorSidebar from "@/components/FieldMonitor/FieldMonitorSidebar";
import FieldMonitorSyncProvider, {
  OnlineIndicator,
} from "@/components/FieldMonitor/FieldMonitorSyncProvider";
import FieldMonitorSwRegister from "@/components/FieldMonitor/FieldMonitorSwRegister";
import { FieldMonitorBasePathProvider } from "@/components/FieldMonitor/FieldMonitorBasePath";

export default function FieldMonitorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768) {
        setIsSidebarOpen(true);
      } else {
        setIsSidebarOpen(false);
      }
    };
    window.addEventListener("resize", handleResize);
    handleResize();
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        isSidebarOpen &&
        event.target instanceof HTMLElement &&
        !event.target.closest("aside")
      ) {
        setIsSidebarOpen(false);
      }
    };
    document.addEventListener("click", handleOutsideClick);
    return () => document.removeEventListener("click", handleOutsideClick);
  }, [isSidebarOpen]);

  return (
    <FieldMonitorBasePathProvider basePath="/field_monitor">
      <FieldMonitorSyncProvider>
        <FieldMonitorSwRegister />
        <div className="flex h-screen overflow-hidden">
          <FieldMonitorSidebar
            isOpen={isSidebarOpen}
            setIsOpen={setIsSidebarOpen}
          />

          <div className="flex flex-col flex-1 overflow-auto bg-slate-50">
            <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 py-3.5 backdrop-blur sm:px-6">
              <div className="md:hidden">
                <button
                  type="button"
                  onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                  aria-label="Toggle sidebar"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 transition hover:bg-slate-100"
                >
                  <FaBars className="text-lg" />
                </button>
              </div>

              <div className="flex-1 flex justify-center md:justify-start">
                <Link href="/field_monitor">
                  <Image
                    src="/images/logo/logo_pebec1.PNG"
                    alt="PEBEC Logo"
                    width={120}
                    height={50}
                    className="cursor-pointer"
                  />
                </Link>
              </div>

              <div className="flex items-center gap-3 sm:gap-4">
                <OnlineIndicator />
                <NotificationBadge />
              </div>
            </header>

            <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
          </div>
        </div>
      </FieldMonitorSyncProvider>
    </FieldMonitorBasePathProvider>
  );
}
