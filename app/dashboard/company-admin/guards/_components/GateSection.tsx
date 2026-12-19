"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, DoorOpen, Pencil, Trash2, X } from "lucide-react";

type Gate = {
  id: string;
  name: string;
};

interface GateSectionProps {
  gates: Gate[];
  isCreatingGate: boolean;
  isUpdatingGate: boolean;
  newGateName: string;
  editingGateId: string | null;
  editingGateName: string;
  onCreateGate: (name: string) => void;
  onUpdateGate: (id: string, name: string) => void;
  onDeleteGate: (id: string, name: string) => void;
  onSetNewGateName: (value: string) => void;
  onSetEditingGate: (id: string | null, name: string) => void;
  onSetEditingGateName: (value: string) => void;
}

export function GateSection({
  gates,
  isCreatingGate,
  isUpdatingGate,
  newGateName,
  editingGateId,
  editingGateName,
  onCreateGate,
  onUpdateGate,
  onDeleteGate,
  onSetNewGateName,
  onSetEditingGate,
  onSetEditingGateName,
}: GateSectionProps) {
  return (
    <div className="bg-[#FFFFFF] border border-[#DCE2EA] rounded-[12px] overflow-hidden md:col-span-1">
      <div className="p-6 border-b border-[#DCE2EA]">
        <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
          ENTRY POINTS
        </p>
        <h2 className="m-0 mt-1 text-lg font-bold text-[#0D2842] flex items-center gap-2">
          <DoorOpen className="h-5 w-5 text-[#0A6A90]" /> Building Gates
        </h2>
        <p className="m-0 mt-1 text-xs text-[#4A5B70]">
          Define physical gates for guard assignment.
        </p>
      </div>

      <div className="p-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onCreateGate(newGateName);
          }}
          className="flex flex-col sm:flex-row gap-2 mb-6"
        >
          <Input
            placeholder="e.g. Main Gate"
            value={newGateName}
            onChange={(e) => onSetNewGateName(e.target.value)}
            className="h-[42px] w-full rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white sm:flex-1"
            required
          />
          <button
            type="submit"
            disabled={isCreatingGate || !newGateName.trim()}
            className="inline-flex items-center justify-center h-[42px] w-full px-4 rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-xs font-semibold border-b-2 border-b-[#F68220] transition-colors cursor-pointer disabled:opacity-50 sm:w-auto sm:shrink-0"
          >
            {isCreatingGate ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              "Add"
            )}
          </button>
        </form>

        <div className="space-y-2.5 max-h-[400px] overflow-y-auto pr-1">
          {gates.length === 0 ? (
            <p className="m-0 text-sm text-[#4A5B70] text-center py-6 border border-dashed border-[#C3CCD8] rounded-lg bg-[#F8FAFC]">
              No gates created yet.
            </p>
          ) : (
            gates.map((gate) => (
              <div
                key={gate.id}
                className="p-3 border border-[#DCE2EA] rounded-lg bg-[#F8FAFC] flex flex-col justify-center transition-colors"
              >
                {editingGateId === gate.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      onUpdateGate(gate.id, editingGateName);
                    }}
                    className="flex flex-wrap items-center gap-2 w-full"
                  >
                    <Input
                      value={editingGateName}
                      onChange={(e) => onSetEditingGateName(e.target.value)}
                      className="h-8 min-w-[180px] flex-1 text-sm bg-[#FFFFFF] border-[#C3CCD8] text-[#0D2842]"
                      autoFocus
                    />
                    <button
                      type="submit"
                      disabled={isUpdatingGate}
                      className="inline-flex items-center justify-center h-8 px-3 rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-xs font-semibold border-b-2 border-b-[#F68220] cursor-pointer shrink-0"
                    >
                      Save
                    </button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => onSetEditingGate(null, gate.name)}
                      className="h-8 w-8 shrink-0 p-0 text-[#4A5B70]"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </form>
                ) : (
                  <div className="flex items-center justify-between w-full">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-xs bg-[#F68220] shrink-0" />
                      <span className="font-semibold text-sm text-[#0D2842]">{gate.name}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onSetEditingGate(gate.id, gate.name)}
                        className="h-7 w-7 p-0 text-[#4A5B70] hover:text-[#0A6A90] hover:bg-[#E8EEF4] transition-colors"
                        title="Edit Gate"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onDeleteGate(gate.id, gate.name)}
                        className="h-7 w-7 p-0 text-[#4A5B70] hover:text-[#B4500A] hover:bg-[#FFF4EB] transition-colors"
                        title="Delete Gate"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
