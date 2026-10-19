import { Skeleton } from "@/components/ui/skeleton";

const COUNTS = [4, 3, 3, 2, 3];

/** Same geometry as the real board, so nothing shifts when data arrives. */
export function BoardSkeleton() {
  return (
    <div className="flex min-h-0 flex-1 flex-col" aria-busy="true">
      <header className="flex h-11 shrink-0 items-center border-b pl-4">
        <Skeleton className="h-4 w-24" />
      </header>
      <div className="grid min-h-0 flex-1 auto-cols-[minmax(14.5rem,1fr)] grid-flow-col gap-px overflow-hidden bg-border">
        {COUNTS.map((count, column) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static placeholder
          <div key={column} className="bg-background">
            <div className="flex h-9 items-center gap-2 border-b px-3">
              <Skeleton className="size-3.5" />
              <Skeleton className="h-3 w-20" />
            </div>
            {Array.from({ length: count }, (_, row) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: static placeholder
              <div key={row} className="space-y-2 border-b px-3 py-2.5">
                <div className="flex justify-between">
                  <Skeleton className="h-3 w-12" />
                  <Skeleton className="size-5" />
                </div>
                <Skeleton className="h-3.5 w-11/12" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
