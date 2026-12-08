// 🚨 This project contains licensed components. Unauthorized use outside this project is prohibited and may result in legal action.
"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation, useAction } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import Link from "next/link";
import { Id } from "@/convex/_generated/dataModel";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { useUserRole } from "@/lib/useUserRole";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { saveAs } from "file-saver";
import { useUser } from "@clerk/nextjs";
import { ArrowDownIcon } from "@heroicons/react/24/solid";
import { PencilIcon, UserPlusIcon, MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { Card, CardHeader, CardBody, CardFooter, Typography } from "@material-tailwind/react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Pagination, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from "../ui/pagination";
import { Search } from "lucide-react";
import { DialogFooter } from "../ui/dialog";
import GenerateTicketReport from "../GenerateReports/GenerateTicketReport";
import GenerateMonthlyReport from "../GenerateReports/GenerateMonthlyTicketsReport";
import { Input } from "../ui/input";
import { Textarea } from "@headlessui/react";
import MiniCountdown from "@/components/ui/mini-countdown";

import Loader from "../Loader";
const TABS = [{
  label: "All",
  value: "all"
}, {
  label: "Open",
  value: "open"
}, {
  label: "In Progress",
  value: "in_progress"
}, {
  label: "Resolved",
  value: "resolved"
}, {
  label: "Closed",
  value: "closed"
}];
export default function AdminTicketsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    user,
    isLoaded
  } = useUser();
  const {
    role,
    isLoading
  } = useUserRole();
  
  // Initialize state from URL parameters
  const [currentPage, setCurrentPage] = useState(() => {
    const page = searchParams.get('page');
    return page ? parseInt(page) : 1;
  });
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "in_progress" | "resolved" | "closed">(() => {
    return (searchParams.get('status') as any) || "all";
  });
  const [mdaFilter, setMdaFilter] = useState<string>(() => {
    return searchParams.get('mda') || "";
  });
  const [sourceFilter, setSourceFilter] = useState<string>(() => {
    return searchParams.get("source") || "all";
  });
  const [searchQuery, setSearchQuery] = useState(() => {
    return searchParams.get('search') || "";
  });
  const [dateRange, setDateRange] = useState<{
    start: string;
    end: string;
  }>(() => {
    return {
      start: searchParams.get('startDate') || "",
      end: searchParams.get('endDate') || ""
    };
  });
  
  const mdaList = useQuery(api.users.getMDAs) || [];
  const assignMDA = useMutation(api.tickets.assignTicketMDA);
  const [showTicketReportModal, setShowTicketReportModal] = useState(false);
  const [showMonthlyReportModal, setShowMonthlyReportModal] = useState(false);
  const [showResolutionDialog, setShowResolutionDialog] = useState(false);
  const [resolutionNote, setResolutionNote] = useState("");
  const [pendingResolution, setPendingResolution] = useState<{
    ticketId: Id<"tickets">;
    status: "resolved" | "closed";
  } | null>(null);
  const [selectedTickets, setSelectedTickets] = useState<Id<"tickets">[]>([]);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [pendingStatusChange, setPendingStatusChange] = useState<{
    ticketId: Id<"tickets">;
    newStatus: string;
  } | null>(null);
  const rolePathPrefix = (() => {
    if (role === "admin") return "admin";
    if (role === "staff") return "staff";
    if (role === "president") return "president";
    if (role === "vice_president") return "vice_president";
    return "unknown";
  })();
  const [selectedTicket, setSelectedTicket] = useState<Id<"tickets"> | null>(null);
  const [selectedMDA, setSelectedMDA] = useState<string | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const hasTicketAccess = (role: string | undefined) => role === "admin" || role === "staff" || role === "president" || role === "vice_president";
  const isAdmin = role === "admin";
  const tickets = useQuery(api.tickets.getAllTickets, hasTicketAccess(role) ? {} : "skip");
  const updateTicketStatus = useAction(api.whatsapp.cloud.updateTicketStatusAndNotify);
  useEffect(() => {
    if (!isLoading && !hasTicketAccess(role)) {
      router.replace("/");
    }
  }, [role, isLoading, router]);
  if (isLoading) {
    return <p>Loading...</p>;
  }
  const handleAssignMDA = async () => {
    if (!selectedTicket || !selectedMDA) return;
    const mdaRecord = mdaList.find(mda => mda.name === selectedMDA);
    if (!mdaRecord) {
      toast.error("MDA not found");
      return;
    }
    try {
      await assignMDA({
        ticketId: selectedTicket as Id<"tickets">,
        mdaId: mdaRecord._id as Id<"mdas">
      });
      toast.success(`Ticket assigned to ${selectedMDA}`);
      setIsDialogOpen(false);
    } catch (error) {
      toast.error("Failed to assign MDA.");
    }
  };
  const filteredTickets = tickets?.filter(ticket => {
    const ticketDate = new Date(ticket.createdAt);
    const startDate = dateRange.start ? new Date(dateRange.start) : null;
    const endDate = dateRange.end ? new Date(dateRange.end) : null;
    const source = ticket.source || "web";
    const matchesSource =
      !isAdmin ||
      sourceFilter === "all" ||
      (sourceFilter === "field_monitor" && source === "field_monitor") ||
      (sourceFilter === "whatsapp" && source === "whatsapp") ||
      (sourceFilter === "web" && source === "web");
    return (statusFilter === "all" || ticket.status === statusFilter) && (!mdaFilter || ticket.assignedMDAName === mdaFilter) && matchesSource && (!startDate || ticketDate >= startDate) && (!endDate || ticketDate <= endDate) && (ticket.title.toLowerCase().includes(searchQuery.toLowerCase()) || ticket.ticketNumber.toLowerCase().includes(searchQuery.toLowerCase()) || ticket.status.toLowerCase().includes(searchQuery.toLowerCase()) || (ticket.locationName || "").toLowerCase().includes(searchQuery.toLowerCase()));
  }) || [];
  const totalTicketCount = tickets?.length ?? 0;
  const filtersApplied = statusFilter !== "all" || !!mdaFilter || (isAdmin && sourceFilter !== "all") || !!searchQuery || !!dateRange.start || !!dateRange.end;
  const itemsPerPage = 20;
  const totalPages = Math.ceil(filteredTickets.length / itemsPerPage);
  const paginatedTickets = filteredTickets.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
  const exportToExcel = () => {
    const data = filteredTickets.filter(ticket => selectedTickets.includes(ticket._id));
    const csvData = data.map(ticket => ({
      TicketNumber: ticket.ticketNumber,
      Title: ticket.title,
      Status: ticket.status,
      MDA: ticket.assignedMDA,
      Date: new Date(ticket.createdAt).toLocaleDateString()
    }));
    const csvContent = [["Report Number", "Title", "Status", "MDA", "Date"], ...csvData.map(item => [item.TicketNumber, item.Title, item.Status, item.MDA, item.Date])].map(e => e.join(",")).join("\n");
    const blob = new Blob([csvContent], {
      type: "text/csv;charset=utf-8;"
    });
    saveAs(blob, "tickets.csv");
  };
  const getStatusColor = (status: string) => {
    switch (status) {
      case "resolved":
        return "bg-green-100 text-green-800 border-green-400";
      case "in_progress":
        return "bg-yellow-100 text-yellow-800 border-yellow-400";
      case "open":
        return "bg-orange-100 text-orange-800 border-orange-400";
      case "closed":
        return "bg-red-100 text-red-800 border-red-400";
      default:
        return "bg-gray-100 text-gray-800 border-gray-400";
    }
  };
  async function handleStatusChange(ticketId: string, newStatus: string) {
    try {
      const result = await updateTicketStatus({
        ticketId: ticketId as Id<"tickets">,
        status: newStatus as "open" | "in_progress" | "resolved" | "closed"
      });
      if (result.whatsappSent) {
        toast.success("Ticket status updated. WhatsApp sent.");
      } else if (result.whatsappError) {
        toast.warning(`Ticket updated, but WhatsApp failed: ${result.whatsappError}`);
      } else {
        toast.success("Ticket status updated.");
      }
    } catch (error) {
      toast.error("Failed to update ticket.");
      console.error(error);
    }
  }
  // Function to update URL with current filters
  const updateURL = (newFilters: {
    page?: number;
    status?: string;
    mda?: string;
    source?: string;
    search?: string;
    startDate?: string;
    endDate?: string;
  }) => {
    const params = new URLSearchParams(searchParams.toString());
    
    if (newFilters.page !== undefined) {
      if (newFilters.page === 1) {
        params.delete('page');
      } else {
        params.set('page', newFilters.page.toString());
      }
    }
    
    if (newFilters.status !== undefined) {
      if (newFilters.status === "all") {
        params.delete('status');
      } else {
        params.set('status', newFilters.status);
      }
    }
    
    if (newFilters.mda !== undefined) {
      if (newFilters.mda === "") {
        params.delete('mda');
      } else {
        params.set('mda', newFilters.mda);
      }
    }

    if (newFilters.source !== undefined) {
      if (newFilters.source === "all") {
        params.delete("source");
      } else {
        params.set("source", newFilters.source);
      }
    }
    
    if (newFilters.search !== undefined) {
      if (newFilters.search === "") {
        params.delete('search');
      } else {
        params.set('search', newFilters.search);
      }
    }
    
    if (newFilters.startDate !== undefined) {
      if (newFilters.startDate === "") {
        params.delete('startDate');
      } else {
        params.set('startDate', newFilters.startDate);
      }
    }
    
    if (newFilters.endDate !== undefined) {
      if (newFilters.endDate === "") {
        params.delete('endDate');
      } else {
        params.set('endDate', newFilters.endDate);
      }
    }
    
    const newURL = `${window.location.pathname}${params.toString() ? '?' + params.toString() : ''}`;
    router.replace(newURL, { scroll: false });
  };

  const resetFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setMdaFilter("");
    setSourceFilter("all");
    setDateRange({
      start: "",
      end: ""
    });
    setCurrentPage(1);
    updateURL({
      search: "",
      status: "all",
      mda: "",
      source: "all",
      startDate: "",
      endDate: "",
      page: 1
    });
  };
  return <div className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8">
      <h1 className="text-xl font-bold mb-4">Filter Tickets</h1>

      <div className="bg-zinc-800 text-white p-4 rounded-xl shadow-md mb-6">
  <div className="flex flex-col sm:flex-row sm:items-end sm:flex-wrap gap-4">

    {/* Search Input */}
    <div className="flex-1 min-w-[250px] sm:max-w-xs">
      <div className="relative h-12">
        <MagnifyingGlassIcon className="absolute left-3 top-3 w-5 h-5 text-zinc-400" />
        <input 
          type="text" 
          value={searchQuery} 
          onChange={e => {
            setSearchQuery(e.target.value);
            updateURL({ search: e.target.value, page: 1 });
          }} 
          className="pl-10 pr-3 py-2 w-full h-full bg-zinc-700 border border-zinc-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500" 
          placeholder="Search..." 
        />
      </div>
    </div>

    {/* Status Filter */}
    <div className="w-full sm:w-44 h-12">
      <Select onValueChange={value => {
        setStatusFilter(value as any);
        updateURL({ status: value, page: 1 });
      }}>
        <SelectTrigger className="w-full h-full bg-zinc-700 text-white border-zinc-600">
          <SelectValue placeholder="Filter by Status" />
        </SelectTrigger>
        <SelectContent className="bg-zinc-800 text-white">
          {TABS.map(tab => <SelectItem key={tab.value} value={tab.value}>
              {tab.label}
            </SelectItem>)}
        </SelectContent>
      </Select>
    </div>

    {/* MDA Filter */}
    <div className="w-full sm:w-44 h-12">
      <Select onValueChange={value => {
        const mdaValue = value === "all" ? "" : value;
        setMdaFilter(mdaValue);
        updateURL({ mda: mdaValue, page: 1 });
      }}>
        <SelectTrigger className="w-full h-full bg-zinc-700 text-white border-zinc-600">
          <SelectValue placeholder="Filter by MDA" />
        </SelectTrigger>
        <SelectContent className="bg-zinc-800 text-white">
          <SelectItem value="all">All MDAs</SelectItem>
          {mdaList.filter(mda => mda.name && mda.name.trim() !== "").sort((a, b) => a.name.localeCompare(b.name)).map(mda => <SelectItem key={mda._id} value={mda.name}>
      {mda.name}
    </SelectItem>)}

        </SelectContent>
      </Select>
    </div>

    {/* Source filter — admin only (hidden from ReportGov / staff agents) */}
    {isAdmin && (
    <div className="w-full sm:w-44 h-12">
      <Select
        value={sourceFilter}
        onValueChange={(value) => {
          setSourceFilter(value);
          updateURL({ source: value, page: 1 });
        }}
      >
        <SelectTrigger className="w-full h-full bg-zinc-700 text-white border-zinc-600">
          <SelectValue placeholder="Filter by Source" />
        </SelectTrigger>
        <SelectContent className="bg-zinc-800 text-white">
          <SelectItem value="all">All sources</SelectItem>
          <SelectItem value="field_monitor">Field Monitor</SelectItem>
          <SelectItem value="web">Web</SelectItem>
          <SelectItem value="whatsapp">WhatsApp</SelectItem>
        </SelectContent>
      </Select>
    </div>
    )}

    {/* Date Range Filter */}
    <div className="flex flex-col sm:flex-row gap-4">
  {/* Start Date */}
  <div className="flex flex-col w-full sm:w-40">
    <label className="text-xs text-zinc-300 mb-1">From</label>
    <Input 
      type="date" 
      value={dateRange.start} 
      onChange={e => {
        const newStart = e.target.value;
        setDateRange(prev => ({
          ...prev,
          start: newStart,
          end: prev.end && prev.end < newStart ? "" : prev.end
        }));
        updateURL({ startDate: newStart, page: 1 });
      }} 
      className="bg-zinc-700 text-white border border-zinc-600 h-12" 
    />
  </div>

  {/* End Date */}
  <div className="flex flex-col w-full sm:w-40">
    <label className="text-xs text-zinc-300 mb-1">To</label>
    <Input 
      type="date" 
      value={dateRange.end} 
      min={dateRange.start || undefined} 
      onChange={e => {
        const newEnd = e.target.value;
        setDateRange(prev => ({
          ...prev,
          end: newEnd
        }));
        updateURL({ endDate: newEnd, page: 1 });
      }} 
      className="bg-zinc-700 text-white border border-zinc-600 h-12" 
    />
  </div>
        </div>


    {/* Action Buttons */}
    <div className="flex flex-wrap gap-2 mt-2 sm:mt-0">
      <Button onClick={resetFilters} variant="outline" className="bg-white text-black hover:bg-zinc-100 h-12">
        ♻️ Reset
      </Button>

      <Button className="bg-green-600 text-white hover:bg-green-700 h-12" onClick={() => setShowTicketReportModal(true)}>
        📄 Generate Report
      </Button>

      <Button className="bg-blue-600 text-white hover:bg-blue-700 h-12" onClick={() => setShowMonthlyReportModal(true)}>
        📅 Monthly Report
      </Button>
    </div>
  </div>
    </div>

      {tickets && (
        <div className="text-sm text-gray-600 mb-4">
          {filtersApplied ? (
            <>Showing <strong>{filteredTickets.length.toLocaleString()}</strong> of <strong>{totalTicketCount.toLocaleString()}</strong> ticket(s) based on your filters.</>
          ) : (
            <>Total tickets: <strong>{totalTicketCount.toLocaleString()}</strong></>
          )}
        </div>
      )}

      {/* Export Button */}
      <div className={`w-full sm:w-64 flex items-center justify-between ${selectedTickets.length === 0 ? "opacity-50 cursor-not-allowed" : ""}`}>
        <Button onClick={exportToExcel} className="w-full sm:w-64 flex items-center justify-between" disabled={selectedTickets.length === 0}>
  <ArrowDownIcon className="w-5 h-5 mr-2" />
  Export Selected Reports
      </Button>
      </div>

      {/* Table */}
      {tickets === undefined ? (
        <div className="flex justify-center items-center py-12">
          <Loader />
        </div>
      ) : (
        <div className="overflow-auto max-w-full mt-6 rounded-lg border border-gray-200">
        <Table className="min-w-[1100px]">
      <TableHeader>
        <TableRow>
          <TableHead className="w-10">
            <input type="checkbox" onChange={e => {
                  setSelectedTickets(e.target.checked ? filteredTickets.map(ticket => ticket._id) : []);
                }} />
          </TableHead>
          <TableHead className="min-w-[150px]">Report Number</TableHead>
          <TableHead className="min-w-[150px]">Title</TableHead>
          <TableHead className="min-w-[150px]">MDA</TableHead>
          <TableHead className="min-w-[120px]">Location</TableHead>
          {isAdmin && (
            <TableHead className="min-w-[120px]">Source</TableHead>
          )}
          <TableHead className="min-w-[150px]">Assign</TableHead>
          <TableHead className="min-w-[150px]">Status</TableHead>
          <TableHead className="min-w-[150px]">Submission Date</TableHead>
          <TableHead className="min-w-[150px]">Time Left</TableHead>
          <TableHead className="min-w-[150px]">Actions</TableHead>
        </TableRow>
      </TableHeader>

      <TableBody>
        {paginatedTickets.map(ticket => <TableRow key={ticket._id}>
            <TableCell>
              <input type="checkbox" checked={selectedTickets.includes(ticket._id)} onChange={e => {
                  const updated = e.target.checked ? [...selectedTickets, ticket._id] : selectedTickets.filter(id => id !== ticket._id);
                  setSelectedTickets(updated);
                }} />
            </TableCell>

            <TableCell className="whitespace-nowrap text-sm font-medium">
              {ticket.ticketNumber}
            </TableCell>

            <TableCell className="whitespace-normal break-words max-w-[200px] text-sm">
              {ticket.title}
            </TableCell>

            <TableCell className="whitespace-normal break-words max-w-[250px] text-sm">
              {ticket.assignedMDAName}
            </TableCell>

            <TableCell className="text-sm">
              {ticket.locationName ? (
                <Badge variant="outline" className="font-normal">
                  {ticket.locationName}
                </Badge>
              ) : (
                <span className="text-gray-400">—</span>
              )}
            </TableCell>

            {isAdmin && (
            <TableCell className="text-sm">
              {(ticket.source || "web") === "field_monitor" ? (
                <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
                  Field Monitor
                </Badge>
              ) : (ticket.source || "web") === "whatsapp" ? (
                <Badge variant="secondary">WhatsApp</Badge>
              ) : (
                <span className="text-gray-500">Web</span>
              )}
            </TableCell>
            )}

            <TableCell>
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="outline" onClick={() => {
                      setSelectedTicket(ticket._id);
                      setIsDialogOpen(true);
                    }}>
                    Assign MDA
                  </Button>
                </DialogTrigger>
              </Dialog>
            </TableCell>

            <TableCell>
              <span className={`px-2 py-1 rounded-full text-xs font-medium border ${getStatusColor(ticket.status)}`}>
                {ticket.status.replace("_", " ")}
              </span>
            </TableCell>

            <TableCell className="whitespace-nowrap text-sm">
              {new Date(ticket.createdAt ?? ticket._creationTime).toLocaleDateString("en-GB", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric"
                })}
            </TableCell>

            <TableCell>
              <MiniCountdown
                ticketCreatedAt={ticket.createdAt}
                ticketReassignedAt={ticket.reassignedAt}
                ticketStatus={ticket.status}
              />
            </TableCell>

            <TableCell>
              <div className="flex gap-2">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="w-32">Change Status</Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-40">
                    <div className="flex flex-col gap-2">
                      {["open", "in_progress", "resolved", "closed"].map(status => <Button key={status} variant={ticket.status === status ? "default" : "outline"} onClick={() => {
                          if (ticket.status === "resolved" && status !== "resolved") {
                            setPendingStatusChange({
                              ticketId: ticket._id,
                              newStatus: status
                            });
                            setShowConfirmDialog(true);
                          } else {
                            if (["resolved", "closed"].includes(status)) {
                              setPendingResolution({
                                ticketId: ticket._id,
                                status: status as "resolved" | "closed"
                              });
                              setShowResolutionDialog(true);
                            } else {
                              handleStatusChange(ticket._id, status);
                            }
                          }
                        }}>
                          {status}
                        </Button>)}
                    </div>
                  </PopoverContent>
                </Popover>

                <Link href={`/${rolePathPrefix}/tickets/${ticket._id}`}>
    <Button variant="outline" size="sm">View</Button>
                  </Link>

              </div>
            </TableCell>
          </TableRow>)}
      </TableBody>
    </Table>
      </div>
      )}

      {/* Pagination */}
      <div className="mt-6 flex justify-center">
        <Pagination>
          <PaginationPrevious 
            onClick={() => {
              const newPage = Math.max(currentPage - 1, 1);
              setCurrentPage(newPage);
              updateURL({ page: newPage });
            }} 
            className="cursor-pointer" 
          />
          {(() => {
            const maxVisiblePages = 10;
            const halfVisible = Math.floor(maxVisiblePages / 2);
            
            let startPage = Math.max(1, currentPage - halfVisible);
            let endPage = Math.min(totalPages, startPage + maxVisiblePages - 1);
            
            // Adjust start page if we're near the end
            if (endPage - startPage < maxVisiblePages - 1) {
              startPage = Math.max(1, endPage - maxVisiblePages + 1);
            }
            
            const pages: React.ReactElement[] = [];
            for (let i = startPage; i <= endPage; i++) {
              pages.push(
                <PaginationItem key={i}>
                  <PaginationLink 
                    isActive={currentPage === i} 
                    onClick={() => {
                      setCurrentPage(i);
                      updateURL({ page: i });
                    }} 
                    className="cursor-pointer"
                  >
                    {i}
                  </PaginationLink>
                </PaginationItem>
              );
            }
            
            return pages;
          })()}
          <PaginationNext 
            onClick={() => {
              const newPage = Math.min(currentPage + 1, totalPages);
              setCurrentPage(newPage);
              updateURL({ page: newPage });
            }} 
            className="cursor-pointer" 
          />
        </Pagination>
      </div>

      <Dialog open={showResolutionDialog} onOpenChange={setShowResolutionDialog}>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>
        {pendingResolution?.status === "resolved" ? "Add Resolution Note" : "Add Closing Note"}
      </DialogTitle>
    </DialogHeader>
    <Textarea placeholder="Enter your note..." value={resolutionNote} onChange={e => setResolutionNote(e.target.value)} />
    <DialogFooter>
      <Button variant="outline" onClick={() => setShowResolutionDialog(false)}>
        Cancel
      </Button>
      <Button onClick={async () => {
            if (!resolutionNote.trim() || !pendingResolution) {
              toast.error("Resolution note is required.");
              return;
            }
            try {
              const result = await updateTicketStatus({
                ticketId: pendingResolution.ticketId,
                status: pendingResolution.status,
                resolutionNote
              });
              if (result.whatsappSent) {
                toast.success("Ticket updated. WhatsApp sent.");
              } else if (result.whatsappError) {
                toast.warning(`Ticket updated, but WhatsApp failed: ${result.whatsappError}`);
              } else {
                toast.success("Ticket updated successfully.");
              }
              setShowResolutionDialog(false);
              setPendingResolution(null);
              setResolutionNote("");
            } catch (error) {
              toast.error("Failed to update ticket.");
              console.error(error);
            }
          }}>
        Submit
      </Button>
    </DialogFooter>
  </DialogContent>
    </Dialog>

        {/* MDA Assignment Dialog */}
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogTitle>Assign MDA</DialogTitle>
          <DialogDescription>
            Please select an MDA to assign this report.
          </DialogDescription>
          <Select onValueChange={value => setSelectedMDA(value)}>
            <SelectTrigger>
              <SelectValue placeholder="Select an MDA" />
            </SelectTrigger>
            <SelectContent>
            {mdaList.filter(mda => mda.name && mda.name.trim() !== "").sort((a, b) => a.name.localeCompare(b.name)).map(mda => <SelectItem key={mda._id} value={mda.name}>
      {mda.name}
    </SelectItem>)}

            </SelectContent>
          </Select>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleAssignMDA} disabled={!selectedMDA}>Assign</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showConfirmDialog} onOpenChange={setShowConfirmDialog}>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Are you sure?</DialogTitle>
      <DialogDescription>
        This ticket has already been resolved by the assigned MDA.
        <br />
        Are you sure you want to change the status?
      </DialogDescription>
    </DialogHeader>
    <DialogFooter className="mt-4">
      <Button variant="outline" onClick={() => {
            setShowConfirmDialog(false);
            setPendingStatusChange(null);
          }}>
        No
      </Button>
      <Button onClick={() => {
            if (pendingStatusChange) {
              handleStatusChange(pendingStatusChange.ticketId, pendingStatusChange.newStatus);
              setShowConfirmDialog(false);
              setPendingStatusChange(null);
            }
          }}>
        Yes, change it
      </Button>
    </DialogFooter>
  </DialogContent>
    </Dialog>

      {showTicketReportModal && <GenerateTicketReport open={showTicketReportModal} onClose={() => setShowTicketReportModal(false)} />}

    {showMonthlyReportModal && <GenerateMonthlyReport open={showMonthlyReportModal} onClose={() => setShowMonthlyReportModal(false)} />}

    </div>;
}