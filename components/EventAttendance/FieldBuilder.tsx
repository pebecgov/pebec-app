"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { toast } from "sonner";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlignLeft,
  Calendar,
  GripVertical,
  Hash,
  ListFilter,
  Mail,
  MonitorPlay,
  Pencil,
  Phone,
  Plus,
  ScanLine,
  ShieldCheck,
  Sparkles,
  ToggleLeft,
  Trash2,
  Type,
} from "lucide-react";
import FieldEditorDialog, { FieldEditorValues } from "./FieldEditorDialog";
import {
  AttendanceLoadingState,
  ConfirmActionDialog,
} from "./AttendancePrimitives";
import {
  EventField,
  EventStatus,
  FIELD_TYPE_LABELS,
  FieldType,
} from "./types";
import { cn } from "@/lib/utils";

function fieldTypeIcon(type: FieldType) {
  switch (type) {
    case "email":
      return Mail;
    case "phone":
      return Phone;
    case "number":
      return Hash;
    case "dropdown":
      return ListFilter;
    case "checkbox":
      return ToggleLeft;
    case "date":
      return Calendar;
    case "textarea":
      return AlignLeft;
    default:
      return Type;
  }
}

function SortableFieldRow({
  field,
  readOnly,
  onEdit,
  onDelete,
}: {
  field: EventField;
  readOnly: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: field._id, disabled: readOnly });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const TypeIcon = fieldTypeIcon(field.type);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "group flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border bg-white p-4 transition-all duration-150",
        isDragging
          ? "opacity-75 shadow-lg border-green-300 ring-2 ring-green-100 z-10"
          : "border-slate-200/80 shadow-sm hover:border-green-200 hover:shadow-md",
        !field.enabled && "opacity-60 bg-slate-50/70"
      )}
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        {!readOnly && (
          <button
            type="button"
            title="Drag to reorder"
            className="mt-1 sm:mt-0 flex h-8 w-6 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-grab active:cursor-grabbing"
            {...attributes}
            {...listeners}
          >
            <GripVertical className="w-4 h-4" />
          </button>
        )}

        <div
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
            field.category === "standard"
              ? "bg-green-50 text-green-700 border-green-100"
              : "bg-amber-50 text-amber-700 border-amber-100"
          )}
        >
          <TypeIcon className="w-4 h-4" />
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold text-slate-900 truncate">
              {field.label}
            </p>
            <Badge
              variant="outline"
              className={cn(
                "rounded-full text-[11px] font-medium px-2 py-0",
                field.category === "standard"
                  ? "border-green-200 bg-green-50/70 text-green-800"
                  : "border-amber-200 bg-amber-50/70 text-amber-800"
              )}
            >
              {field.category === "standard" ? "Standard" : "Custom"}
            </Badge>
            {field.required && (
              <Badge
                variant="outline"
                className="rounded-full text-[11px] font-medium px-2 py-0 border-rose-200 bg-rose-50/80 text-rose-700"
              >
                Required
              </Badge>
            )}
            {!field.enabled && (
              <Badge
                variant="outline"
                className="rounded-full text-[11px] font-medium px-2 py-0 border-slate-200 bg-slate-100 text-slate-500"
              >
                Disabled
              </Badge>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {FIELD_TYPE_LABELS[field.type]}
            {field.searchable ? " · Searchable" : ""}
            {field.csvImportable ? " · CSV import" : ""}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-2 pl-9 sm:pl-0">
        <div className="flex items-center gap-1.5">
          <span
            title="Visible on Check-in"
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium border",
              field.visibility.checkIn
                ? "bg-green-50 text-green-700 border-green-200/80"
                : "bg-slate-50 text-slate-400 border-slate-200/60 line-through"
            )}
          >
            <ScanLine className="w-3 h-3" />
            Check-in
          </span>
          <span
            title="Visible on Stage"
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium border",
              field.visibility.stage
                ? "bg-amber-50 text-amber-800 border-amber-200/80"
                : "bg-slate-50 text-slate-400 border-slate-200/60 line-through"
            )}
          >
            <MonitorPlay className="w-3 h-3" />
            Stage
          </span>
          <span
            title="Visible in Admin"
            className={cn(
              "hidden md:inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium border",
              field.visibility.admin
                ? "bg-sky-50 text-sky-700 border-sky-200/80"
                : "bg-slate-50 text-slate-400 border-slate-200/60 line-through"
            )}
          >
            <ShieldCheck className="w-3 h-3" />
            Admin
          </span>
          <span
            title="Visible on public attendance link"
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium border",
              (field.visibility.public ?? field.visibility.checkIn)
                ? "bg-violet-50 text-violet-700 border-violet-200/80"
                : "bg-slate-50 text-slate-400 border-slate-200/60 line-through"
            )}
          >
            Public
          </span>
        </div>

        <div className="flex items-center gap-1 border-l border-slate-100 pl-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 rounded-xl text-slate-500 hover:text-green-700 hover:bg-green-50"
            onClick={onEdit}
          >
            <Pencil className="w-4 h-4" />
          </Button>
          {field.category === "custom" && !readOnly && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50"
              onClick={onDelete}
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function FieldBuilder({
  eventId,
  status,
}: {
  eventId: Id<"attendanceEvents">;
  status: EventStatus;
}) {
  const fields = useQuery(api.eventFields.listByEvent, { eventId });
  const createCustom = useMutation(api.eventFields.createCustom);
  const updateField = useMutation(api.eventFields.update);
  const removeField = useMutation(api.eventFields.remove);
  const reorder = useMutation(api.eventFields.reorder);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editorMode, setEditorMode] = useState<"create" | "edit">("create");
  const [activeField, setActiveField] = useState<EventField | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EventField | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [pendingTypeChange, setPendingTypeChange] = useState<{
    field: EventField;
    values: FieldEditorValues;
  } | null>(null);

  const readOnly = status === "completed";
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const ordered = useMemo(
    () => [...(fields ?? [])].sort((a, b) => a.displayOrder - b.displayOrder),
    [fields]
  );

  const standardCount = ordered.filter(
    (f) => f.category === "standard" && f.enabled
  ).length;
  const customCount = ordered.filter(
    (f) => f.category === "custom" && f.enabled
  ).length;

  const openCreate = () => {
    setEditorMode("create");
    setActiveField(null);
    setEditorOpen(true);
  };

  const openEdit = (field: EventField) => {
    setEditorMode("edit");
    setActiveField(field);
    setEditorOpen(true);
  };

  const commitUpdate = async (
    field: EventField,
    values: FieldEditorValues,
    confirmTypeChange?: boolean
  ) => {
    await updateField({
      fieldId: field._id,
      label: values.label,
      type: field.category === "custom" ? values.type : undefined,
      required: values.required,
      defaultValue: values.defaultValue || undefined,
      placeholder: values.placeholder || undefined,
      options: values.options,
      visibility: values.visibility,
      searchable: values.searchable,
      csvImportable: values.csvImportable,
      enabled: values.enabled,
      confirmTypeChange,
    });
    toast.success("Field updated");
  };

  const handleSave = async (values: FieldEditorValues) => {
    try {
      if (editorMode === "create") {
        await createCustom({
          eventId,
          label: values.label,
          type: values.type,
          required: values.required,
          defaultValue: values.defaultValue || undefined,
          placeholder: values.placeholder || undefined,
          options: values.options,
          visibility: values.visibility,
          searchable: values.searchable,
          csvImportable: values.csvImportable,
        });
        toast.success("Custom field added");
      } else if (activeField) {
        if (status === "published" && values.type !== activeField.type) {
          setPendingTypeChange({ field: activeField, values });
          return;
        }
        await commitUpdate(activeField, values);
      }
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to save field");
      throw e;
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await removeField({
        fieldId: deleteTarget._id,
        confirmDataLoss: true,
      });
      toast.success("Field removed");
      setDeleteTarget(null);
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to remove field");
    } finally {
      setDeleting(false);
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = ordered.findIndex((f) => f._id === active.id);
    const newIndex = ordered.findIndex((f) => f._id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const next = arrayMove(ordered, oldIndex, newIndex);
    try {
      await reorder({
        eventId,
        orderedFieldIds: next.map((f) => f._id),
      });
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to reorder");
    }
  };

  if (fields === undefined) {
    return <AttendanceLoadingState label="Loading event fields…" cards={3} />;
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900">Guest fields</h2>
            <span className="inline-flex items-center rounded-full bg-green-50 border border-green-200/80 px-2.5 py-0.5 text-xs font-semibold text-green-800">
              {standardCount} standard
            </span>
            <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200/80 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
              {customCount} custom
            </span>
          </div>
          <p className="text-sm text-slate-500">
            {readOnly
              ? "This event is completed — field layout is locked for archival integrity."
              : "Drag rows to set field order across check-in desks and stage consoles."}
          </p>
        </div>

        {!readOnly && (
          <Button
            onClick={openCreate}
            className="rounded-xl bg-gradient-to-r from-green-700 to-green-600 hover:from-green-800 hover:to-green-700 text-white shadow-sm shrink-0"
          >
            <Plus className="w-4 h-4 mr-2" />
            Add custom field
          </Button>
        )}
      </div>

      {!readOnly && (
        <div className="flex items-center gap-2.5 rounded-xl border border-green-200/70 bg-green-50/60 px-4 py-2.5 text-xs text-green-900">
          <Sparkles className="w-4 h-4 text-green-700 shrink-0" />
          <span>
            Tip: Use visibility pills on each field to decide whether Check-in
            desk staff or Stage MCs see it.
          </span>
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={ordered.map((f) => f._id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="space-y-2.5">
            {ordered.map((field) => (
              <SortableFieldRow
                key={field._id}
                field={field}
                readOnly={readOnly}
                onEdit={() => openEdit(field)}
                onDelete={() => setDeleteTarget(field)}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      <FieldEditorDialog
        open={editorOpen}
        onOpenChange={setEditorOpen}
        mode={editorMode}
        field={activeField}
        readOnly={readOnly}
        onSave={handleSave}
      />

      <ConfirmActionDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={`Remove "${deleteTarget?.label ?? "field"}"?`}
        description="Existing guest values saved for this custom field will be cleared. Standard fields remain safe."
        confirmLabel="Remove field"
        destructive
        busy={deleting}
        onConfirm={confirmDelete}
      />

      <ConfirmActionDialog
        open={!!pendingTypeChange}
        onOpenChange={(open) => {
          if (!open) setPendingTypeChange(null);
        }}
        title="Change field type on a live event?"
        description="This event is currently published. Changing the field type may affect how existing guest data is displayed."
        confirmLabel="Update type"
        onConfirm={async () => {
          if (!pendingTypeChange) return;
          try {
            await commitUpdate(
              pendingTypeChange.field,
              pendingTypeChange.values,
              true
            );
            setPendingTypeChange(null);
          } catch (e: any) {
            toast.error(e?.message ?? "Failed to update field");
          }
        }}
      />
    </div>
  );
}
