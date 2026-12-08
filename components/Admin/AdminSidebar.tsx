// 🚨 This project contains licensed components. Unauthorized use outside this project is prohibited and may result in legal action.
"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SignOutButton } from "@clerk/nextjs";
import { FaChevronDown, FaChevronUp, FaAngleDoubleLeft, FaAngleDoubleRight, FaFileArchive, FaRegFileArchive } from "react-icons/fa";
import { ChartAreaIcon, LogOut, NotebookPenIcon, ChartBarIcon, MapPin } from "lucide-react";
import { ChevronDownIcon, ChevronUpIcon, ArrowLeftCircleIcon, ArrowRightCircleIcon, HomeIcon, ClipboardDocumentIcon, PresentationChartBarIcon, UserGroupIcon, DocumentIcon, EnvelopeIcon, PuzzlePieceIcon, BookOpenIcon, UserCircleIcon, ExclamationTriangleIcon, CalendarDaysIcon, CalculatorIcon, ShieldCheckIcon } from "@heroicons/react/24/outline";
import Image from "next/image";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
export default function Sidebar({
  isOpen,
  setIsOpen
}) {
  const pathname = usePathname();
  const [openDropdowns, setOpenDropdowns] = useState({});
  const currentUser = useQuery(api.users.getCurrentUsers);
  const allowedPaths = currentUser?.permissions || [];
  const userRole = currentUser?.role;
  const pendingLeaveCount = useQuery(
    api.leaveRequests.getPendingLeaveRequestCount,
    currentUser?.role === "admin" ? {} : "skip",
  );

  // Admin users should always see all items
  // For staff users, only show what they have explicit permissions for
  const shouldShowAllItems = userRole === "admin";



  useEffect(() => {
    if (!isOpen) setOpenDropdowns({});
  }, [isOpen]);
  const handleCloseSidebar = () => {
    if (window.innerWidth < 768) {
      setIsOpen(false);
    }
  };
  const toggleDropdown = section => {
    setOpenDropdowns(prev => ({
      ...prev,
      [section]: !prev[section]
    }));
  };
  const menuSections = [{
    name: "Dashboard",
    icon: <HomeIcon className="w-5 h-5" />,
    path: "/admin"
  },
  // {
  //   name: "Shared Tasks",
  //   icon: <NotebookPenIcon className="w-5 h-5" />,
  //   path: "/admin/kanban"
  // },
  {
    name: "Task Management",
    icon: <ClipboardDocumentIcon className="w-5 h-5" />,
    path: "/admin/tasks"
  }, {
    name: "My Task",
    icon: <ClipboardDocumentIcon className="w-5 h-5" />,
    path: "/admin/my-tasks"
  }, {
    name: "ReportGov",
    icon: <ExclamationTriangleIcon className="w-5 h-5" />,
    items: [{
      name: "Tickets",
      path: "/admin/tickets"
    }, {
      name: "Feedback",
      path: "/admin/feedback"
    }]
  }, {
    name: "Field Monitor",
    icon: <MapPin className="w-5 h-5" />,
    items: [{
      name: "Feedback",
      path: "/admin/field-monitor-feedback"
    }, {
      name: "Locations",
      path: "/admin/locations"
    }]
  }, {
    name: "BFA Scoring",
    icon: <ChartBarIcon className="w-5 h-5" />,
    path: "/admin/scoring-metrics"
  }, {
    name: "Score States",
    icon: <CalculatorIcon className="w-5 h-5" />,
    path: "/admin/state-scoring"
    },
   {
    name: "Leave and Calendar",
    icon: <CalendarDaysIcon className="w-5 h-5" />,
    items: [
      { name: "Leave requests", path: "/admin/leave-requests", showPendingBadge: true },
      { name: "Absence Notice", path: "/admin/holiday-whereabout" },
      { name: "Event Calendar", path: "/admin/meeting-calendar" },
      { name: "Meetings", path: "/admin/meetings" },
    ],
  },  {
    name: "Reports & Letters",
    icon: <DocumentIcon className="w-5 h-5" />,
    items: [{
      name: "Internal Reports",
      path: "/admin/submitted-reports"
    }, {
      name: "Internal Letters",
      path: "/admin/letters"
    }, {
      name: "Business Letters",
      path: "/admin/business-letters"
    }, {
      name: "Contact Messages",
      path: "/admin/messages"
    }, {
      name: "Report Templates",
      path: "/admin/internal-reports"
    }, {
      name: "Send letter",
      path: "/admin/send-letters"
    }]
  }, {
    name: "Saber Program",
    icon: <ChartAreaIcon className="w-5 h-5" />,
    items: [{
      name: "Overview",
      path: "/admin/saber-overview"
    },
    {
      name: "Reports",
      path: "/admin/saber-reports"
    },
    {
      name: "DLIs Management - SA",
      path: "/admin/dli"
    }, {
      name: "DLI & BERAP Management",
      path: "/admin/saber-management"
    }, {
      name: "DLIs Status",
      path: "/admin/saber"
    }, {
      name: "Deadline Reminders",
      path: "/admin/saber-deadline-manager"
    }]
  }, {
    name: "Web Content",
    icon: <BookOpenIcon className="w-5 h-5" />,
    items: [{
      name: "Manage Articles",
      path: "/admin/posts"
    }, {
      name: "Create Articles",
      path: "/admin/create-article"
    }, {
      name: "Home Page News",
      path: "/admin/home-news"
    }, {
      name: "Upload Reports",
      path: "/admin/reports"
    },     {
      name: "Manage Events",
      path: "/admin/events"
    }, {
      name: "Create Event",
      path: "/admin/create-events"
    }, {
      name: "Event Attendance",
      path: "/admin/attendance"
    }, {
      name: "Media Posts",
      path: "/admin/create-media-posts"
    }]
  }, {
    name: "Newsletter",
    icon: <EnvelopeIcon className="w-5 h-5" />,
    items: [{
      name: "Subscribers",
      path: "/admin/subscribers"
    }, {
      name: "Newsletter",
      path: "/admin/newsletters"
    }]
  }, {
    name: "Staff Metrics",
    icon: <PresentationChartBarIcon className="w-5 h-5" />,
    path: "/admin/staff-metrics"
  }, {
    name: "Projects",
    icon: <ClipboardDocumentIcon className="w-5 h-5" />,
    path: "/admin/projects"
  }, {
    name: "Manage Materials",
    icon: <FaRegFileArchive className="w-5 h-5" />,
    path: "/admin/materials"
  }, {
    name: "Facility Management",
    icon: <PresentationChartBarIcon className="w-5 h-5" />,
    items: [{
      name: "Conference Room Bookings",
      path: "/admin/rooms"
    }, {
      name: "Company Properties",
      path: "/admin/company-items",
    }]
  },
  // {
  //   name: "Email Management",
  //   icon: <EnvelopeIcon className="w-5 h-5" />,
  //   path: "/admin/email-management"
  // }, 
  {
    name: "User Management",
    icon: <UserGroupIcon className="w-5 h-5" />,
    items: [{
      name: "Manage Users",
      path: "/admin/users"
    }, {
      name: "Profile",
      path: "/admin/profile"
    }]
  }];
  return <>
    <aside className={`bg-white shadow-lg fixed inset-y-0 left-0 h-full transition-all duration-300 z-50 border-r border-gray-200 flex flex-col 
        ${isOpen ? "translate-x-0 w-64" : "-translate-x-full w-64"} 
        md:translate-x-0 ${isOpen ? "md:w-64" : "md:w-16"} md:static md:inset-auto md:h-full md:shrink-0`}>
      <div className="flex items-center justify-between p-4 border-b border-gray-300">
        <h2 className={`text-lg font-semibold text-gray-700 ${isOpen ? "block" : "hidden"}`}>
          Admin Dashboard
        </h2>

        <button className="hidden md:flex items-center justify-center w-8 h-8 bg-gray-200 rounded-full shadow-md hover:bg-gray-300 transition" onClick={() => setIsOpen(!isOpen)}>
          {isOpen ? <FaAngleDoubleLeft className="text-gray-700" /> : <FaAngleDoubleRight className="text-gray-700" />}
        </button>
      </div>

      <nav className="mt-6 flex-grow overflow-y-hidden hover:overflow-y-auto">
        {!shouldShowAllItems && (
          <Link href="/staff" onClick={handleCloseSidebar}>
            <div
              className={`flex items-center p-4 rounded-lg cursor-pointer hover:bg-gray-100 transition-all duration-300 ${
                pathname === "/staff" || pathname?.startsWith("/staff/")
                  ? "bg-green-500 text-white hover:bg-green-600"
                  : ""
              }`}
              title={!isOpen ? "Staff Dashboard" : undefined}
            >
              <HomeIcon className="w-5 h-5" />
              <span className={`ml-4 ${isOpen ? "block" : "hidden"}`}>Staff Dashboard</span>
            </div>
          </Link>
        )}
        {menuSections.filter(section => {
          // Full admins see everything.
          if (shouldShowAllItems) return true;
          // Staff with extra admin permissions only see sections they were granted.
          // Do not force Leave/Calendar here — that wrongly changes the nav for
          // users who only have Company Properties (/admin/company-items).
          if (section.path) return allowedPaths.includes(section.path);
          if (section.items) {
            return section.items.some((item) => {
              if ("adminOnly" in item && item.adminOnly) return false;
              return allowedPaths.includes(item.path);
            });
          }
          return false;
        }).map(section => <div key={section.name}>
          {section.items ? <div>
            <div className="flex items-center justify-between p-4 rounded-lg cursor-pointer hover:bg-gray-100" onClick={() => {
              if (!isOpen) return setIsOpen(true);
              toggleDropdown(section.name);
            }} title={!isOpen ? section.name : undefined}>
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {section.icon}
                <span className={`truncate ${isOpen ? "block" : "hidden"}`}>{section.name}</span>
                {isOpen &&
                  section.name === "Leave and Calendar" &&
                  pendingLeaveCount != null &&
                  pendingLeaveCount > 0 && (
                    <span className="ml-auto flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-500 px-1.5 text-xs font-semibold text-white">
                      {pendingLeaveCount > 99 ? "99+" : pendingLeaveCount}
                    </span>
                  )}
              </div>
              {isOpen && (openDropdowns[section.name] ? <FaChevronUp /> : <FaChevronDown />)}
            </div>
            {openDropdowns[section.name] && <div className="pl-2 space-y-1">
              {section.items.filter(item => {
                if ("adminOnly" in item && item.adminOnly && !shouldShowAllItems) return false;
                return shouldShowAllItems || allowedPaths.includes(item.path);
              }).map(item => {
                const isActive =
                  pathname === item.path ||
                  (item.path !== "/admin" && pathname?.startsWith(`${item.path}/`));
                return (
                <Link href={item.path} onClick={handleCloseSidebar} key={item.path}>
                <div className={`pl-6 py-2 rounded-md transition-colors cursor-pointer flex items-center justify-between gap-2
              ${isActive ? "bg-green-100 text-green-800 font-medium" : "text-gray-700 hover:bg-gray-100"}
            `}>
                  <span>{item.name}</span>
                  {"showPendingBadge" in item && item.showPendingBadge &&
                    pendingLeaveCount != null &&
                    pendingLeaveCount > 0 && (
                      <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-500 px-1.5 text-xs font-semibold text-white">
                        {pendingLeaveCount > 99 ? "99+" : pendingLeaveCount}
                      </span>
                    )}
                </div>
              </Link>
                );
              })}
            </div>}

          </div> : <Link href={section.path} onClick={handleCloseSidebar}>
            <div className={`flex items-center p-4 rounded-lg cursor-pointer hover:bg-gray-100  transition-all duration-300 ${pathname === section.path || (section.path !== "/admin" && pathname?.startsWith(`${section.path}/`)) ? "bg-green-500 text-white hover:bg-green-600" : ""}`} title={!isOpen ? section.name : undefined}>
              {section.icon}
              <span className={`ml-4 ${isOpen ? "block" : "hidden"}`}>{section.name}</span>
            </div>
          </Link>}
        </div>)}
      </nav>

      <div className="mt-auto p-2 space-y-2">
        {userRole === "admin" && (
          <Link href="/admin/audit-log" onClick={handleCloseSidebar}>
            <div
              className={`flex items-center justify-start gap-2 rounded-lg transition hover:bg-gray-100
                ${pathname === "/admin/audit-log" ? "bg-green-100 text-green-800" : "text-gray-700"}
                ${isOpen ? "px-4 py-2" : "w-12 h-12 mx-auto"}`}
              title={!isOpen ? "Audit Log" : undefined}
            >
              <ShieldCheckIcon className={isOpen ? "w-5 h-5" : "w-6 h-6"} />
              <span className={`text-sm font-medium ${isOpen ? "block" : "hidden"}`}>
                Audit Log
              </span>
            </div>
          </Link>
        )}
        <SignOutButton redirectUrl="/">
          <button className={`flex items-center justify-center gap-2 bg-red-600 text-white rounded-lg shadow-md hover:bg-red-700 transition
                ${isOpen ? "px-4 py-2 w-40" : "w-12 h-12"}`}>
            <LogOut className={isOpen ? "w-5 h-5" : "w-7 h-7"} />
            <span className={`text-base ${isOpen ? "block" : "hidden"}`}>Logout</span>
          </button>
        </SignOutButton>
      </div>
    </aside>

    {isOpen && <div className="fixed inset-0 bg-black bg-opacity-50 z-40 md:hidden" onClick={() => setIsOpen(false)}></div>}
  </>;
}