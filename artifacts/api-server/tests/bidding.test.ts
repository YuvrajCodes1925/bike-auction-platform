import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import app from "../src/app";
import { uniqueEmail } from "./helpers";

const agent = request(app);

async function register(role: "buyer" | "seller") {
  const email = uniqueEmail(role);
  const res = await agent.post("/api/auth/register").send({
    name: `Bidding ${role}`,
    email,
    password: "password123",
    role,
  });
  return { token: res.body.token as string, userId: res.body.user.id as number };
}

describe("Bidding flow", () => {
  let sellerToken: string;
  let buyerToken: string;
  let buyer2Token: string;
  let auctionId: number;

  beforeAll(async () => {
    const seller = await register("seller");
    sellerToken = seller.token;

    const buyer = await register("buyer");
    buyerToken = buyer.token;

    const buyer2 = await register("buyer");
    buyer2Token = buyer2.token;

    // Create bike
    const bikeRes = await agent
      .post("/api/bikes")
      .set("Authorization", `Bearer ${sellerToken}`)
      .send({
        title: "Bidding Test Bike",
        brand: "Giant",
        model: "Escape",
        year: 2022,
        condition: "excellent",
        description: "Bike for bidding tests",
      });

    // Create active auction (started in the past)
    const auctionRes = await agent
      .post("/api/auctions")
      .set("Authorization", `Bearer ${sellerToken}`)
      .send({
        bikeId: bikeRes.body.id,
        startingPrice: 200,
        startTime: new Date(Date.now() - 60_000).toISOString(),
        endTime: new Date(Date.now() + 3_600_000).toISOString(),
      });

    auctionId = auctionRes.body.id;
  });

  it("buyer places a valid bid", async () => {
    const res = await agent
      .post(`/api/auctions/${auctionId}/bids`)
      .set("Authorization", `Bearer ${buyerToken}`)
      .send({ amount: 250 });

    expect(res.status).toBe(201);
    expect(res.body.amount).toBe(250);
    expect(res.body.auctionId).toBe(auctionId);
  });

  it("second buyer outbids with higher amount", async () => {
    const res = await agent
      .post(`/api/auctions/${auctionId}/bids`)
      .set("Authorization", `Bearer ${buyer2Token}`)
      .send({ amount: 310 });

    expect(res.status).toBe(201);
    expect(res.body.amount).toBe(310);
  });

  it("rejects bid lower than current price", async () => {
    const res = await agent
      .post(`/api/auctions/${auctionId}/bids`)
      .set("Authorization", `Bearer ${buyerToken}`)
      .send({ amount: 100 });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/higher than current price/i);
  });

  it("rejects bid equal to current price", async () => {
    const res = await agent
      .post(`/api/auctions/${auctionId}/bids`)
      .set("Authorization", `Bearer ${buyerToken}`)
      .send({ amount: 310 });

    expect(res.status).toBe(400);
  });

  it("rejects bid from unauthenticated user", async () => {
    const res = await agent
      .post(`/api/auctions/${auctionId}/bids`)
      .send({ amount: 500 });

    expect(res.status).toBe(401);
  });

  it("rejects bid from seller", async () => {
    const res = await agent
      .post(`/api/auctions/${auctionId}/bids`)
      .set("Authorization", `Bearer ${sellerToken}`)
      .send({ amount: 500 });

    expect(res.status).toBe(403);
  });

  it("rejects bid with missing amount", async () => {
    const res = await agent
      .post(`/api/auctions/${auctionId}/bids`)
      .set("Authorization", `Bearer ${buyerToken}`)
      .send({});

    expect(res.status).toBe(400);
  });

  it("lists bids for the auction", async () => {
    const res = await agent.get(`/api/auctions/${auctionId}/bids`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThanOrEqual(2);
  });

  it("auction detail reflects updated currentPrice", async () => {
    const res = await agent.get(`/api/auctions/${auctionId}`);
    expect(res.status).toBe(200);
    expect(res.body.currentPrice).toBe(310);
  });

  describe("closing an auction", () => {
    let closeAuctionId: number;
    let closedBuyerToken: string;
    let closeSellerToken: string;

    beforeAll(async () => {
      const closeSeller = await register("seller");
      closeSellerToken = closeSeller.token;

      const closeBuyer = await register("buyer");
      closedBuyerToken = closeBuyer.token;

      const bikeRes = await agent
        .post("/api/bikes")
        .set("Authorization", `Bearer ${closeSellerToken}`)
        .send({
          title: "Close Test Bike",
          brand: "Cannondale",
          model: "SuperSix",
          year: 2021,
          condition: "good",
          description: "Bike for close tests",
        });

      const aRes = await agent
        .post("/api/auctions")
        .set("Authorization", `Bearer ${closeSellerToken}`)
        .send({
          bikeId: bikeRes.body.id,
          startingPrice: 1000,
          startTime: new Date(Date.now() - 60_000).toISOString(),
          endTime: new Date(Date.now() + 3_600_000).toISOString(),
        });

      closeAuctionId = aRes.body.id;

      // Place a bid
      await agent
        .post(`/api/auctions/${closeAuctionId}/bids`)
        .set("Authorization", `Bearer ${closedBuyerToken}`)
        .send({ amount: 1200 });
    });

    it("closes the auction and sets winner to highest bidder", async () => {
      const res = await agent
        .post(`/api/auctions/${closeAuctionId}/close`)
        .set("Authorization", `Bearer ${closeSellerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("closed");
      expect(res.body.winnerId).not.toBeNull();
    });

    it("cannot close an already-closed auction", async () => {
      const res = await agent
        .post(`/api/auctions/${closeAuctionId}/close`)
        .set("Authorization", `Bearer ${closeSellerToken}`);

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/already closed/i);
    });
  });
});
