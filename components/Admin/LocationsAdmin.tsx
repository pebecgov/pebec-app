"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { NIGERIAN_STATES } from "@/lib/saberMaterials";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import Loader from "@/components/Loader";

type LocationType = "airport" | "other";

type FormState = {
  name: string;
  state: string;
  type: LocationType;
};

const emptyForm: FormState = {
  name: "",
  state: "",
  type: "airport",
};

/**
 * Pilot seed (manual): create "Kano International Airport" with state Kano
 * and type airport before assigning Field Monitors for the Kano pilot.
 */
export default function LocationsAdmin() {
  const locations = useQuery(api.locations.listLocations, {});
  const createLocation = useMutation(api.locations.createLocation);
  const updateLocation = useMutation(api.locations.updateLocation);
  const setLocationActive = useMutation(api.locations.setLocationActive);

  const [form, setForm] = useState<FormState>(emptyForm);
  const [editingId, setEditingId] = useState<Id<"locations"> | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">(
    "all",
  );
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    if (!locations) return [];
    const q = search.trim().toLowerCase();
    return locations
      .filter((location) => {
        if (statusFilter === "active" && !location.active) return false;
        if (statusFilter === "inactive" && location.active) return false;
        if (!q) return true;
        return (
          location.name.toLowerCase().includes(q) ||
          location.state.toLowerCase().includes(q) ||
          location.type.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [locations, search, statusFilter]);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setDialogOpen(true);
  };

  const openEdit = (location: {
    _id: Id<"locations">;
    name: string;
    state: string;
    type: LocationType;
  }) => {
    setEditingId(location._id);
    setForm({
      name: location.name,
      state: location.state,
      type: location.type,
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    const name = form.name.trim();
    const state = form.state.trim();
    if (!name || !state) {
      toast.error("Name and state are required.");
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        await updateLocation({
          locationId: editingId,
          name,
          state,
          type: form.type,
        });
        toast.success("Location updated.");
      } else {
        await createLocation({
          name,
          state,
          type: form.type,
          active: true,
        });
        toast.success("Location created.");
      }
      setDialogOpen(false);
      setEditingId(null);
      setForm(emptyForm);
    } catch (error: any) {
      toast.error(error?.message || "Failed to save location.");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (
    locationId: Id<"locations">,
    active: boolean,
    name: string,
  ) => {
    try {
      await setLocationActive({ locationId, active });
      toast.success(
        active ? `Activated "${name}".` : `Deactivated "${name}".`,
      );
    } catch (error: any) {
      toast.error(error?.message || "Failed to update status.");
    }
  };

  if (locations === undefined) {
    return (
      <div className="flex justify-center items-center py-16">
        <Loader />
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1200px] mx-auto px-4 md:px-8 py-6">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-semibold">Field Monitor Locations</h1>
          <p className="text-sm text-gray-600 mt-1">
            Add and configure the airports and other sites Field Monitors are assigned to.
          </p>
        </div>
        <Button onClick={openCreate}>Add Location</Button>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg p-4 md:p-6 shadow-sm mb-6">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="w-full md:w-1/2">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Search
            </label>
            <Input
              placeholder="Search by name, state, or type..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="border-gray-300"
            />
          </div>
          <div className="w-full md:w-1/4">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Status
            </label>
            <Select
              value={statusFilter}
              onValueChange={(val) =>
                setStatusFilter(val as "all" | "active" | "inactive")
              }
            >
              <SelectTrigger className="border-gray-300">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <div className="relative w-full overflow-x-auto rounded-md border border-gray-300 shadow-sm">
        <Table className="min-w-[720px]">
          <TableHeader className="bg-gray-100 text-xs text-gray-600 uppercase">
            <TableRow>
              <TableHead className="p-4">Name</TableHead>
              <TableHead>State</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right pr-4">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="text-center text-gray-500 py-10"
                >
                  No locations found. Add one to assign Field Monitors.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((location) => (
                <TableRow key={location._id} className="hover:bg-gray-50">
                  <TableCell className="p-4 font-medium">{location.name}</TableCell>
                  <TableCell>{location.state}</TableCell>
                  <TableCell className="capitalize">{location.type}</TableCell>
                  <TableCell>
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                        location.active
                          ? "bg-green-100 text-green-800"
                          : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {location.active ? "Active" : "Inactive"}
                    </span>
                  </TableCell>
                  <TableCell className="text-right space-x-2 pr-4 whitespace-nowrap">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openEdit(location)}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        toggleActive(
                          location._id,
                          !location.active,
                          location.name,
                        )
                      }
                    >
                      {location.active ? "Deactivate" : "Activate"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md w-full p-6 rounded-lg">
          <DialogHeader>
            <DialogTitle>
              {editingId ? "Edit Location" : "Add Location"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 mt-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Name
              </label>
              <Input
                value={form.name}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="e.g. Kano International Airport"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                State
              </label>
              <Select
                value={form.state || undefined}
                onValueChange={(val) =>
                  setForm((prev) => ({ ...prev, state: val }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select state" />
                </SelectTrigger>
                <SelectContent className="max-h-60 overflow-y-auto">
                  {NIGERIAN_STATES.map((state) => (
                    <SelectItem key={state} value={state}>
                      {state}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Type
              </label>
              <Select
                value={form.type}
                onValueChange={(val) =>
                  setForm((prev) => ({
                    ...prev,
                    type: val as LocationType,
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="airport">Airport</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter className="mt-6 gap-2">
            <Button
              variant="outline"
              onClick={() => setDialogOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? "Saving..." : editingId ? "Save Changes" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
