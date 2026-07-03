import { useParams, Link } from "wouter";
import { useGetBike, useListAuctions, getGetBikeQueryKey } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Countdown } from "@/components/countdown";

export function BikeDetail() {
  const params = useParams<{ id: string }>();
  const id = parseInt(params.id ?? "0");

  const { data: bike, isLoading } = useGetBike(id, {
    query: { enabled: !!id, queryKey: getGetBikeQueryKey(id) },
  });

  const { data: auctions } = useListAuctions({ bikeId: id });
  const activeAuction = auctions?.find((a) => a.status === "active" || a.status === "upcoming");

  if (isLoading) {
    return (
      <div className="space-y-8 animate-pulse">
        <Skeleton className="h-12 w-96" />
        <div className="grid lg:grid-cols-2 gap-8">
          <Skeleton className="h-80 w-full" />
          <div className="space-y-4">
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-24 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (!bike) {
    return (
      <div className="text-center py-32">
        <h2 className="text-3xl font-black uppercase">Bike not found</h2>
      </div>
    );
  }

  const conditionColor: Record<string, string> = {
    new: "bg-green-600 text-white",
    excellent: "bg-blue-600 text-white",
    good: "bg-sky-500 text-white",
    fair: "bg-yellow-500 text-black",
    poor: "bg-red-600 text-white",
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-3">
        <Link href="/bikes" className="text-sm text-muted-foreground hover:text-primary font-bold uppercase">
          Bikes
        </Link>
        <span className="text-muted-foreground">/</span>
        <span className="text-sm font-bold uppercase">{bike.title}</span>
      </div>

      <div className="grid lg:grid-cols-2 gap-8">
        <div className="space-y-4">
          {bike.imageUrl ? (
            <div className="aspect-video overflow-hidden border bg-zinc-900">
              <img src={bike.imageUrl} alt={bike.title} className="object-cover w-full h-full" />
            </div>
          ) : (
            <div className="aspect-video border bg-zinc-900 flex items-center justify-center text-muted-foreground font-black uppercase text-4xl opacity-20">
              No Image
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <span className={`px-3 py-1 text-xs font-black uppercase tracking-widest ${conditionColor[bike.condition] ?? "bg-zinc-500 text-white"}`}>
                {bike.condition}
              </span>
              <span className={`px-3 py-1 text-xs font-black uppercase tracking-widest ${bike.status === "available" ? "bg-zinc-200 text-zinc-900" : bike.status === "in_auction" ? "bg-primary text-white" : "bg-zinc-900 text-white"}`}>
                {bike.status.replace("_", " ")}
              </span>
            </div>
            <h1 className="text-4xl font-black uppercase tracking-tighter">{bike.title}</h1>
            <p className="text-muted-foreground font-mono mt-1">{bike.brand} {bike.model} · {bike.year}</p>
          </div>

          <div className="border bg-card p-5">
            <h3 className="font-black uppercase text-sm mb-3 text-muted-foreground">Description</h3>
            <p className="text-sm leading-relaxed">{bike.description}</p>
          </div>

          {activeAuction ? (
            <div className="border-2 border-primary bg-card p-5 space-y-4">
              <p className="text-xs font-black uppercase text-muted-foreground">Active Auction</p>
              <div className="flex justify-between items-center">
                <div>
                  <p className="text-[10px] font-bold text-muted-foreground uppercase">Current Bid</p>
                  <p className="text-3xl font-black font-mono text-primary">${typeof activeAuction.currentPrice === "number" ? activeAuction.currentPrice.toFixed(2) : activeAuction.currentPrice}</p>
                </div>
                {activeAuction.status === "active" && (
                  <div className="text-right">
                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Time Left</p>
                    <div className="text-xl font-black font-mono text-green-500">
                      <Countdown endTime={activeAuction.endTime} />
                    </div>
                  </div>
                )}
              </div>
              <Button className="w-full rounded-none font-black uppercase" asChild>
                <Link href={`/auctions/${activeAuction.id}`}>
                  {activeAuction.status === "active" ? "Bid Now" : "View Auction"}
                </Link>
              </Button>
            </div>
          ) : bike.status === "available" ? (
            <div className="border-2 border-dashed border-zinc-300 dark:border-zinc-700 p-5 text-center">
              <p className="text-sm text-muted-foreground uppercase font-bold">Not currently in auction</p>
            </div>
          ) : null}

          {bike.sellerName && (
            <div className="text-sm text-muted-foreground">
              Listed by <span className="font-bold text-foreground">{bike.sellerName}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
