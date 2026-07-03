import { useParams, useLocation } from "wouter";
import { useGetAuction, usePlaceBid, getGetAuctionQueryKey, useListBids, getListBidsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Countdown } from "@/components/countdown";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { isAuthenticated, getUser } from "@/lib/auth";
import { useEffect, useState, useRef } from "react";
import { formatDistanceToNow } from "date-fns";
import { io, Socket } from "socket.io-client";

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    active: "bg-green-600 text-white",
    upcoming: "bg-yellow-500 text-black",
    closed: "bg-zinc-600 text-white",
    cancelled: "bg-red-700 text-white",
  };
  return (
    <span className={`px-3 py-1 text-xs font-black uppercase tracking-widest ${colors[status] ?? "bg-zinc-500 text-white"}`}>
      {status}
    </span>
  );
}

export function AuctionDetail() {
  const params = useParams<{ id: string }>();
  const id = parseInt(params.id ?? "0");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [bidAmount, setBidAmount] = useState("");
  const [liveBids, setLiveBids] = useState<Array<{ id: number; bidderId: number; bidderName: string | null; amount: number; createdAt: string | Date }>>([]);
  const [livePrice, setLivePrice] = useState<number | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const currentUser = getUser();

  const { data: auction, isLoading } = useGetAuction(id, {
    query: { enabled: !!id, queryKey: getGetAuctionQueryKey(id) },
  });

  const placeBidMutation = usePlaceBid();

  useEffect(() => {
    if (!id) return;
    const socket = io(window.location.origin, {
      path: "/api/socket.io",
      transports: ["websocket", "polling"],
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      socket.emit("join:auction", id);
    });

    socket.on("bid:new", (bid: { id: number; auctionId: number; bidderId: number; bidderName: string | null; amount: number; createdAt: string }) => {
      setLiveBids((prev) => [bid, ...prev.slice(0, 19)]);
      setLivePrice(bid.amount);
      queryClient.invalidateQueries({ queryKey: getGetAuctionQueryKey(id) });
    });

    return () => {
      socket.emit("leave:auction", id);
      socket.disconnect();
    };
  }, [id, queryClient]);

  const handlePlaceBid = () => {
    if (!isAuthenticated()) {
      setLocation("/login");
      return;
    }
    const amount = parseFloat(bidAmount);
    if (isNaN(amount) || amount <= 0) {
      toast({ title: "Invalid amount", variant: "destructive" });
      return;
    }
    placeBidMutation.mutate({ auctionId: id, data: { amount } }, {
      onSuccess: () => {
        toast({ title: `Bid of $${amount.toFixed(2)} placed!` });
        setBidAmount("");
        queryClient.invalidateQueries({ queryKey: getGetAuctionQueryKey(id) });
        queryClient.invalidateQueries({ queryKey: getListBidsQueryKey(id) });
      },
      onError: (err) => {
        toast({ title: "Bid failed", description: err.message, variant: "destructive" });
      },
    });
  };

  if (isLoading) {
    return (
      <div className="space-y-8 animate-pulse">
        <Skeleton className="h-12 w-96" />
        <div className="grid lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-4">
            <Skeleton className="h-80 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
          <div className="space-y-4">
            <Skeleton className="h-48 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (!auction) {
    return (
      <div className="text-center py-32">
        <h2 className="text-3xl font-black uppercase">Auction not found</h2>
      </div>
    );
  }

  const currentPrice = livePrice ?? auction.currentPrice;
  const minBid = currentPrice + 1;
  const allBids = [...liveBids, ...(auction.bids ?? [])].filter((b, i, arr) => arr.findIndex((x) => x.id === b.id) === i);
  const canBid = auction.status === "active" && isAuthenticated() && currentUser?.role === "buyer";

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-4">
        <StatusBadge status={auction.status} />
        <h1 className="text-3xl font-black uppercase tracking-tighter">{auction.bike?.title}</h1>
      </div>

      <div className="grid lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          {auction.bike?.imageUrl && (
            <div className="aspect-video overflow-hidden border bg-zinc-900">
              <img src={auction.bike.imageUrl} alt={auction.bike.title} className="object-cover w-full h-full" />
            </div>
          )}

          <div className="border bg-card p-6 space-y-4">
            <h2 className="text-xl font-black uppercase">Bike Details</h2>
            <Separator />
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
              <div>
                <p className="text-muted-foreground uppercase text-[10px] font-bold">Brand</p>
                <p className="font-bold">{auction.bike?.brand}</p>
              </div>
              <div>
                <p className="text-muted-foreground uppercase text-[10px] font-bold">Model</p>
                <p className="font-bold">{auction.bike?.model}</p>
              </div>
              <div>
                <p className="text-muted-foreground uppercase text-[10px] font-bold">Year</p>
                <p className="font-bold">{auction.bike?.year}</p>
              </div>
              <div>
                <p className="text-muted-foreground uppercase text-[10px] font-bold">Condition</p>
                <p className="font-bold capitalize">{auction.bike?.condition}</p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">{auction.bike?.description}</p>
          </div>

          <div className="border bg-card p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-xl font-black uppercase">Bid History</h2>
              <span className="text-xs text-muted-foreground font-mono">{allBids.length} bids</span>
            </div>
            <Separator />
            {allBids.length === 0 ? (
              <p className="text-center py-8 text-muted-foreground text-sm uppercase font-bold">No bids yet. Be the first!</p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {allBids.map((bid, i) => (
                  <div key={bid.id} className={`flex justify-between items-center p-3 text-sm ${i === 0 ? "bg-primary/10 border border-primary/30" : "border border-transparent hover:bg-muted/50"}`}>
                    <span className="font-bold">{bid.bidderName ?? "Anonymous"}</span>
                    <div className="flex items-center gap-4">
                      <span className="text-muted-foreground text-xs font-mono">
                        {formatDistanceToNow(new Date(bid.createdAt), { addSuffix: true })}
                      </span>
                      <span className={`font-black font-mono ${i === 0 ? "text-primary text-lg" : ""}`}>
                        ${typeof bid.amount === "number" ? bid.amount.toFixed(2) : bid.amount}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="border-2 border-primary bg-card p-6 space-y-4">
            <div>
              <p className="text-[10px] font-bold text-muted-foreground uppercase">Current Price</p>
              <p className="text-5xl font-black font-mono text-primary">${typeof currentPrice === "number" ? currentPrice.toFixed(2) : currentPrice}</p>
            </div>
            <Separator />
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-[10px] font-bold text-muted-foreground uppercase">Starting</p>
                <p className="font-mono font-bold">${typeof auction.startingPrice === "number" ? auction.startingPrice.toFixed(2) : auction.startingPrice}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-muted-foreground uppercase">Bids</p>
                <p className="font-mono font-bold">{auction.bidCount ?? allBids.length}</p>
              </div>
            </div>
            {auction.status === "active" && (
              <div>
                <p className="text-[10px] font-bold text-muted-foreground uppercase mb-1">Time Remaining</p>
                <div className="text-2xl font-black font-mono text-green-500">
                  <Countdown endTime={auction.endTime} />
                </div>
              </div>
            )}
            {auction.status === "closed" && auction.winnerName && (
              <div className="bg-primary/10 border border-primary/30 p-3">
                <p className="text-[10px] font-bold uppercase text-muted-foreground">Winner</p>
                <p className="font-black text-primary">{auction.winnerName}</p>
              </div>
            )}
          </div>

          {canBid && (
            <div className="border bg-card p-6 space-y-4">
              <h3 className="font-black uppercase">Place Your Bid</h3>
              <div>
                <p className="text-[10px] font-bold text-muted-foreground uppercase mb-2">Minimum bid: ${minBid.toFixed(2)}</p>
                <div className="flex border-2 border-primary">
                  <span className="flex items-center px-3 bg-primary text-primary-foreground font-black text-lg">$</span>
                  <input
                    type="number"
                    step="0.01"
                    min={minBid}
                    value={bidAmount}
                    onChange={(e) => setBidAmount(e.target.value)}
                    placeholder={minBid.toFixed(2)}
                    className="flex-1 p-3 bg-background font-mono font-bold text-lg outline-none"
                  />
                </div>
              </div>
              <Button
                onClick={handlePlaceBid}
                disabled={placeBidMutation.isPending}
                className="w-full h-12 rounded-none font-black uppercase tracking-widest text-base"
              >
                {placeBidMutation.isPending ? "Placing Bid..." : "Place Bid"}
              </Button>
              <p className="text-xs text-muted-foreground text-center">By placing a bid, you agree to purchase this item if you win.</p>
            </div>
          )}

          {!isAuthenticated() && auction.status === "active" && (
            <div className="border-2 border-dashed border-primary/50 p-6 text-center space-y-3">
              <p className="font-bold uppercase text-sm">Sign in to bid</p>
              <Button className="rounded-none font-black uppercase w-full" onClick={() => setLocation("/login")}>
                Login to Bid
              </Button>
            </div>
          )}

          {isAuthenticated() && currentUser?.role === "seller" && auction.status === "active" && (
            <div className="border p-4 bg-muted text-sm text-center text-muted-foreground">
              Sellers cannot bid on auctions.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
