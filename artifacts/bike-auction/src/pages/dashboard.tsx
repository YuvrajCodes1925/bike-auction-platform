import { useLocation, Link } from "wouter";
import { useGetMe, useListBikes, useListAuctions, getListBikesQueryKey, getListAuctionsQueryKey, getGetMeQueryKey } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { Countdown } from "@/components/countdown";
import { clearAuth } from "@/lib/auth";
import { formatDistanceToNow } from "date-fns";

export function Dashboard() {
  const [, setLocation] = useLocation();
  const { data: user, isLoading: userLoading } = useGetMe({ query: { retry: false, queryKey: getGetMeQueryKey() } });

  const sellerId = user?.role === "seller" ? user.id : undefined;
  const { data: myBikes } = useListBikes(sellerId ? { sellerId } : undefined, {
    query: { enabled: !!sellerId, queryKey: getListBikesQueryKey(sellerId ? { sellerId } : undefined) },
  });

  const { data: allAuctions } = useListAuctions(undefined, {
    query: { enabled: !!user, queryKey: getListAuctionsQueryKey() },
  });

  if (user?.role === "admin") {
    setLocation("/admin");
    return null;
  }

  const handleLogout = () => {
    clearAuth();
    setLocation("/login");
  };

  if (userLoading) {
    return (
      <div className="space-y-8 animate-pulse">
        <Skeleton className="h-12 w-64" />
        <div className="grid md:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-24 w-full" />)}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!user) {
    setLocation("/login");
    return null;
  }

  if (user.role === "seller") {
    const myAuctions = allAuctions?.filter((a) => myBikes?.some((b) => b.id === a.bikeId)) ?? [];
    const activeAuctions = myAuctions.filter((a) => a.status === "active");
    const earnings = myAuctions.filter((a) => a.status === "closed").reduce((sum, a) => sum + (typeof a.currentPrice === "number" ? a.currentPrice : parseFloat(String(a.currentPrice))), 0);

    return (
      <div className="space-y-8">
        <div className="flex justify-between items-start border-b-2 border-primary pb-4">
          <div>
            <h1 className="text-4xl font-black uppercase tracking-tighter">Seller Dashboard</h1>
            <p className="text-muted-foreground">Welcome back, <span className="font-bold text-foreground">{user.name}</span></p>
          </div>
          <div className="flex gap-3">
            <Button asChild className="rounded-none font-bold uppercase">
              <Link href="/sell">List a Bike</Link>
            </Button>
            <Button variant="outline" onClick={handleLogout} className="rounded-none font-bold uppercase">
              Logout
            </Button>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          <div className="border bg-card p-5">
            <p className="text-[10px] font-black uppercase text-muted-foreground mb-1">Total Bikes</p>
            <p className="text-4xl font-black font-mono">{myBikes?.length ?? 0}</p>
          </div>
          <div className="border bg-card p-5">
            <p className="text-[10px] font-black uppercase text-muted-foreground mb-1">Active Auctions</p>
            <p className="text-4xl font-black font-mono text-green-500">{activeAuctions.length}</p>
          </div>
          <div className="border bg-card p-5">
            <p className="text-[10px] font-black uppercase text-muted-foreground mb-1">Total Earnings</p>
            <p className="text-4xl font-black font-mono text-primary">${earnings.toFixed(2)}</p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-2xl font-black uppercase">My Bikes</h2>
            <Button variant="outline" asChild className="rounded-none font-bold uppercase text-xs">
              <Link href="/sell">+ Add Bike</Link>
            </Button>
          </div>
          {myBikes?.length === 0 ? (
            <div className="border p-12 text-center">
              <p className="text-muted-foreground uppercase font-bold">No bikes listed yet.</p>
              <Button className="mt-4 rounded-none font-black uppercase" asChild>
                <Link href="/sell">List Your First Bike</Link>
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              {myBikes?.map((bike) => {
                const auction = myAuctions.find((a) => a.bikeId === bike.id);
                return (
                  <div key={bike.id} className="border bg-card p-4 flex justify-between items-center gap-4">
                    <div className="flex items-center gap-4">
                      {bike.imageUrl && (
                        <img src={bike.imageUrl} alt={bike.title} className="w-16 h-12 object-cover border" />
                      )}
                      <div>
                        <p className="font-bold uppercase">{bike.title}</p>
                        <p className="text-xs text-muted-foreground font-mono">{bike.brand} · {bike.year} · {bike.condition}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className={`px-2 py-0.5 text-[10px] font-black uppercase ${bike.status === "available" ? "bg-zinc-200 text-zinc-900" : bike.status === "in_auction" ? "bg-primary text-white" : "bg-zinc-900 text-white"}`}>
                        {bike.status.replace("_", " ")}
                      </span>
                      {auction && (
                        <Link href={`/auctions/${auction.id}`} className="text-xs font-bold text-primary hover:underline uppercase">
                          View Auction
                        </Link>
                      )}
                      {!auction && bike.status === "available" && (
                        <Link href="/sell" className="text-xs font-bold text-muted-foreground hover:text-primary uppercase">
                          Start Auction
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {myAuctions.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-2xl font-black uppercase">My Auctions</h2>
            <div className="space-y-2">
              {myAuctions.map((auction) => (
                <div key={auction.id} className="border bg-card p-4 flex justify-between items-center">
                  <div>
                    <p className="font-bold">{auction.bike?.title}</p>
                    <p className="text-xs text-muted-foreground font-mono">{auction.bidCount} bids</p>
                  </div>
                  <div className="flex items-center gap-6">
                    <div className="text-right">
                      <p className="text-[10px] uppercase text-muted-foreground font-bold">Current</p>
                      <p className="font-black font-mono text-primary">${typeof auction.currentPrice === "number" ? auction.currentPrice.toFixed(2) : auction.currentPrice}</p>
                    </div>
                    {auction.status === "active" && (
                      <div className="text-right">
                        <p className="text-[10px] uppercase text-muted-foreground font-bold">Ends in</p>
                        <div className="font-black font-mono text-green-500 text-sm"><Countdown endTime={auction.endTime} /></div>
                      </div>
                    )}
                    <span className={`px-2 py-0.5 text-[10px] font-black uppercase ${auction.status === "active" ? "bg-green-600 text-white" : auction.status === "upcoming" ? "bg-yellow-500 text-black" : "bg-zinc-600 text-white"}`}>
                      {auction.status}
                    </span>
                    <Link href={`/auctions/${auction.id}`} className="text-xs font-bold text-primary hover:underline">
                      View
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Buyer dashboard
  const myBids = allAuctions?.filter((a) => (a.bidCount ?? 0) > 0) ?? [];

  return (
    <div className="space-y-8">
      <div className="flex justify-between items-start border-b-2 border-primary pb-4">
        <div>
          <h1 className="text-4xl font-black uppercase tracking-tighter">Buyer Dashboard</h1>
          <p className="text-muted-foreground">Welcome back, <span className="font-bold text-foreground">{user.name}</span></p>
        </div>
        <div className="flex gap-3">
          <Button asChild variant="outline" className="rounded-none font-bold uppercase">
            <Link href="/auctions">Browse Auctions</Link>
          </Button>
          <Button variant="outline" onClick={handleLogout} className="rounded-none font-bold uppercase">
            Logout
          </Button>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <div className="border bg-card p-5">
          <p className="text-[10px] font-black uppercase text-muted-foreground mb-1">Auctions Watched</p>
          <p className="text-4xl font-black font-mono">{myBids.length}</p>
        </div>
        <div className="border bg-card p-5">
          <p className="text-[10px] font-black uppercase text-muted-foreground mb-1">Live Now</p>
          <p className="text-4xl font-black font-mono text-green-500">
            {allAuctions?.filter((a) => a.status === "active").length ?? 0}
          </p>
        </div>
        <div className="border bg-card p-5">
          <p className="text-[10px] font-black uppercase text-muted-foreground mb-1">Account Role</p>
          <p className="text-4xl font-black font-mono uppercase">{user.role}</p>
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="text-2xl font-black uppercase">Live Auctions</h2>
        {allAuctions?.filter((a) => a.status === "active").length === 0 ? (
          <div className="border p-12 text-center">
            <p className="text-muted-foreground uppercase font-bold">No active auctions right now.</p>
            <Button className="mt-4 rounded-none font-black uppercase" asChild>
              <Link href="/auctions">Browse All Auctions</Link>
            </Button>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {allAuctions?.filter((a) => a.status === "active").map((auction) => (
              <div key={auction.id} className="border bg-card hover:border-primary transition-colors flex flex-col">
                {auction.bike?.imageUrl && (
                  <img src={auction.bike.imageUrl} alt={auction.bike.title} className="aspect-video object-cover" />
                )}
                <div className="p-4 flex-1 flex flex-col">
                  <p className="font-bold uppercase text-sm">{auction.bike?.title}</p>
                  <div className="flex justify-between mt-auto pt-3">
                    <div>
                      <p className="text-[10px] text-muted-foreground uppercase">Current</p>
                      <p className="font-black text-primary font-mono">${typeof auction.currentPrice === "number" ? auction.currentPrice.toFixed(2) : auction.currentPrice}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-muted-foreground uppercase">Ends in</p>
                      <div className="font-mono font-bold text-green-500 text-sm"><Countdown endTime={auction.endTime} /></div>
                    </div>
                  </div>
                  <Button size="sm" className="mt-3 rounded-none font-bold uppercase w-full" asChild>
                    <Link href={`/auctions/${auction.id}`}>Bid Now</Link>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
