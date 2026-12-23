"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Camera, UserCircle } from "lucide-react";
import { ActionButton } from "@/components/ui/action-button";
import type { FieldControlProps } from "@/components/ui/field";

/** Takes a photo with the device camera and shows it. */
export function PhotoPicker({
  control,
  facing,
  onPick,
}: {
  control: FieldControlProps;
  facing: "user" | "environment";
  onPick: (file: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview);
  }, [preview]);

  return (
    <div className="flex items-center gap-4">
      <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-[#C3CCD8] bg-white">
        {preview ? (
          <Image
            src={preview}
            alt="Photo taken for this visit"
            width={64}
            height={64}
            className="h-full w-full object-cover"
            unoptimized
          />
        ) : (
          <UserCircle className="h-8 w-8 text-[#4A5B70]" aria-hidden="true" />
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture={facing}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          setPreview(URL.createObjectURL(file));
          onPick(file);
        }}
      />
      <ActionButton
        {...control}
        tone="secondary"
        onClick={() => inputRef.current?.click()}
        className="flex-1"
      >
        <Camera aria-hidden="true" /> {preview ? "Take it again" : "Take photo"}
      </ActionButton>
    </div>
  );
}
