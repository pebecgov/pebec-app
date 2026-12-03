// 🚨 This project contains licensed components. Unauthorized use outside this project is prohibited and may result in legal action.
"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useUser } from "@clerk/nextjs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

export default function FeedbackForm() {
  const { user } = useUser();
  const submitFeedback = useMutation(api.feedback.submitFeedback);
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    fullName: user ? `${user?.firstName ?? ""} ${user?.lastName ?? ""}` : "",
    email: user?.emailAddresses[0]?.emailAddress ?? "",
    message: "",
  });

  function isFormValid() {
    return form.fullName.trim() !== "" && form.email.trim() !== "" && form.message.trim() !== "";
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isFormValid()) {
      toast({
        title: "Error",
        description: "Please fill in all fields before submitting.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      toast({
        title: "Submitting...",
        description: "Please wait while we send your feedback.",
      });

      await submitFeedback({
        fullName: form.fullName,
        email: form.email,
        message: form.message,
        source: "reportgov",
      });

      setModalOpen(true);
      toast({
        title: "Success",
        description: "Your feedback has been sent!",
      });
    } catch (error) {
      console.error("❌ Error sending feedback:", error);
      toast({
        title: "Submission Failed",
        description:
          error instanceof Error ? error.message : "Failed to send feedback. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleCloseDialog() {
    setModalOpen(false);
    setForm({
      fullName: user ? `${user?.firstName ?? ""} ${user?.lastName ?? ""}` : "",
      email: user?.emailAddresses[0]?.emailAddress ?? "",
      message: "",
    });
  }

  return (
    <div className="max-w-lg mx-auto bg-white shadow-md rounded-md p-6">
      <h2 className="text-2xl font-bold text-center mb-4">Share Your Feedback</h2>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <Label className="font-semibold text-gray-700">Full Name</Label>
          <Input
            value={form.fullName}
            onChange={(e) =>
              setForm({
                ...form,
                fullName: e.target.value,
              })
            }
          />
        </div>

        <div>
          <Label className="font-semibold text-gray-700">Email Address</Label>
          <Input
            value={form.email}
            onChange={(e) =>
              setForm({
                ...form,
                email: e.target.value,
              })
            }
            required
          />
        </div>

        <div>
          <Label className="font-semibold text-gray-700">Your Message</Label>
          <Textarea
            value={form.message}
            onChange={(e) =>
              setForm({
                ...form,
                message: e.target.value,
              })
            }
            required
            className="resize-none min-h-[120px] w-full"
          />
        </div>

        <Button type="submit" className="w-full bg-green-600 text-white" disabled={isSubmitting}>
          {isSubmitting ? "Submitting..." : "Submit Feedback"}
        </Button>
      </form>

      <Dialog open={modalOpen} onOpenChange={(open) => !open && handleCloseDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Feedback Submitted</DialogTitle>
          </DialogHeader>
          <p>Your feedback has been sent successfully.</p>
          <DialogFooter>
            <Button onClick={handleCloseDialog}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
