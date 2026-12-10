"use client";

import { ImagePlus, X } from "lucide-react";
import {
  type ClipboardEvent,
  type DragEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/i18n/use-t";
import { useAttachment, useUploadAttachment } from "@/lib/api/hooks";
import {
  ATTACHMENT_MAX_BYTES,
  ATTACHMENT_MAX_COUNT,
  ATTACHMENT_TYPES,
  type Attachment,
} from "@/lib/api/types";
import { cn } from "@/lib/utils";

const ACCEPT = ATTACHMENT_TYPES.join(",");

/** A blob shown through an object URL, freed when it changes or unmounts. */
function useObjectUrl(blob: Blob | undefined) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return;
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

/**
 * Splits files into images the API takes and messages for the rest, so a
 * wrong file is named at once instead of failing after the task exists.
 * `taken` is how many images the task already holds or is about to.
 */
export function useImageFiles() {
  const t = useT();
  const A = t.components.board.attachments;
  return (files: Iterable<File>, taken: number) => {
    const ok: File[] = [];
    const errors: string[] = [];
    for (const file of files) {
      if (!(ATTACHMENT_TYPES as readonly string[]).includes(file.type))
        errors.push(A.wrongType({ name: file.name || "?" }));
      else if (file.size > ATTACHMENT_MAX_BYTES)
        errors.push(A.tooBig({ name: file.name }));
      else if (taken + ok.length >= ATTACHMENT_MAX_COUNT)
        errors.push(A.tooMany({ name: file.name }));
      else ok.push(file);
    }
    return { ok, errors };
  };
}

let localKey = 0;
/** A key for an image that has no id yet; screenshots all share a name. */
export const nextLocalKey = () => ++localKey;

/** Spreadsheets and documents copy their text with a preview image. */
function isTextField(target: EventTarget) {
  return (
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLInputElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}

/**
 * Paste and drop handlers for a region, plus a hidden file input. Only files
 * are taken: pasting text into a field inside still works as usual, even when
 * the clipboard also holds an image of that text.
 */
export function useImageDrop(onFiles: (files: File[]) => void) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return {
    over,
    pick: () => input.current?.click(),
    region: {
      onPaste: (e: ClipboardEvent) => {
        const files = [...e.clipboardData.files];
        if (files.length === 0) return;
        if (e.clipboardData.getData("text/plain") && isTextField(e.target))
          return;
        e.preventDefault();
        onFiles(files);
      },
      onDragOver: (e: DragEvent) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setOver(true);
      },
      onDragLeave: (e: DragEvent) => {
        // leaving for a child is not leaving the region
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setOver(false);
      },
      onDrop: (e: DragEvent) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setOver(false);
        onFiles([...e.dataTransfer.files]);
      },
    },
    input: (
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        multiple
        hidden
        onChange={(e) => {
          onFiles([...(e.target.files ?? [])]);
          e.target.value = "";
        }}
      />
    ),
  };
}

const tile =
  "group/thumb relative h-16 w-24 shrink-0 overflow-hidden rounded-lg border bg-foreground/[0.03]";

function RemoveButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="bg-background/80 text-foreground absolute top-1 right-1 grid size-6 place-items-center rounded-md border backdrop-blur-sm"
    >
      <X className="size-3.5" />
    </button>
  );
}

/** A stored image: fetched with the session's token, opened full size in a new tab. */
export function AttachmentThumb({
  attachment,
  onRemove,
}: {
  attachment: Attachment;
  onRemove?: () => void;
}) {
  const t = useT();
  const A = t.components.board.attachments;
  const file = useAttachment(attachment.id);
  const url = useObjectUrl(file.data);
  return (
    <li className={tile}>
      {url ? (
        <a href={url} target="_blank" rel="noopener" title={attachment.name}>
          {/* biome-ignore lint/performance/noImgElement: a blob URL, which next/image cannot optimise */}
          <img
            src={url}
            alt={attachment.name}
            className="size-full object-cover"
          />
        </a>
      ) : file.isError ? (
        <span className="text-muted-foreground grid size-full place-items-center px-2 text-center text-[0.6875rem]">
          {A.unavailable}
        </span>
      ) : (
        <Skeleton className="size-full rounded-none" />
      )}
      {onRemove && (
        <RemoveButton
          label={A.remove({ name: attachment.name })}
          onClick={onRemove}
        />
      )}
    </li>
  );
}

/** An image still on this device: before the task exists, uploading, or failed. */
export function LocalThumb({
  file,
  state,
  onRemove,
  onRetry,
}: {
  file: File;
  state?: "uploading" | "failed";
  onRemove: () => void;
  onRetry?: () => void;
}) {
  const t = useT();
  const A = t.components.board.attachments;
  const url = useObjectUrl(file);
  return (
    <li className={cn(tile, state === "failed" && "border-destructive/50")}>
      {url && (
        // biome-ignore lint/performance/noImgElement: a local blob URL
        <img src={url} alt={file.name} className="size-full object-cover" />
      )}
      {state === "uploading" && (
        <span className="bg-background/60 absolute inset-0 grid place-items-center">
          <Spinner aria-label={A.uploading} />
        </span>
      )}
      {state === "failed" && (
        <span className="bg-background/85 absolute inset-0 flex flex-col items-center justify-center gap-0.5 text-[0.6875rem]">
          <span className="text-destructive-foreground">{A.failed}</span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="underline underline-offset-2"
            >
              {A.retry}
            </button>
          )}
        </span>
      )}
      {state !== "uploading" && (
        <RemoveButton
          label={A.remove({ name: file.name })}
          onClick={onRemove}
        />
      )}
    </li>
  );
}

/** The row of thumbnails with the add tile at its end. */
export function ThumbRow({
  children,
  onAdd,
  over,
  hint,
}: {
  children: ReactNode;
  onAdd?: () => void;
  over: boolean;
  hint: ReactNode;
}) {
  const t = useT();
  const A = t.components.board.attachments;
  return (
    <ul
      className={cn(
        "flex flex-wrap gap-2 rounded-xl transition-[background-color] duration-150",
        over && "bg-foreground/[0.06] outline-ring outline-2 outline-dashed",
      )}
    >
      {children}
      {onAdd && (
        <li>
          <button
            type="button"
            onClick={onAdd}
            className="text-muted-foreground hover:text-foreground hover:border-foreground/30 flex h-16 min-w-24 items-center justify-center gap-2 rounded-lg border border-dashed px-3 text-[0.75rem]"
          >
            <ImagePlus className="size-4" aria-hidden />
            <span className="sr-only">{A.add}</span>
            <span aria-hidden>{hint}</span>
          </button>
        </li>
      )}
    </ul>
  );
}

type Pending = {
  key: number;
  /** The task it goes to; the panel stays mounted when the open task changes */
  taskId: string;
  file: File;
  state: "uploading" | "failed";
};

/**
 * Images for a task that exists: uploads at once, keeps failures on screen
 * with a retry. Spread `region` on the element that should take paste and drop.
 * `stored` is how many images the task already has.
 */
export function useTaskImages(taskId: string, stored: number) {
  const upload = useUploadAttachment();
  const check = useImageFiles();
  // every task's uploads, so one still running for the task just left keeps
  // its own id and shows up again on return
  const [pending, setPending] = useState<Pending[]>([]);
  const [rejected, setRejected] = useState({ taskId, errors: [] as string[] });
  const mine = pending.filter((p) => p.taskId === taskId);

  const send = (item: Pending) => {
    setPending((list) => [
      ...list.filter((p) => p.key !== item.key),
      { ...item, state: "uploading" },
    ]);
    // mutateAsync, not mutate's callbacks: those fire only for the latest
    // call, and a paste of several images would leave all but one spinning
    upload.mutateAsync({ taskId: item.taskId, file: item.file }).then(
      () => setPending((list) => list.filter((p) => p.key !== item.key)),
      () =>
        setPending((list) =>
          list.map((p) => (p.key === item.key ? { ...p, state: "failed" } : p)),
        ),
    );
  };

  const drop = useImageDrop((files) => {
    const { ok, errors } = check(files, stored + mine.length);
    setRejected({ taskId, errors });
    for (const file of ok)
      send({ key: nextLocalKey(), taskId, file, state: "uploading" });
  });

  return {
    ...drop,
    pending: mine,
    rejected: rejected.taskId === taskId ? rejected.errors : [],
    retry: send,
    dismiss: (key: number) =>
      setPending((list) => list.filter((p) => p.key !== key)),
  };
}
