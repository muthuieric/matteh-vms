"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { CheckCircle2, UserCircle, XCircle } from "lucide-react";
import { ActionButton } from "@/components/ui/action-button";
import { controlClass } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { LoadingState } from "@/components/ui/states";
import { authedFetch } from "@/lib/client-api";
import { userMessage } from "@/lib/user-message";
import { readPassToken } from "@/lib/visitors/pass-link";
import type { GateVisitor } from "@/lib/visitors/types";

const SCAN_EVERY_MS = 120;
const MAX_FRAME_WIDTH = 960;

type Result = { ok: true; visitor: GateVisitor } | { ok: false; message: string };

/** Reads the camera until a visitor pass is seen. */
function PassCamera({ onToken }: { onToken: (token: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const start = async () => {
      const [{ default: jsQR }, camera] = await Promise.all([
        import("jsqr"),
        navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 1280 } },
        }),
      ]);
      stream = camera;
      const video = videoRef.current;
      if (!active || !video) {
        camera.getTracks().forEach((track) => track.stop());
        return;
      }
      video.srcObject = camera;
      await video.play();

      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("No canvas");
      const scan = () => {
        if (!active) return;
        if (video.videoWidth > 0) {
          const scale = Math.min(1, MAX_FRAME_WIDTH / video.videoWidth);
          canvas.width = Math.round(video.videoWidth * scale);
          canvas.height = Math.round(video.videoHeight * scale);
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          const frame = context.getImageData(0, 0, canvas.width, canvas.height);
          const found = jsQR(frame.data, frame.width, frame.height, {
            inversionAttempts: "dontInvert",
          });
          const token = found ? readPassToken(found.data) : null;
          if (token) {
            onToken(token);
            return;
          }
        }
        timer = setTimeout(scan, SCAN_EVERY_MS);
      };
      scan();
    };

    start().catch(() => {
      stream?.getTracks().forEach((track) => track.stop());
      if (active) {
        setProblem("The camera is not available. Allow it in the browser settings, or use a handheld scanner below.");
      }
    });
    return () => {
      active = false;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [onToken]);

  return problem ? (
    <p role="alert" className="m-0 rounded-lg bg-[#FFF4EB] p-4 text-sm font-medium text-[#B4500A]">
      {problem}
    </p>
  ) : (
    <video
      ref={videoRef}
      muted
      playsInline
      aria-label="Camera view"
      className="aspect-square w-full rounded-xl bg-[#0D2842] object-cover"
    />
  );
}

function ScanResult({ result, onNext }: { result: Result; onNext: () => void }) {
  return (
    <div role="status" className="space-y-4 text-center">
      {result.ok ? (
        <>
          <p className="m-0 flex items-center justify-center gap-2 text-lg font-bold text-[#0A6A90]">
            <CheckCircle2 className="h-6 w-6" /> Checked in
          </p>
          {result.visitor.photo_url ? (
            <Image
              src={result.visitor.photo_url}
              alt={`${result.visitor.name}'s photo`}
              width={144}
              height={144}
              className="mx-auto h-36 w-36 rounded-xl border border-[#C3CCD8] object-cover"
              unoptimized
            />
          ) : (
            <UserCircle className="mx-auto h-16 w-16 text-[#C3CCD8]" />
          )}
          <div>
            <p className="m-0 text-xl font-bold text-[#0D2842]">{result.visitor.name}</p>
            {result.visitor.host_name && (
              <p className="m-0 mt-1 text-sm text-[#4A5B70]">Visiting {result.visitor.host_name}</p>
            )}
            {result.visitor.purpose && (
              <p className="m-0 mt-1 text-sm text-[#4A5B70]">{result.visitor.purpose}</p>
            )}
          </div>
        </>
      ) : (
        <>
          <p className="m-0 flex items-center justify-center gap-2 text-lg font-bold text-[#B4500A]">
            <XCircle className="h-6 w-6" /> Not checked in
          </p>
          <p className="m-0 text-sm font-medium text-[#26384D]">{result.message}</p>
        </>
      )}
      <ActionButton size="lg" autoFocus onClick={onNext} className="w-full">
        Scan next pass
      </ActionButton>
    </div>
  );
}

/** Mount it only while open, so that the camera is off otherwise. */
export function ScanPassModal({
  onClose,
  onCheckedIn,
}: {
  onClose: () => void;
  onCheckedIn: () => void;
}) {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [typed, setTyped] = useState("");

  const checkIn = useCallback(
    async (token: string) => {
      setChecking(true);
      try {
        const response = await authedFetch("/api/visitors/scan-pass", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error || "The pass could not be checked.");
        setResult({ ok: true, visitor: body.visitor });
        onCheckedIn();
      } catch (error) {
        setResult({
          ok: false,
          message: userMessage(error, "The pass could not be checked. Scan it again."),
        });
      } finally {
        setChecking(false);
      }
    },
    [onCheckedIn]
  );

  const submitTyped = (event: React.FormEvent) => {
    event.preventDefault();
    const token = readPassToken(typed);
    setTyped("");
    if (token) void checkIn(token);
    else setResult({ ok: false, message: "This is not a visitor pass." });
  };

  return (
    <Modal title="Scan visitor pass" onClose={onClose} size="sm" closeOnBackdrop={false}>
      {result ? (
        <ScanResult result={result} onNext={() => setResult(null)} />
      ) : checking ? (
        <LoadingState label="Checking the pass..." />
      ) : (
        <div className="space-y-4">
          <PassCamera onToken={checkIn} />
          <form onSubmit={submitTyped}>
            <label
              htmlFor="pass-scanner"
              className="mb-1.5 block text-sm font-medium text-[#0D2842]"
            >
              Handheld scanner: tap here, then scan
            </label>
            <input
              id="pass-scanner"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoComplete="off"
              autoFocus
              // A scanner types by itself; without this a tablet covers the camera with its keyboard.
              inputMode="none"
              className={controlClass}
            />
          </form>
        </div>
      )}
    </Modal>
  );
}
