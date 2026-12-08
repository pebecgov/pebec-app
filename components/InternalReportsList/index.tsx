// 🚨 This project contains licensed components. Unauthorized use outside this project is prohibited and may result in legal action.
"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Doc } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import FillReportForm from "./FillReportForm";

type ReportTemplateRole = Doc<"report_templates">["role"];

export default function ReportTemplatesList() {
  const [selectedRole, setSelectedRole] = useState<ReportTemplateRole | "all">("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<Doc<"report_templates"> | null>(null);
  const reportTemplates = useQuery(api.internal_reports.getReportTemplates, selectedRole === "all" ? "skip" : {
    role: selectedRole
  }) || [];
  return <div className="p-6 bg-white rounded-lg shadow-md">
      <h2 className="text-lg font-semibold">📋 Available Reports</h2>

      {}
      <Select onValueChange={val => setSelectedRole(val as any)} value={selectedRole}>
        <SelectTrigger className="mb-4">
          <SelectValue placeholder="Filter by Role" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All Roles</SelectItem>
          <SelectItem value="admin">Admin</SelectItem>
          <SelectItem value="mda">ReportGov Agent</SelectItem>
          <SelectItem value="staff">Staff</SelectItem>
          <SelectItem value="sub_national">Sub-National</SelectItem>
        </SelectContent>
      </Select>

      {}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {reportTemplates.length > 0 ? reportTemplates.map(template => <div key={template._id} className="p-4 border rounded-lg shadow-md bg-gray-100">
              <h3 className="text-lg font-semibold">{template.title}</h3>
              <p className="text-sm text-gray-600">{template.description}</p>
              <Button className="mt-3" onClick={() => {
          setSelectedTemplate(template);
          setIsDialogOpen(true);
        }}>
                📝 Fill Report
              </Button>
            </div>) : <p className="text-gray-500">No reports available for this role.</p>}
      </div>

      {}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Fill Out Report</DialogTitle>
          </DialogHeader>
          {selectedTemplate && <FillReportForm template={selectedTemplate} onClose={() => setIsDialogOpen(false)} />}
        </DialogContent>
      </Dialog>
    </div>;
}