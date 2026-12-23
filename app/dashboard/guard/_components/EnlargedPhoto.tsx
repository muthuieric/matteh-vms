"use client";

import Image from "next/image";
import { Modal } from "@/components/ui/modal";

export function EnlargedPhoto({
  photo,
  onClose,
}: {
  photo: { url: string; name: string };
  onClose: () => void;
}) {
  return (
    <Modal eyebrow="Visitor photo" title={photo.name} onClose={onClose} size="lg">
      <Image
        src={photo.url}
        alt={`Photo of ${photo.name}`}
        width={1000}
        height={1000}
        className="mx-auto h-auto max-h-[70dvh] w-full rounded-xl object-contain"
        unoptimized
      />
    </Modal>
  );
}
