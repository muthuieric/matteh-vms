"use client";

import Image from "next/image";
import { X } from "lucide-react";

interface EnlargedPhotoProps {
  photoUrl: string | null;
  onClose: () => void;
}

export function EnlargedPhoto({ photoUrl, onClose }: EnlargedPhotoProps) {
  if (!photoUrl) return null;

  return (
    <div
      className="fixed inset-0 bg-[#0D2842]/95 z-[80] flex flex-col items-center justify-center p-4 cursor-pointer backdrop-blur-xs"
      onClick={onClose}
    >
      <div className="relative max-w-2xl w-full flex flex-col items-center">
        <button
          type="button"
          className="absolute -top-12 right-0 text-white/80 hover:text-[#F68220] transition-colors p-2 cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
        >
          <X size={32} />
        </button>
        <Image
          src={photoUrl}
          alt="Enlarged security photo"
          width={1000}
          height={1000}
          className="w-full h-auto rounded-xl shadow-2xl border-2 border-[#F68220] object-contain max-h-[85vh]"
          onClick={(e) => e.stopPropagation()}
          unoptimized
        />
      </div>
    </div>
  );
}
