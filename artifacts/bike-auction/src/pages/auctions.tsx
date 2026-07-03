import { useListAuctions, getListAuctionsQueryKey } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Countdown } from "@/components/countdown";
import { Skeleton } from "@/components/ui/skeleton";
import { useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function Auctions() {
  const [status, setStatus] = useState<string>("active");
  const { data: auctions, isLoading } = useListAuctions({ status }, { query: { queryKey: getListAuctionsQueryKey({ status }) } });

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 border-b-2 border-primary pb-4">
        <div>
          <h1 className="text-4xl font-black uppercase tracking-tighter">Trading Floor</h1>
          <p className="text-muted-foreground">Live & upcoming bike auctions.</p>
        </div>
        
        <div className="flex items-center gap-4">
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-[180px] rounded-none border-2 font-bold uppercase text-xs">
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent className="rounded-none">
              <SelectItem value="active">Active Now</SelectItem>
              <SelectItem value="upcoming">Upcoming</SelectItem>
              <SelectItem value="closed">Closed</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {isLoading ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1,2,3,4,5,6].map(i => (
            <div key={i} className="border p-4 space-y-4">
              <Skeleton className="h-48 w-full" />
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          ))}
        </div>
      ) : auctions?.length === 0 ? (
        <div className="text-center py-24 border bg-card">
          <h3 className="text-2xl font-bold uppercase text-muted-foreground">No {status} auctions found</h3>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {auctions?.map(auction => (
            <div key={auction.id} className="group border bg-card hover:border-primary transition-colors flex flex-col">
              <div className="aspect-video bg-muted relative overflow-hidden">
                {auction.bike?.imageUrl ? (
                  <img src={auction.bike.imageUrl} alt={auction.bike.title} className="object-cover w-full h-full group-hover:scale-105 transition-transform" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-muted-foreground font-bold uppercase opacity-20 text-4xl">NO IMG</div>
                )}
                <div className="absolute top-2 right-2 bg-black text-white text-xs font-bold px-2 py-1 uppercase border border-white/20">
                  {auction.status}
                </div>
              </div>
              <div className="p-5 flex-1 flex flex-col">
                <h3 className="font-bold text-xl uppercase leading-tight line-clamp-1 mb-1">{auction.bike?.title}</h3>
                <p className="text-sm text-muted-foreground uppercase font-mono mb-4">{auction.bike?.brand} {auction.bike?.model}</p>
                
                <div className="mt-auto grid grid-cols-2 gap-4 border-t pt-4">
                  <div>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Current Bid</p>
                    <p className="text-2xl font-black font-mono text-primary">${auction.currentPrice}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Time Remaining</p>
                    {auction.status === "active" ? (
                      <div className="text-lg"><Countdown endTime={auction.endTime} /></div>
                    ) : (
                      <p className="font-mono font-bold text-lg">{auction.status === "upcoming" ? "Waiting..." : "Ended"}</p>
                    )}
                  </div>
                </div>
                
                <Button className="w-full mt-6 rounded-none font-bold uppercase tracking-widest" asChild>
                  <Link href={`/auctions/${auction.id}`}>
                    {auction.status === "active" ? "Join Auction" : "View Details"}
                  </Link>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
