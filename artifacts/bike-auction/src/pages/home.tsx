import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { useListAuctions, getListAuctionsQueryKey, useListBikes, getListBikesQueryKey } from "@workspace/api-client-react";
import { Countdown } from "@/components/countdown";
import { Skeleton } from "@/components/ui/skeleton";

export function Home() {
  const { data: activeAuctions, isLoading: auctionsLoading } = useListAuctions(
    { status: "active" },
    { query: { queryKey: getListAuctionsQueryKey({ status: "active" }) } }
  );
  const { data: bikes, isLoading: bikesLoading } = useListBikes(
    undefined,
    { query: { queryKey: getListBikesQueryKey() } }
  );

  return (
    <div className="space-y-24 pb-12">
      <section className="py-24 md:py-32 flex flex-col items-center text-center space-y-8 bg-zinc-900 text-white -mx-4 md:-mx-8 px-4 md:px-8 border-b-4 border-primary">
        <h1 className="text-6xl md:text-8xl font-black tracking-tighter leading-none uppercase">
          Real Bikes.<br />
          <span className="text-primary">Real Stakes.</span>
        </h1>
        <p className="text-xl md:text-2xl text-zinc-400 max-w-2xl font-mono">
          The high-stakes trading floor for premium cycling gear. Live auctions. Verified sellers. Instant action.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 pt-8">
          <Button size="lg" className="rounded-none text-lg h-14 px-8 font-black uppercase" asChild>
            <Link href="/auctions">Enter the Floor</Link>
          </Button>
          <Button size="lg" variant="outline" className="rounded-none text-lg h-14 px-8 font-black uppercase bg-transparent text-white border-zinc-700 hover:bg-zinc-800 hover:text-white" asChild>
            <Link href="/register">Create Account</Link>
          </Button>
        </div>
      </section>

      <section className="space-y-8">
        <div className="flex justify-between items-end border-b-2 border-primary pb-4">
          <div className="flex items-center gap-3">
            <h2 className="text-3xl font-black tracking-tight uppercase">Live Now</h2>
            {!auctionsLoading && (
              <span className="flex items-center gap-1.5 bg-green-600/10 border border-green-600/30 px-2 py-0.5 text-xs font-black text-green-600 uppercase">
                <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></span>
                {activeAuctions?.length ?? 0} Active
              </span>
            )}
          </div>
          <Link href="/auctions" className="font-bold text-primary hover:underline text-sm uppercase tracking-wide">View All &rarr;</Link>
        </div>

        {auctionsLoading ? (
          <div className="grid md:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="border p-4 space-y-4">
                <Skeleton className="h-48 w-full" />
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            ))}
          </div>
        ) : activeAuctions?.length === 0 ? (
          <div className="border p-12 text-center">
            <p className="text-muted-foreground uppercase font-bold">No live auctions right now.</p>
            <Button className="mt-4 rounded-none font-black uppercase" asChild>
              <Link href="/auctions">Browse All Auctions</Link>
            </Button>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {activeAuctions?.slice(0, 3).map((auction) => (
              <div key={auction.id} className="group border bg-card hover:border-primary transition-colors flex flex-col">
                <div className="aspect-video bg-muted relative overflow-hidden">
                  {auction.bike?.imageUrl ? (
                    <img src={auction.bike.imageUrl} alt={auction.bike.title} className="object-cover w-full h-full group-hover:scale-105 transition-transform" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-muted-foreground font-bold uppercase opacity-20 text-4xl">NO IMG</div>
                  )}
                  <div className="absolute top-2 left-2 bg-green-600 text-white text-xs font-black px-2 py-1 uppercase flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse"></span>
                    LIVE
                  </div>
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  <h3 className="font-bold text-lg uppercase leading-tight line-clamp-1 mb-1">{auction.bike?.title}</h3>
                  <p className="text-sm text-muted-foreground uppercase font-mono mb-4">{auction.bike?.brand} {auction.bike?.model}</p>
                  <div className="mt-auto grid grid-cols-2 gap-4 border-t pt-4">
                    <div>
                      <p className="text-[10px] font-bold text-muted-foreground uppercase">Current Bid</p>
                      <p className="text-2xl font-black font-mono text-primary">${typeof auction.currentPrice === "number" ? auction.currentPrice.toFixed(0) : auction.currentPrice}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-bold text-muted-foreground uppercase">Time Left</p>
                      <div className="text-lg font-mono font-bold text-green-500"><Countdown endTime={auction.endTime} /></div>
                    </div>
                  </div>
                  <Button className="w-full mt-4 rounded-none font-bold uppercase tracking-widest" asChild>
                    <Link href={`/auctions/${auction.id}`}>Bid Now</Link>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="grid md:grid-cols-3 gap-8 py-12 border-t border-b">
        {[
          { label: "Live Bidding", desc: "Real-time bids powered by WebSockets. Never miss a moment on the floor." },
          { label: "Verified Sellers", desc: "Every seller is authenticated. Every bike is real and inspected." },
          { label: "Secure Auctions", desc: "JWT-secured accounts protect every bid and transaction." },
        ].map((item) => (
          <div key={item.label} className="space-y-2">
            <h3 className="text-xl font-black uppercase">{item.label}</h3>
            <p className="text-muted-foreground text-sm leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </section>

      <section className="space-y-8">
        <div className="flex justify-between items-end border-b-2 border-primary pb-4">
          <h2 className="text-3xl font-black tracking-tight uppercase">Browse Fleet</h2>
          <Link href="/bikes" className="font-bold text-primary hover:underline text-sm uppercase tracking-wide">All Bikes &rarr;</Link>
        </div>
        {bikesLoading ? (
          <div className="grid md:grid-cols-4 gap-4">{[1,2,3,4].map((i) => <Skeleton key={i} className="h-48 w-full" />)}</div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
            {bikes?.slice(0, 4).map((bike) => (
              <Link key={bike.id} href={`/bikes/${bike.id}`} className="group border bg-card hover:border-primary transition-colors block">
                <div className="aspect-video bg-muted overflow-hidden">
                  {bike.imageUrl ? (
                    <img src={bike.imageUrl} alt={bike.title} className="object-cover w-full h-full group-hover:scale-105 transition-transform" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-muted-foreground opacity-20 font-black uppercase">NO IMG</div>
                  )}
                </div>
                <div className="p-3">
                  <p className="font-bold uppercase text-sm line-clamp-1">{bike.title}</p>
                  <p className="text-xs text-muted-foreground font-mono">{bike.brand} · {bike.year}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
