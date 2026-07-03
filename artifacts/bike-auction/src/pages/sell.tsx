import { useLocation } from "wouter";
import { useCreateBike, useCreateAuction, useListBikes, getListBikesQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { isAuthenticated, getUser } from "@/lib/auth";
import { useState } from "react";
import { Separator } from "@/components/ui/separator";

export function Sell() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const user = getUser();
  const createBikeMutation = useCreateBike();
  const createAuctionMutation = useCreateAuction();

  const sellerId = user?.id;
  const { data: myBikes } = useListBikes(sellerId ? { sellerId } : undefined, {
    query: { enabled: !!sellerId, queryKey: getListBikesQueryKey(sellerId ? { sellerId } : undefined) },
  });

  const [step, setStep] = useState<"bike" | "auction">("bike");
  const [createdBikeId, setCreatedBikeId] = useState<number | null>(null);
  const [selectedBikeId, setSelectedBikeId] = useState<number | null>(null);

  const [bikeForm, setBikeForm] = useState({
    title: "", brand: "", model: "", year: new Date().getFullYear(),
    condition: "good" as "new" | "excellent" | "good" | "fair" | "poor",
    description: "", imageUrl: "",
  });

  const now = new Date();
  const defaultEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const [auctionForm, setAuctionForm] = useState({
    startingPrice: 500,
    reservePrice: "",
    startTime: now.toISOString().slice(0, 16),
    endTime: defaultEnd.toISOString().slice(0, 16),
  });

  if (!isAuthenticated() || (user?.role !== "seller" && user?.role !== "admin")) {
    return (
      <div className="text-center py-32 space-y-4">
        <h2 className="text-3xl font-black uppercase">Sellers Only</h2>
        <p className="text-muted-foreground">You need a seller account to list bikes.</p>
        <Button className="rounded-none font-black uppercase" onClick={() => setLocation("/register")}>
          Register as Seller
        </Button>
      </div>
    );
  }

  const handleCreateBike = () => {
    if (!bikeForm.title || !bikeForm.brand || !bikeForm.model || !bikeForm.year || !bikeForm.description) {
      toast({ title: "Fill in all required fields", variant: "destructive" });
      return;
    }
    createBikeMutation.mutate({ data: { ...bikeForm, imageUrl: bikeForm.imageUrl || undefined } }, {
      onSuccess: (bike) => {
        setCreatedBikeId(bike.id);
        queryClient.invalidateQueries({ queryKey: getListBikesQueryKey() });
        toast({ title: "Bike listed successfully!" });
        setStep("auction");
      },
      onError: (err) => toast({ title: "Error", description: err.message, variant: "destructive" }),
    });
  };

  const handleCreateAuction = () => {
    const bikeId = createdBikeId ?? selectedBikeId;
    if (!bikeId) {
      toast({ title: "Select a bike first", variant: "destructive" });
      return;
    }
    createAuctionMutation.mutate({
      data: {
        bikeId,
        startingPrice: auctionForm.startingPrice,
        reservePrice: auctionForm.reservePrice ? parseFloat(auctionForm.reservePrice) : undefined,
        startTime: new Date(auctionForm.startTime).toISOString(),
        endTime: new Date(auctionForm.endTime).toISOString(),
      }
    }, {
      onSuccess: (auction) => {
        toast({ title: "Auction created!" });
        setLocation(`/auctions/${auction.id}`);
      },
      onError: (err) => toast({ title: "Error", description: err.message, variant: "destructive" }),
    });
  };

  const availableBikes = myBikes?.filter((b) => b.status === "available") ?? [];

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <div className="border-b-2 border-primary pb-4">
        <h1 className="text-4xl font-black uppercase tracking-tighter">List a Bike</h1>
        <p className="text-muted-foreground">Create a listing and launch it into auction.</p>
      </div>

      <div className="flex gap-4 border-b pb-4">
        <button
          onClick={() => setStep("bike")}
          className={`text-sm font-black uppercase px-4 py-2 ${step === "bike" ? "bg-primary text-white" : "text-muted-foreground hover:text-primary"}`}
        >
          1. Bike Details
        </button>
        <button
          onClick={() => step === "auction" && setStep("auction")}
          className={`text-sm font-black uppercase px-4 py-2 ${step === "auction" ? "bg-primary text-white" : "text-muted-foreground"}`}
        >
          2. Create Auction
        </button>
      </div>

      {step === "bike" && (
        <div className="space-y-6">
          {availableBikes.length > 0 && (
            <div className="border bg-card p-4 space-y-3">
              <p className="text-xs font-black uppercase text-muted-foreground">Or auction an existing bike</p>
              <div className="space-y-2">
                {availableBikes.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => { setSelectedBikeId(b.id); setStep("auction"); }}
                    className="w-full text-left p-3 border hover:border-primary transition-colors text-sm font-bold uppercase"
                  >
                    {b.title} — {b.brand} {b.year}
                  </button>
                ))}
              </div>
              <Separator />
              <p className="text-xs font-black uppercase text-muted-foreground">Or create a new listing below</p>
            </div>
          )}

          <div className="grid gap-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label className="font-bold uppercase text-xs">Title *</Label>
                <Input className="rounded-none" value={bikeForm.title} onChange={(e) => setBikeForm({ ...bikeForm, title: e.target.value })} placeholder="Trek Domane SL7" />
              </div>
              <div className="space-y-1">
                <Label className="font-bold uppercase text-xs">Brand *</Label>
                <Input className="rounded-none" value={bikeForm.brand} onChange={(e) => setBikeForm({ ...bikeForm, brand: e.target.value })} placeholder="Trek" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label className="font-bold uppercase text-xs">Model *</Label>
                <Input className="rounded-none" value={bikeForm.model} onChange={(e) => setBikeForm({ ...bikeForm, model: e.target.value })} placeholder="Domane SL7" />
              </div>
              <div className="space-y-1">
                <Label className="font-bold uppercase text-xs">Year *</Label>
                <Input className="rounded-none" type="number" value={bikeForm.year} onChange={(e) => setBikeForm({ ...bikeForm, year: parseInt(e.target.value) })} />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="font-bold uppercase text-xs">Condition *</Label>
              <select
                className="w-full border rounded-none p-2 bg-background font-bold uppercase text-sm"
                value={bikeForm.condition}
                onChange={(e) => setBikeForm({ ...bikeForm, condition: e.target.value as typeof bikeForm.condition })}
              >
                {["new", "excellent", "good", "fair", "poor"].map((c) => (
                  <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="font-bold uppercase text-xs">Description *</Label>
              <textarea
                className="w-full border rounded-none p-3 bg-background text-sm min-h-[100px]"
                value={bikeForm.description}
                onChange={(e) => setBikeForm({ ...bikeForm, description: e.target.value })}
                placeholder="Describe the bike's history, components, and condition..."
              />
            </div>
            <div className="space-y-1">
              <Label className="font-bold uppercase text-xs">Image URL</Label>
              <Input className="rounded-none" value={bikeForm.imageUrl} onChange={(e) => setBikeForm({ ...bikeForm, imageUrl: e.target.value })} placeholder="https://..." />
            </div>
          </div>

          <Button
            onClick={handleCreateBike}
            disabled={createBikeMutation.isPending}
            className="w-full h-12 rounded-none font-black uppercase tracking-widest"
          >
            {createBikeMutation.isPending ? "Creating..." : "Create Bike Listing"}
          </Button>
        </div>
      )}

      {step === "auction" && (
        <div className="space-y-6">
          <div className="border bg-card p-4">
            <p className="text-xs font-bold uppercase text-muted-foreground mb-1">Listing for</p>
            <p className="font-black uppercase">
              {createdBikeId
                ? myBikes?.find((b) => b.id === createdBikeId)?.title ?? `Bike #${createdBikeId}`
                : myBikes?.find((b) => b.id === selectedBikeId)?.title ?? `Bike #${selectedBikeId}`}
            </p>
          </div>

          <div className="grid gap-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label className="font-bold uppercase text-xs">Starting Price ($) *</Label>
                <Input className="rounded-none font-mono" type="number" min={1} value={auctionForm.startingPrice} onChange={(e) => setAuctionForm({ ...auctionForm, startingPrice: parseFloat(e.target.value) })} />
              </div>
              <div className="space-y-1">
                <Label className="font-bold uppercase text-xs">Reserve Price ($)</Label>
                <Input className="rounded-none font-mono" type="number" value={auctionForm.reservePrice} onChange={(e) => setAuctionForm({ ...auctionForm, reservePrice: e.target.value })} placeholder="Optional" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label className="font-bold uppercase text-xs">Start Time *</Label>
                <Input className="rounded-none" type="datetime-local" value={auctionForm.startTime} onChange={(e) => setAuctionForm({ ...auctionForm, startTime: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label className="font-bold uppercase text-xs">End Time *</Label>
                <Input className="rounded-none" type="datetime-local" value={auctionForm.endTime} onChange={(e) => setAuctionForm({ ...auctionForm, endTime: e.target.value })} />
              </div>
            </div>
          </div>

          <div className="flex gap-3">
            <Button variant="outline" onClick={() => setStep("bike")} className="rounded-none font-bold uppercase">
              Back
            </Button>
            <Button
              onClick={handleCreateAuction}
              disabled={createAuctionMutation.isPending}
              className="flex-1 h-12 rounded-none font-black uppercase tracking-widest"
            >
              {createAuctionMutation.isPending ? "Launching..." : "Launch Auction"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
