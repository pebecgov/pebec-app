// 🚨 This project contains licensed components. Unauthorized use outside this project is prohibited and may result in legal action.
"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import DatePicker from "@/components/Datepicker";
import { endOfDay, format, startOfDay } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { useUser } from "@clerk/nextjs";

function truncate(text: string, max = 40) {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}...`;
}

function statusLabel(status?: string) {
  switch (status) {
    case "pending":
    case "unread":
    case undefined:
      return "Pending";
    case "viewed":
    case "read":
      return "Viewed";
    case "replied":
      return "Replied";
    case "acknowledged":
      return "Acknowledged";
    case "in_progress":
      return "In Progress";
    case "resolved":
      return "Resolved";
    default:
      return status;
  }
}

function statusClass(status?: string) {
  switch (status) {
    case "replied":
      return "bg-teal-100 text-teal-700";
    case "viewed":
    case "read":
      return "bg-cyan-100 text-cyan-700";
    case "resolved":
      return "bg-green-100 text-green-700";
    case "in_progress":
      return "bg-blue-100 text-blue-700";
    case "acknowledged":
      return "bg-purple-100 text-purple-700";
    default:
      return "bg-orange-100 text-orange-700";
  }
}

export default function AdminFeedback() {
  const [refreshKey, setRefreshKey] = useState(0);
  const { toast } = useToast();
  const { user } = useUser();
  const userRole = user?.publicMetadata?.role;
  const currentUser = useQuery(api.users.getCurrentUsers);
  const staffStream = currentUser?.staffStream;
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");

  const feedbackList = useQuery(api.feedback.listFeedback, { refreshKey }) || [];
  const deleteFeedback = useMutation(api.feedback.deleteFeedback);
  const markAsViewed = useMutation(api.feedback.markAsViewed);
  const replyToFeedback = useMutation(api.feedback.replyToFeedback);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [selectedFeedbackId, setSelectedFeedbackId] = useState<Id<"feedback"> | null>(null);
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [filter, setFilter] = useState<{
    email: string;
    from: Date | null;
    to: Date | null;
  }>({
    email: "",
    from: null,
    to: null,
  });
  const [currentPage, setCurrentPage] = useState(1);
  const [activeQuickFilter, setActiveQuickFilter] = useState<string | null>(null);
  const recordsPerPage = 20;

  const filteredFeedback = feedbackList
    .filter((item) => {
      const search = filter.email.toLowerCase();
      const matchesSearch =
        search === "" ||
        item.email.toLowerCase().includes(search) ||
        item.fullName.toLowerCase().includes(search) ||
        item.message.toLowerCase().includes(search);
      const date = new Date(item.createdAt);
      const fromOk = !filter.from || date >= startOfDay(filter.from);
      const toOk = !filter.to || date <= endOfDay(filter.to);
      return matchesSearch && fromOk && toOk;
    })
    .sort((a, b) => {
      return sortOrder === "newest" ? b.createdAt - a.createdAt : a.createdAt - b.createdAt;
    });

  const paginatedFeedback = filteredFeedback.slice(
    (currentPage - 1) * recordsPerPage,
    currentPage * recordsPerPage
  );
  const totalPages = Math.ceil(filteredFeedback.length / recordsPerPage);

  const currentFeedback =
    viewDialogOpen && selectedFeedbackId
      ? feedbackList.find((item) => item._id === selectedFeedbackId)
      : null;

  useEffect(() => {
    setCurrentPage(1);
  }, [filter]);

  const handleDelete = async () => {
    if (!selectedFeedbackId) return;
    try {
      await deleteFeedback({ feedbackId: selectedFeedbackId });
      toast({
        title: "Deleted Successfully",
        description: "The feedback has been successfully deleted.",
      });
      setDeleteDialogOpen(false);
      setViewDialogOpen(false);
      setSelectedFeedbackId(null);
      setRefreshKey((prev) => prev + 1);
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to delete feedback.",
        variant: "destructive",
      });
    }
  };

  const handleViewFeedback = async (feedbackId: Id<"feedback">) => {
    setSelectedFeedbackId(feedbackId);
    setReplyText("");
    setViewDialogOpen(true);

    try {
      await markAsViewed({ feedbackId });
      setRefreshKey((prev) => prev + 1);
    } catch (error) {
      console.error("Failed to mark as viewed:", error);
    }
  };

  const handleSendReply = async () => {
    if (!selectedFeedbackId || !replyText.trim()) {
      toast({
        title: "Error",
        description: "Please enter a reply message.",
        variant: "destructive",
      });
      return;
    }

    try {
      setSendingReply(true);
      await replyToFeedback({
        feedbackId: selectedFeedbackId,
        replyMessage: replyText,
      });

      toast({
        title: "Reply Sent",
        description: "Your reply has been sent successfully.",
      });

      setViewDialogOpen(false);
      setReplyText("");
      setRefreshKey((prev) => prev + 1);
    } catch (error) {
      console.error("Reply error:", error);
      toast({
        title: "Error",
        description: "Failed to send reply.",
        variant: "destructive",
      });
    } finally {
      setSendingReply(false);
    }
  };

  const handleDateFilter = (label: "today" | "week" | "month") => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const to = new Date(now);
    let from: Date;

    switch (label) {
      case "today":
        from = new Date(now);
        break;
      case "week": {
        const day = now.getDay();
        const diffToMonday = day === 0 ? 6 : day - 1;
        from = new Date(now);
        from.setDate(now.getDate() - diffToMonday);
        break;
      }
      case "month":
        from = new Date(now.getFullYear(), now.getMonth(), 1);
        break;
      default:
        from = new Date(now);
    }

    setFilter({
      ...filter,
      from,
      to,
    });
    setActiveQuickFilter(label);
  };

  const canDelete =
    userRole === "admin" || (userRole === "staff" && staffStream === "receptionist");

  return (
    <div className="w-full p-4 sm:p-6">
      <h1 className="text-xl sm:text-2xl font-bold mb-4 flex items-center gap-2">
        ReportGov Feedback
      </h1>

      <div className="flex flex-col sm:flex-row sm:items-end gap-4 mb-6 flex-wrap">
        <Input
          placeholder="Search by email, name or message"
          value={filter.email}
          onChange={(e) => setFilter({ ...filter, email: e.target.value })}
          className="w-full sm:w-64"
        />

        <div className="flex gap-4 w-full sm:w-auto items-end flex-wrap">
          <div>
            <label className="text-sm text-gray-600 mb-1 block">From</label>
            <DatePicker
              selected={filter.from}
              onChange={(date) => {
                setActiveQuickFilter(null);
                setFilter((prev) => ({
                  ...prev,
                  from: date,
                  to: prev.to && date && date > prev.to ? null : prev.to,
                }));
              }}
              placeholderText="Start date"
              className="border px-3 py-2 rounded-md w-40"
            />
          </div>
          <div>
            <label className="text-sm text-gray-600 mb-1 block">To</label>
            <DatePicker
              selected={filter.to}
              onChange={(date) => {
                setActiveQuickFilter(null);
                setFilter((prev) => ({
                  ...prev,
                  to: date,
                }));
              }}
              placeholderText="End date"
              className="border px-3 py-2 rounded-md w-40"
            />
          </div>
        </div>

        <div className="flex gap-2 flex-wrap">
          <Button
            variant={activeQuickFilter === "today" ? "default" : "outline"}
            className={activeQuickFilter === "today" ? "bg-green-700 text-white" : ""}
            size="sm"
            onClick={() => handleDateFilter("today")}
          >
            Today
          </Button>

          <Button
            variant={activeQuickFilter === "week" ? "default" : "outline"}
            className={activeQuickFilter === "week" ? "bg-green-700 text-white" : ""}
            size="sm"
            onClick={() => handleDateFilter("week")}
          >
            This Week
          </Button>

          <Button
            variant={activeQuickFilter === "month" ? "default" : "outline"}
            className={activeQuickFilter === "month" ? "bg-green-700 text-white" : ""}
            size="sm"
            onClick={() => handleDateFilter("month")}
          >
            This Month
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="text-red-500"
            onClick={() => {
              setFilter({ email: "", from: null, to: null });
              setActiveQuickFilter(null);
            }}
          >
            Clear Filters
          </Button>
        </div>
      </div>

      <div className="flex justify-end mb-4">
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-600">Sort by:</span>
          <Select
            value={sortOrder}
            onValueChange={(value) => setSortOrder(value as "newest" | "oldest")}
          >
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Newest to Oldest</SelectItem>
              <SelectItem value="oldest">Oldest to Newest</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="w-full overflow-x-auto border rounded-md">
        <table className="w-full text-sm">
          <thead className="bg-gray-100 text-left">
            <tr>
              <th className="p-3">Name</th>
              <th className="p-3">Email</th>
              <th className="p-3">Preview</th>
              <th className="p-3">Date</th>
              <th className="p-3">Status</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>

          <tbody>
            {paginatedFeedback.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-gray-500">
                  No feedback found.
                </td>
              </tr>
            ) : (
              paginatedFeedback.map((item) => (
                <tr key={item._id} className="border-t">
                  <td className="p-3">{item.fullName}</td>
                  <td className="p-3">{item.email}</td>
                  <td className="p-3">{truncate(item.message)}</td>
                  <td className="p-3">{format(new Date(item.createdAt), "PPP")}</td>
                  <td className="p-3">
                    <span
                      className={`capitalize px-2 py-1 rounded text-xs font-medium ${statusClass(
                        item.status
                      )}`}
                    >
                      {statusLabel(item.status)}
                    </span>
                  </td>
                  <td className="p-3">
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleViewFeedback(item._id)}
                      >
                        View
                      </Button>
                      {canDelete && (
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => {
                            setSelectedFeedbackId(item._id);
                            setDeleteDialogOpen(true);
                          }}
                        >
                          Delete
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex justify-center gap-4 mt-6">
          <Button
            size="sm"
            variant="outline"
            disabled={currentPage === 1}
            onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
          >
            ← Previous
          </Button>
          <span className="text-sm text-gray-700">
            Page {currentPage} of {totalPages}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={currentPage === totalPages}
            onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
          >
            Next →
          </Button>
        </div>
      )}

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Are you sure?</DialogTitle>
          </DialogHeader>
          <p>This will permanently delete the feedback.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete}>
              Yes, Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={viewDialogOpen}
        onOpenChange={(open) => {
          setViewDialogOpen(open);
          if (!open) setReplyText("");
        }}
      >
        <DialogContent className="max-w-3xl max-h-[90vh]">
          <DialogHeader>
            <DialogTitle>Feedback Details</DialogTitle>
          </DialogHeader>
          {currentFeedback && (
            <div className="space-y-4 overflow-y-auto max-h-[70vh] pr-2">
              <div>
                <label className="text-sm font-semibold text-gray-700">Name:</label>
                <p className="text-sm">{currentFeedback.fullName}</p>
              </div>
              <div>
                <label className="text-sm font-semibold text-gray-700">Email:</label>
                <p className="text-sm">{currentFeedback.email}</p>
              </div>
              <div>
                <label className="text-sm font-semibold text-gray-700">Date:</label>
                <p className="text-sm">
                  {format(new Date(currentFeedback.createdAt), "PPP p")}
                </p>
              </div>
              <div>
                <label className="text-sm font-semibold text-gray-700">Status:</label>
                <p className="text-sm capitalize">{statusLabel(currentFeedback.status)}</p>
              </div>
              <div>
                <label className="text-sm font-semibold text-gray-700">Message:</label>
                <p className="text-sm whitespace-pre-wrap mt-1 rounded border bg-gray-50 p-3">
                  {currentFeedback.message}
                </p>
              </div>
              <div>
                <label className="text-sm font-semibold text-gray-700">Your Reply:</label>
                <Textarea
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Type your reply here..."
                  rows={6}
                  className="mt-2"
                />
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setViewDialogOpen(false)}>
              Close
            </Button>
            <Button
              onClick={handleSendReply}
              disabled={sendingReply || !replyText.trim()}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {sendingReply ? "Sending..." : "Send Reply"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
