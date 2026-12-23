import { Field } from "@/components/ui/field";

export const VISIT_CODE_LENGTH = 6;

/** The visit code box: digits only, so a pasted "849 205" also works. */
export function CodeField({
  id,
  label,
  hint,
  error,
  value,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string | null;
  value: string;
  onChange: (code: string) => void;
}) {
  return (
    <Field id={id} label={label} required hint={hint} error={error}>
      {(control) => (
        <input
          {...control}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          aria-required="true"
          placeholder="000000"
          value={value}
          onChange={(event) =>
            onChange(event.target.value.replace(/\D/g, "").slice(0, VISIT_CODE_LENGTH))
          }
          className="h-14 w-full rounded-lg border border-[#C3CCD8] bg-[#F8FAFC] text-center font-mono !text-2xl font-bold tracking-[0.3em] text-[#0D2842] placeholder:text-[#8A97A8] focus:bg-white aria-invalid:border-[#B4500A]"
        />
      )}
    </Field>
  );
}
