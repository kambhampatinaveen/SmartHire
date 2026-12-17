import { useDeferredValue, useEffect, useState } from "react";
import {
  ArrowUpDown,
  Briefcase,
  Eye,
  Kanban,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Table2,
  Trash2,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { LiquidGlassCard } from "@/components/common/LiquidGlassCard";
import { LoadingState } from "@/components/common/LoadingState";
import { PageHeader } from "@/components/common/PageHeader";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  useApplications,
  useCreateApplication,
  useDeleteApplication,
  useUpdateApplication,
} from "@/hooks/use-applications";
import { formatDate } from "@/lib/format";
import type { ApplicationFormValues } from "@/schemas/application";
import type { ApplicationSortField, SortDirection } from "@/services/applications.service";
import { APPLICATION_STATUSES, type Application, type ApplicationStatus } from "@/types";
import { ApplicationDetailsPanel } from "./ApplicationDetailsPanel";
import { ApplicationFormDialog } from "./ApplicationFormDialog";

export function ApplicationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";

  const [viewMode, setViewMode] = useState<"table" | "kanban">("table");
  const [search, setSearch] = useState(initialQuery);
  const deferredSearch = useDeferredValue(search);
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | "All">("All");
  const [sortBy, setSortBy] = useState<ApplicationSortField>("updatedAt");
  const [sortDir, setSortDir] = useState<SortDirection>("desc");

  const [formOpen, setFormOpen] = useState(false);
  const [editingApp, setEditingApp] = useState<Application | null>(null);
  const [deletingApp, setDeletingApp] = useState<Application | null>(null);
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);

  useEffect(() => {
    const q = searchParams.get("q");
    if (q !== null && q !== search) {
      setSearch(q);
    }
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  const {
    data: applications = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useApplications({
    search: deferredSearch,
    status: statusFilter,
    sortBy,
    sortDir,
  });

  const createMutation = useCreateApplication();
  const updateMutation = useUpdateApplication();
  const deleteMutation = useDeleteApplication();

  const toggleSort = (field: ApplicationSortField) => {
    if (sortBy === field) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortDir(field === "company" || field === "status" ? "asc" : "desc");
    }
  };

  const handleOpenAdd = () => {
    setEditingApp(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (app: Application) => {
    setEditingApp(app);
    setFormOpen(true);
  };

  const handleFormSubmit = async (values: ApplicationFormValues) => {
    if (editingApp) {
      await updateMutation.mutateAsync({ id: editingApp.id, input: values });
    } else {
      await createMutation.mutateAsync(values);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingApp) return;
    const deletedId = deletingApp.id;
    await deleteMutation.mutateAsync(deletedId);
    if (selectedAppId === deletedId) {
      setSelectedAppId(null);
    }
    setDeletingApp(null);
  };

  const handleQuickMoveStatus = async (appId: string, nextStatus: ApplicationStatus) => {
    await updateMutation.mutateAsync({ id: appId, input: { status: nextStatus } });
  };

  const clearAllFilters = () => {
    setSearch("");
    setStatusFilter("All");
    if (searchParams.has("q")) {
      searchParams.delete("q");
      setSearchParams(searchParams, { replace: true });
    }
  };

  const hasFilters = Boolean(search.trim()) || statusFilter !== "All";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Applications"
        description="Switch between Table and Kanban views and inspect details in the side panel."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-xl border border-white/10 bg-white/[0.03] p-1"
              role="group"
              aria-label="View mode"
            >
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setViewMode("table")}
                aria-pressed={viewMode === "table"}
                className={
                  viewMode === "table"
                    ? "h-8 bg-[#3D81E3] text-white hover:bg-[#3D81E3]"
                    : "h-8 text-white/60 hover:bg-white/10 hover:text-white"
                }
              >
                <Table2 className="mr-1.5 size-3.5" aria-hidden="true" />
                Table
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setViewMode("kanban")}
                aria-pressed={viewMode === "kanban"}
                className={
                  viewMode === "kanban"
                    ? "h-8 bg-[#3D81E3] text-white hover:bg-[#3D81E3]"
                    : "h-8 text-white/60 hover:bg-white/10 hover:text-white"
                }
              >
                <Kanban className="mr-1.5 size-3.5" aria-hidden="true" />
                Kanban
              </Button>
            </div>

            <Button
              type="button"
              onClick={handleOpenAdd}
              className="bg-[#3D81E3] text-white hover:bg-[#3D81E3]/90"
            >
              <Plus className="mr-1.5 size-4" aria-hidden="true" />
              Add Application
            </Button>
          </div>
        }
      />

      {/* Search, Filter & Sort Toolbar */}
      <LiquidGlassCard className="p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1 md:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-white/45"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search company, role, or location..."
              className="border-white/10 bg-white/[0.03] pl-9 text-white placeholder:text-white/40"
              aria-label="Search applications"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Select
              value={statusFilter}
              onValueChange={(val) => setStatusFilter(val as ApplicationStatus | "All")}
            >
              <SelectTrigger
                className="w-[180px] border-white/10 bg-white/[0.03] text-white"
                aria-label="Filter by status"
              >
                <SelectValue placeholder="Filter status" />
              </SelectTrigger>
              <SelectContent className="border-white/10 bg-[#14161b] text-white">
                <SelectItem value="All">All statuses</SelectItem>
                {APPLICATION_STATUSES.map((st) => (
                  <SelectItem key={st} value={st}>
                    {st}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={`${sortBy}:${sortDir}`}
              onValueChange={(val) => {
                const [field, dir] = val.split(":") as [ApplicationSortField, SortDirection];
                setSortBy(field);
                setSortDir(dir);
              }}
            >
              <SelectTrigger
                className="w-[190px] border-white/10 bg-white/[0.03] text-white"
                aria-label="Sort applications"
              >
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent className="border-white/10 bg-[#14161b] text-white">
                <SelectItem value="updatedAt:desc">Recently updated</SelectItem>
                <SelectItem value="appliedDate:desc">Newest applied</SelectItem>
                <SelectItem value="appliedDate:asc">Oldest applied</SelectItem>
                <SelectItem value="company:asc">Company (A–Z)</SelectItem>
                <SelectItem value="company:desc">Company (Z–A)</SelectItem>
                <SelectItem value="status:asc">Status (A–Z)</SelectItem>
              </SelectContent>
            </Select>

            {hasFilters ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearAllFilters}
                className="text-white/70 hover:bg-white/10 hover:text-white"
              >
                Clear filters
              </Button>
            ) : null}
          </div>
        </div>
      </LiquidGlassCard>

      {/* Content */}
      {isLoading ? (
        <LoadingState variant="table" rows={6} label="Loading job applications..." />
      ) : isError ? (
        <ErrorState
          message={error instanceof Error ? error.message : "Failed to load applications."}
          onRetry={() => void refetch()}
        />
      ) : applications.length === 0 ? (
        hasFilters ? (
          <EmptyState
            icon={Search}
            title="No matching applications"
            description="Try adjusting your search query or status filter to see more results."
            action={
              <Button
                type="button"
                variant="outline"
                onClick={clearAllFilters}
                className="border-white/15 bg-white/5 text-white hover:bg-white/10"
              >
                Reset filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Briefcase}
            title="No job applications yet"
            description="Start by adding your first application so SmartHire can track interviews and email updates."
            action={
              <Button
                type="button"
                onClick={handleOpenAdd}
                className="bg-[#3D81E3] text-white hover:bg-[#3D81E3]/90"
              >
                <Plus className="mr-1.5 size-4" aria-hidden="true" />
                Add your first application
              </Button>
            }
          />
        )
      ) : viewMode === "table" ? (
        <LiquidGlassCard className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="border-white/10 hover:bg-transparent">
                <TableHead className="text-white/70">
                  <button
                    type="button"
                    onClick={() => toggleSort("company")}
                    className="inline-flex items-center gap-1 font-medium hover:text-white"
                  >
                    Company
                    <ArrowUpDown className="size-3.5" aria-hidden="true" />
                  </button>
                </TableHead>
                <TableHead className="text-white/70">Role</TableHead>
                <TableHead className="hidden text-white/70 md:table-cell">Location</TableHead>
                <TableHead className="text-white/70">
                  <button
                    type="button"
                    onClick={() => toggleSort("status")}
                    className="inline-flex items-center gap-1 font-medium hover:text-white"
                  >
                    Status
                    <ArrowUpDown className="size-3.5" aria-hidden="true" />
                  </button>
                </TableHead>
                <TableHead className="hidden text-white/70 sm:table-cell">
                  <button
                    type="button"
                    onClick={() => toggleSort("appliedDate")}
                    className="inline-flex items-center gap-1 font-medium hover:text-white"
                  >
                    Applied
                    <ArrowUpDown className="size-3.5" aria-hidden="true" />
                  </button>
                </TableHead>
                <TableHead className="text-right text-white/70">Actions</TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {applications.map((app) => (
                <TableRow
                  key={app.id}
                  onClick={() => setSelectedAppId(app.id)}
                  className="cursor-pointer border-white/10 transition-colors hover:bg-white/[0.04]"
                >
                  <TableCell className="font-semibold text-white">{app.company}</TableCell>
                  <TableCell>
                    <span className="block text-sm text-white/90">{app.role}</span>
                    <span className="text-xs text-white/50 md:hidden">
                      {app.location} · {app.workMode}
                    </span>
                  </TableCell>
                  <TableCell className="hidden text-white/60 md:table-cell">
                    {app.location} · {app.workMode}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={app.status} />
                  </TableCell>
                  <TableCell className="hidden text-white/60 sm:table-cell">
                    {formatDate(app.appliedDate)}
                  </TableCell>
                  <TableCell
                    className="text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="text-white/70 hover:bg-white/10 hover:text-white"
                          aria-label={`Actions for ${app.company} ${app.role}`}
                        >
                          <MoreHorizontal className="size-4" aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        className="border-white/10 bg-[#14161b] text-white"
                      >
                        <DropdownMenuItem onSelect={() => setSelectedAppId(app.id)}>
                          <Eye className="mr-2 size-4" aria-hidden="true" />
                          Open side panel
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => handleOpenEdit(app)}>
                          <Pencil className="mr-2 size-4" aria-hidden="true" />
                          Edit
                        </DropdownMenuItem>
                        <DropdownMenuSeparator className="bg-white/10" />
                        <DropdownMenuItem
                          onSelect={() => setDeletingApp(app)}
                          className="text-rose-400"
                        >
                          <Trash2 className="mr-2 size-4" aria-hidden="true" />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </LiquidGlassCard>
      ) : (
        /* Kanban View */
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          {APPLICATION_STATUSES.map((colStatus) => {
            const columnApps = applications.filter((a) => a.status === colStatus);
            return (
              <LiquidGlassCard key={colStatus} className="flex flex-col p-3.5">
                <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <StatusBadge status={colStatus} />
                  <span className="text-xs font-semibold text-white/60">
                    {columnApps.length}
                  </span>
                </div>

                <div className="mt-3 flex-1 space-y-2.5">
                  {columnApps.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-white/10 px-3 py-6 text-center text-xs text-white/40">
                      No roles in {colStatus}
                    </p>
                  ) : (
                    columnApps.map((app) => (
                      <div
                        key={app.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedAppId(app.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedAppId(app.id);
                          }
                        }}
                        className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-left transition-colors hover:border-[#3D81E3]/50 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3D81E3]"
                      >
                        <p className="text-sm font-semibold text-white">{app.company}</p>
                        <p className="mt-0.5 line-clamp-2 text-xs text-white/70">{app.role}</p>
                        <p className="mt-2 text-[11px] text-white/50">
                          {app.location} · {formatDate(app.appliedDate)}
                        </p>

                        <div
                          className="mt-3 pt-2 border-t border-white/10"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Select
                            value={app.status}
                            onValueChange={(next) =>
                              void handleQuickMoveStatus(app.id, next as ApplicationStatus)
                            }
                          >
                            <SelectTrigger
                              className="h-7 border-white/10 bg-black/30 text-[11px] text-white/80"
                              aria-label={`Move ${app.company} status`}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="border-white/10 bg-[#14161b] text-white">
                              {APPLICATION_STATUSES.map((st) => (
                                <SelectItem key={st} value={st} className="text-xs">
                                  {st}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </LiquidGlassCard>
            );
          })}
        </div>
      )}

      <ApplicationDetailsPanel
        applicationId={selectedAppId}
        open={Boolean(selectedAppId)}
        onOpenChange={(open) => {
          if (!open) setSelectedAppId(null);
        }}
        onEdit={(app) => handleOpenEdit(app)}
        onDelete={(app) => setDeletingApp(app)}
      />

      <ApplicationFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        application={editingApp}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        onSubmit={handleFormSubmit}
      />

      <ConfirmDialog
        open={Boolean(deletingApp)}
        onOpenChange={(open) => {
          if (!open) setDeletingApp(null);
        }}
        title="Delete application"
        description={
          deletingApp
            ? `Are you sure you want to delete your ${deletingApp.role} application at ${deletingApp.company}? Associated interviews will also be removed.`
            : ""
        }
        confirmLabel="Delete"
        destructive
        isLoading={deleteMutation.isPending}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
