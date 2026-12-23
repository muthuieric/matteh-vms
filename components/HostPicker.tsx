"use client";

import { useMemo, useRef, useState } from "react";
import { Check } from "lucide-react";
import { controlClass, type FieldControlProps } from "@/components/ui/field";
import { cn } from "@/lib/utils";

export type HostOption = { id: string; name: string; department_id: string };
export type DepartmentOption = { id: string; name: string };

interface HostPickerProps extends FieldControlProps {
  departments: DepartmentOption[];
  hosts: HostOption[];
  value: string;
  onChange: (hostId: string) => void;
}

/** Type to search, then choose with a tap or with the arrow keys and Enter. */
export function HostPicker({ departments, hosts, value, onChange, ...control }: HostPickerProps) {
  const [query, setQuery] = useState(() => hosts.find((host) => host.id === value)?.name ?? "");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = `${control.id}-list`;

  const groups = useMemo(() => {
    // With someone chosen the whole list is offered again, so that a wrong tap is easy to correct.
    const search = value ? "" : query.trim().toLowerCase();
    let index = 0;
    return departments
      .map((department) => ({
        ...department,
        hosts: hosts
          .filter(
            (host) =>
              host.department_id === department.id && host.name.toLowerCase().includes(search)
          )
          .map((host) => ({ ...host, index: index++ })),
      }))
      .filter((department) => department.hosts.length > 0);
  }, [departments, hosts, query, value]);
  const options = groups.flatMap((group) => group.hosts);
  const optionId = (index: number) => `${listId}-${index}`;

  const choose = (host: HostOption) => {
    onChange(host.id);
    setQuery(host.name);
    setOpen(false);
    setActiveIndex(-1);
  };

  const moveTo = (index: number) => {
    setOpen(true);
    setActiveIndex(index);
    requestAnimationFrame(() =>
      document.getElementById(optionId(index))?.scrollIntoView({ block: "nearest" })
    );
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (options.length === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      const from = activeIndex < 0 && step < 0 ? 0 : activeIndex;
      moveTo((from + step + options.length) % options.length);
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      const target = options[activeIndex] ?? (options.length === 1 ? options[0] : undefined);
      if (target) choose(target);
    } else if (event.key === "Escape" && open) {
      setOpen(false);
    }
  };

  return (
    <div
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        setOpen(false);
        // Someone who typed the full name has chosen it.
        const typed = query.trim().toLowerCase();
        const matches = hosts.filter((host) => host.name.toLowerCase() === typed);
        if (!value && matches.length === 1) choose(matches[0]);
      }}
    >
      <div className="relative">
        <input
          {...control}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
          aria-required="true"
          autoComplete="off"
          placeholder="Type a name, then choose"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setActiveIndex(-1);
            onChange("");
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className={cn(controlClass, value && "pr-11")}
        />
        {value && (
          <Check
            className="pointer-events-none absolute right-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#0A6A90]"
            aria-hidden="true"
          />
        )}
      </div>

      <div
        ref={listRef}
        id={listId}
        role="listbox"
        aria-label="Hosts"
        hidden={!open}
        className="mt-1 max-h-60 overflow-y-auto rounded-lg border border-[#C3CCD8] bg-white shadow-lg"
      >
        {groups.map((group) => (
          <div key={group.id} role="group" aria-label={group.name}>
            <div
              aria-hidden="true"
              className="sticky top-0 border-b border-[#DCE2EA] bg-[#F1F4F8] px-3.5 py-1.5 text-xs font-semibold text-[#0A6A90]"
            >
              {group.name}
            </div>
            {group.hosts.map((host) => (
              <div
                key={host.id}
                id={optionId(host.index)}
                role="option"
                aria-selected={host.id === value}
                // Keeps focus in the text box, which owns the keyboard.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(host)}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center justify-between border-b border-[#DCE2EA]/60 px-3.5 py-2 text-sm font-medium text-[#0D2842] last:border-0 hover:bg-[#E6F4F9]",
                  host.index === activeIndex && "bg-[#E6F4F9]"
                )}
              >
                {host.name}
                {host.id === value && (
                  <Check className="h-4 w-4 text-[#0A6A90]" aria-hidden="true" />
                )}
              </div>
            ))}
          </div>
        ))}
        {options.length === 0 && (
          <div role="option" aria-selected="false" aria-disabled="true" className="p-4 text-sm text-[#4A5B70]">
            {hosts.length === 0
              ? "No hosts have been added for this building yet."
              : "Nobody by that name. Check the spelling."}
          </div>
        )}
      </div>
    </div>
  );
}
