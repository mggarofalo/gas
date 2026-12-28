import { useId, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";
import { apiFetch, errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { usePendingVariables } from "@/lib/usePendingVariables";
import type { Vehicle } from "@/lib/types";
import Button from "@/components/Button";
import FormError from "@/components/FormError";
import SlowPendingNotice from "@/components/SlowPendingNotice";
import { useToast } from "@/components/Toast";
import QueryState from "@/components/QueryState";
import EmptyState from "@/components/EmptyState";

const vehicleSchema = z.object({
  year: z.number().int().min(1900).max(2100),
  make: z.string().min(1, "Make is required"),
  model: z.string().min(1, "Model is required"),
  notes: z.string().nullable().optional(),
  octaneRating: z.number().nullable().optional(),
});

type VehicleFormData = z.infer<typeof vehicleSchema>;

const DEACTIVATE_KEY = ["vehicle-deactivate"];
const REACTIVATE_KEY = ["vehicle-reactivate"];

export default function Vehicles() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const vehiclesQuery = useQuery({
    queryKey: queryKeys.allVehicles,
    queryFn: () => apiFetch<Vehicle[]>("/api/vehicles?active=false"),
  });

  const createMutation = useMutation({
    mutationFn: (data: VehicleFormData) =>
      apiFetch<Vehicle>("/api/vehicles", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.vehicles });
      toast("Vehicle added", "success");
      setShowAddForm(false);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: VehicleFormData }) =>
      apiFetch<Vehicle>(`/api/vehicles/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.vehicles });
      toast("Vehicle updated", "success");
      setEditingId(null);
    },
  });

  const deactivateMutation = useMutation({
    mutationKey: DEACTIVATE_KEY,
    mutationFn: (id: string) =>
      apiFetch(`/api/vehicles/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast("Vehicle deactivated", "success");
      // Returned so the row stays pending until the list has reloaded.
      return queryClient.invalidateQueries({ queryKey: queryKeys.vehicles });
    },
    onError: (err) => {
      toast(errorMessage(err, "Failed to deactivate vehicle"), "error");
    },
  });

  const reactivateMutation = useMutation({
    mutationKey: REACTIVATE_KEY,
    mutationFn: (id: string) =>
      apiFetch(`/api/vehicles/${id}/reactivate`, { method: "POST" }),
    onSuccess: () => {
      toast("Vehicle reactivated", "success");
      return queryClient.invalidateQueries({ queryKey: queryKeys.vehicles });
    },
    onError: (err) => {
      toast(errorMessage(err, "Failed to reactivate vehicle"), "error");
    },
  });

  function openAddForm() {
    // Drop the error of an earlier attempt.
    createMutation.reset();
    setShowAddForm(true);
  }

  const deactivating = usePendingVariables<string>(DEACTIVATE_KEY);
  const reactivating = usePendingVariables<string>(REACTIVATE_KEY);

  const vehicles = vehiclesQuery.data;
  if (vehicles === undefined) return <QueryState query={vehiclesQuery} />;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Vehicles</h1>
        {!showAddForm && (
          <button
            onClick={openAddForm}
            className="rounded-lg bg-blue-600 dark:bg-blue-500 px-4 py-2 text-sm font-medium text-white shadow-sm dark:shadow-gray-900/30 hover:bg-blue-700 dark:hover:bg-blue-600"
          >
            Add Vehicle
          </button>
        )}
      </div>

      {/* Add form */}
      {showAddForm && (
        <VehicleForm
          onSubmit={(data) => {
            if (!createMutation.isPending) createMutation.mutate(data);
          }}
          onCancel={() => setShowAddForm(false)}
          isPending={createMutation.isPending}
          error={createMutation.error ? errorMessage(createMutation.error, "Failed to add vehicle") : null}
        />
      )}

      {/* Vehicle list */}
      {vehicles.length === 0 ? (
        <EmptyState
          title="No vehicles"
          message="Add your first vehicle to get started."
          action={
            !showAddForm ? (
              <button
                onClick={openAddForm}
                className="rounded-lg bg-blue-600 dark:bg-blue-500 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 dark:hover:bg-blue-600"
              >
                Add Vehicle
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {vehicles.map((vehicle) =>
            editingId === vehicle.id ? (
              <VehicleForm
                key={vehicle.id}
                initialValues={vehicle}
                onSubmit={(data) => {
                  if (!updateMutation.isPending)
                    updateMutation.mutate({ id: vehicle.id, data });
                }}
                onCancel={() => setEditingId(null)}
                isPending={updateMutation.isPending}
                error={
                  updateMutation.error
                    ? errorMessage(updateMutation.error, "Failed to update vehicle")
                    : null
                }
              />
            ) : (
              <div
                key={vehicle.id}
                className={`rounded-xl bg-white dark:bg-gray-800 p-6 shadow-sm dark:shadow-gray-900/30 ${
                  !vehicle.isActive ? "opacity-60" : ""
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                      {vehicle.label}
                    </h3>
                    <div className="mt-1 flex flex-wrap gap-3 text-sm text-gray-500 dark:text-gray-400">
                      {vehicle.octaneRating && (
                        <span>{vehicle.octaneRating} octane</span>
                      )}
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                          vehicle.isActive
                            ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                            : "bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400"
                        }`}
                      >
                        {vehicle.isActive ? "Active" : "Inactive"}
                      </span>
                    </div>
                    {vehicle.notes && (
                      <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">{vehicle.notes}</p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        // Drop the error of an earlier edit.
                        updateMutation.reset();
                        setEditingId(vehicle.id);
                      }}
                      className="rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-1.5 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
                    >
                      Edit
                    </button>
                    {vehicle.isActive ? (
                      <Button
                        variant="danger-outline"
                        size="sm"
                        pending={deactivating.includes(vehicle.id)}
                        pendingLabel="Deactivating..."
                        onClick={() => {
                          if (confirm("Deactivate this vehicle?")) {
                            deactivateMutation.mutate(vehicle.id);
                          }
                        }}
                      >
                        Deactivate
                      </Button>
                    ) : (
                      <Button
                        variant="success-outline"
                        size="sm"
                        pending={reactivating.includes(vehicle.id)}
                        pendingLabel="Reactivating..."
                        onClick={() => reactivateMutation.mutate(vehicle.id)}
                      >
                        Reactivate
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}

function VehicleForm({
  initialValues,
  onSubmit,
  onCancel,
  isPending,
  error,
}: {
  initialValues?: Vehicle;
  onSubmit: (data: VehicleFormData) => void;
  onCancel: () => void;
  isPending: boolean;
  /** Why the last save failed, if it did. */
  error: string | null;
}) {
  const formId = useId();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<VehicleFormData>({
    resolver: standardSchemaResolver(vehicleSchema),
    defaultValues: initialValues
      ? {
          year: initialValues.year,
          make: initialValues.make,
          model: initialValues.model,
          notes: initialValues.notes,
          octaneRating: initialValues.octaneRating,
        }
      : {
          year: new Date().getFullYear(),
          notes: null,
          octaneRating: null,
        },
  });

  const inputClass =
    "w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 shadow-sm dark:shadow-gray-900/30 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 focus:outline-none";

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-4 rounded-xl bg-white dark:bg-gray-800 p-6 shadow-sm dark:shadow-gray-900/30"
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor={`${formId}-year`} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Year</label>
          <input
            id={`${formId}-year`}
            type="number"
            {...register("year", { valueAsNumber: true })}
            className={inputClass}
          />
          {errors.year && (
            <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.year.message}</p>
          )}
        </div>
        <div>
          <label htmlFor={`${formId}-make`} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Make</label>
          <input id={`${formId}-make`} {...register("make")} className={inputClass} />
          {errors.make && (
            <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.make.message}</p>
          )}
        </div>
        <div>
          <label htmlFor={`${formId}-model`} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Model</label>
          <input id={`${formId}-model`} {...register("model")} className={inputClass} />
          {errors.model && (
            <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.model.message}</p>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${formId}-octaneRating`} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            Octane Rating (optional)
          </label>
          <input
            id={`${formId}-octaneRating`}
            type="number"
            {...register("octaneRating", { valueAsNumber: true })}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor={`${formId}-notes`} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            Notes (optional)
          </label>
          <input id={`${formId}-notes`} {...register("notes")} className={inputClass} />
        </div>
      </div>

      <div>
        <FormError message={error} />
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-gray-300 dark:border-gray-600 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
          >
            Cancel
          </button>
          <Button type="submit" pending={isPending} pendingLabel="Saving...">
            {initialValues ? "Update" : "Add Vehicle"}
          </Button>
        </div>
        <SlowPendingNotice pending={isPending} className="text-right" />
      </div>
    </form>
  );
}
