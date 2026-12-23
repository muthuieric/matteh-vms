"use client";

import { useState } from "react";
import { authedFetch } from "@/lib/client-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/PageHeader";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { useToast } from "@/components/ui/toast";
import {
  ShieldCheck,
  Loader2,
  Camera,
  CheckCircle2,
  AlertCircle,
  Users,
  Briefcase,
  Car,
  Plus,
  Trash2,
  ListPlus,
} from "lucide-react";

type CustomField = {
  id: string;
  label: string;
  active: boolean;
};

type ToggleRule = "require_photo" | "ask_host" | "ask_purpose" | "ask_vehicle";
type Rules = Record<ToggleRule, boolean> & { custom_fields: CustomField[] };

export default function BuildingRulesPage() {
  const { toast } = useToast();
  const { company, refresh } = useCompanyProfile();

  // What this page has just changed, shown before the profile is reloaded.
  const [edits, setEdits] = useState<Partial<Rules>>({});
  const rule = (name: ToggleRule) => edits[name] ?? company?.[name] ?? false;
  const customFields = edits.custom_fields ?? company?.custom_fields ?? [];
  const [newFieldName, setNewFieldName] = useState("");

  const [updatingRules, setUpdatingRules] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const saveRules = async (changes: Partial<Rules>, savedText: string) => {
    setEdits(changes);
    setUpdatingRules(true);
    setMessage(null);
    try {
      const response = await authedFetch("/api/companies/rules", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "The rules were not saved.");
      await refresh();
      setMessage({ type: "success", text: savedText });
      toast({ type: "success", title: "Saved", description: savedText });
      setTimeout(() => setMessage(null), 3000);
    } catch (err) {
      const text = err instanceof Error ? err.message : "The rules were not saved.";
      setMessage({ type: "error", text });
      toast({ type: "error", title: "Update failed", description: text });
    } finally {
      setEdits({});
      setUpdatingRules(false);
    }
  };

  const saveCustomFields = (custom_fields: CustomField[]) =>
    saveRules({ custom_fields }, "Custom fields updated!");

  const handleAddCustomField = async () => {
    if (!newFieldName.trim()) return;

    const newField: CustomField = {
      id: Date.now().toString(),
      label: newFieldName.trim(),
      active: true,
    };

    const updatedFields = [...customFields, newField];
    setNewFieldName("");
    await saveCustomFields(updatedFields);
  };

  const handleToggleCustomField = async (id: string, active: boolean) => {
    const updatedFields = customFields.map((field) =>
      field.id === id ? { ...field, active } : field
    );
    await saveCustomFields(updatedFields);
  };

  const handleDeleteCustomField = async (id: string) => {
    const updatedFields = customFields.filter((field) => field.id !== id);
    await saveCustomFields(updatedFields);
  };

  const standardRules = [
    {
      id: "host-toggle",
      field: "ask_host" as const,
      label: "Host Name",
      description: "Ask visitors who they are here to see.",
      Icon: Users,
    },
    {
      id: "purpose-toggle",
      field: "ask_purpose" as const,
      label: "Purpose of Visit",
      description: "Log the reason for the visitor's entry.",
      Icon: Briefcase,
    },
    {
      id: "vehicle-toggle",
      field: "ask_vehicle" as const,
      label: "Vehicle Reg",
      description: "Log the license plate if driving.",
      Icon: Car,
    },
    {
      id: "photo-toggle",
      field: "require_photo" as const,
      label: "Require Photo",
      description: "Guards must capture a selfie before entry.",
      Icon: Camera,
    },
  ];

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] pb-16 overflow-x-hidden">
      <PageHeader
        sectionLabel="BUILDING RULES"
        title="Building Rules & Forms"
        description="Customize the details and fields visitors provide during gate check-in."
        actions={updatingRules && (
          <div className="inline-flex items-center text-xs font-semibold text-white bg-[#102A47] px-3.5 py-2.5 rounded-lg border border-[#0A7BA7]/40 self-start sm:self-auto shrink-0">
            <Loader2 className="w-4 h-4 mr-2 animate-spin text-[#F68220]" /> Saving changes...
          </div>
        )}
      />

  <main className="max-w-5xl mx-auto px-6 sm:px-8 py-8 space-y-6 md:space-y-8">
        {message && !updatingRules && (
          <div
            className={`p-4 rounded-[12px] text-sm font-medium border flex items-start gap-3 ${
              message.type === "success"
                ? "bg-[#E8EEF4] text-[#0D2842] border-[#0A6A90]/30"
                : "bg-[#FFF4EB] text-[#B4500A] border-[#F68220]/35"
            }`}
          >
            {message.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 shrink-0 text-[#0A6A90] mt-0.5" />
            ) : (
              <AlertCircle className="w-5 h-5 shrink-0 text-[#B4500A] mt-0.5" />
            )}
            <div>
              <p className="m-0 font-bold text-[#0D2842]">
                {message.type === "success" ? "Saved" : "Action Failed"}
              </p>
              <p className="m-0 mt-0.5 text-xs text-[#4A5B70]">{message.text}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          {/* STANDARD RULES */}
          <div className="bg-[#FFFFFF] border border-[#DCE2EA] rounded-[12px] overflow-hidden">
            <div className="p-6 border-b border-[#DCE2EA]">
              <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
                DEFAULT PROMPTS
              </p>
              <h2 className="m-0 mt-1 text-lg font-bold text-[#0D2842] flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#0A6A90]" /> Standard Questions
              </h2>
              <p className="m-0 mt-1 text-xs text-[#4A5B70]">
                Built-in gate fields you can enable or disable anytime.
              </p>
            </div>

            <div className="p-6 space-y-3.5">
              {standardRules.map(({ id, field, label, description, Icon }) => (
                <div
                  key={id}
                  className="flex items-center justify-between p-4 bg-[#F8FAFC] rounded-xl border border-[#DCE2EA] transition-colors"
                >
                  <div className="space-y-1 pr-4">
                    <Label
                      htmlFor={id}
                      className="text-sm font-bold flex items-center gap-2 cursor-pointer text-[#0D2842]"
                    >
                      <Icon className="w-4 h-4 text-[#0A6A90]" /> {label}
                    </Label>
                    <p className="m-0 text-xs text-[#4A5B70] leading-relaxed">{description}</p>
                  </div>

                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      id={id}
                      type="checkbox"
                      className="sr-only peer"
                      checked={rule(field)}
                      onChange={(e) => void saveRules({ [field]: e.target.checked }, "Rules auto-saved successfully!")}
                      disabled={updatingRules}
                    />
                    <div className="w-11 h-6 bg-[#C3CCD8] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-[#DCE2EA] after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0A6A90]" />
                  </label>
                </div>
              ))}
            </div>
          </div>

          {/* CUSTOM FORM BUILDER */}
          <div className="bg-[#FFFFFF] border border-[#DCE2EA] rounded-[12px] overflow-hidden">
            <div className="p-6 border-b border-[#DCE2EA]">
              <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#B4500A] uppercase">
                EXTRA FIELDS
              </p>
              <h2 className="m-0 mt-1 text-lg font-bold text-[#0D2842] flex items-center gap-2">
                <ListPlus className="h-5 w-5 text-[#F68220]" /> Custom Form Builder
              </h2>
              <p className="m-0 mt-1 text-xs text-[#4A5B70]">
                Add building-specific inputs such as &ldquo;Laptop Serial No&rdquo; or &ldquo;Access Tag&rdquo;.
              </p>
            </div>

            <div className="p-6 space-y-5">
              <div className="flex gap-2.5">
                <Input
                  value={newFieldName}
                  onChange={(e) => setNewFieldName(e.target.value)}
                  placeholder="Enter new field name..."
                  className="flex-1 h-11 rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
                  onKeyDown={(e) => e.key === "Enter" && handleAddCustomField()}
                />
                <button
                  type="button"
                  onClick={handleAddCustomField}
                  disabled={!newFieldName.trim() || updatingRules}
                  className="inline-flex items-center justify-center h-[44px] px-4 rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-xs font-semibold border-0 border-b-4 border-b-[#F68220] transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <Plus className="w-4 h-4 mr-1.5 text-[#F68220]" /> Add Field
                </button>
              </div>

              <div className="space-y-3">
                {customFields.length === 0 ? (
                  <div className="text-center p-8 border border-dashed border-[#C3CCD8] rounded-xl bg-[#F8FAFC] text-[#4A5B70] text-sm">
                    No custom fields created yet.
                  </div>
                ) : (
                  customFields.map((field) => (
                    <div
                      key={field.id}
                      className="flex items-center justify-between p-4 bg-[#F8FAFC] rounded-xl border border-[#DCE2EA]"
                    >
                      <div className="flex items-center gap-2.5 pr-3">
                        <span className="w-2 h-2 rounded-xs bg-[#F68220] shrink-0" />
                        <span className="font-semibold text-sm text-[#0D2842]">{field.label}</span>
                      </div>

                      <div className="flex items-center gap-3">
                        <label className="relative inline-flex items-center cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={field.active}
                            onChange={(e) => handleToggleCustomField(field.id, e.target.checked)}
                            disabled={updatingRules}
                          />
                          <div className="w-11 h-6 bg-[#C3CCD8] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-[#DCE2EA] after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#F68220]" />
                        </label>

                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-[#4A5B70] hover:bg-[#FFF4EB] hover:text-[#B4500A]"
                          onClick={() => handleDeleteCustomField(field.id)}
                          disabled={updatingRules}
                          title="Delete field"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}