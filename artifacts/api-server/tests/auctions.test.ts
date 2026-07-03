import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import app from "../src/app";
import { uniqueEmail } from "./helpers";

const agent = request(app);

async function registerAndLogin(role: "buyer" | "seller" | "admin") {
  const email = uniqueEmail(role);
  const res = await agent.post("/api/auth/register").send({
    name: `Test ${role}`,
    email,
    password: "password123",
    role,
  });
  return { token: res.body.token as string, user: res.body.user };
}

async function loginAs(email: string, password = "password123") {
  const res = await agent.post("/api/auth/login").send({ email, password });
  return res.body.token as string;
}

describe("GET /api/auctions", () => {
  it("returns an array of auctions", async () => {
    const res = await agent.get("/api/auctions");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it("accepts status filter", async () => {
    const res = await agent.get("/api/auctions?status=active");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    for (const auction of res.body) {
      expect(auction.status).toBe("active");
    }
  });
});

describe("POST /api/auctions (create)", () => {
  let sellerToken: string;
  let buyerToken: string;
  let bikeId: number;

  beforeAll(async () => {
    const seller = await registerAndLogin("seller");
    sellerToken = seller.token;

    const buyer = await registerAndLogin("buyer");
    buyerToken = buyer.token;

    // Create a bike to auction
    const bikeRes = await agent
      .post("/api/bikes")
      .set("Authorization", `Bearer ${sellerToken}`)
      .send({
        title: "Test Auction Bike",
        brand: "Trek",
        model: "FX 3",
        year: 2023,
        condition: "good",
        description: "A test bike for auction tests",
      });
    bikeId = bikeRes.body.id;
  });

  it("creates an auction as a seller", async () => {
    const startTime = new Date(Date.now() - 1000).toISOString();
    const endTime = new Date(Date.now() + 3600 * 1000).toISOString();

    const res = await agent
      .post("/api/auctions")
      .set("Authorization", `Bearer ${sellerToken}`)
      .send({ bikeId, startingPrice: 500, startTime, endTime });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe("active");
    expect(res.body.startingPrice).toBe(500);
    expect(res.body.currentPrice).toBe(500);
  });

  it("rejects auction creation by buyer", async () => {
    const startTime = new Date().toISOString();
    const endTime = new Date(Date.now() + 3600 * 1000).toISOString();

    const res = await agent
      .post("/api/auctions")
      .set("Authorization", `Bearer ${buyerToken}`)
      .send({ bikeId, startingPrice: 500, startTime, endTime });

    expect(res.status).toBe(403);
  });

  it("rejects auction creation without auth", async () => {
    const res = await agent
      .post("/api/auctions")
      .send({ bikeId, startingPrice: 500, startTime: new Date().toISOString(), endTime: new Date().toISOString() });

    expect(res.status).toBe(401);
  });

  it("rejects auction with missing required fields", async () => {
    const res = await agent
      .post("/api/auctions")
      .set("Authorization", `Bearer ${sellerToken}`)
      .send({ bikeId });

    expect(res.status).toBe(400);
  });
});

describe("GET /api/auctions/:id", () => {
  it("returns 404 for non-existent auction", async () => {
    const res = await agent.get("/api/auctions/999999");
    expect(res.status).toBe(404);
  });

  it("returns 400 for invalid id", async () => {
    const res = await agent.get("/api/auctions/abc");
    expect(res.status).toBe(400);
  });

  it("returns auction details for a real auction", async () => {
    const all = await agent.get("/api/auctions");
    if (all.body.length === 0) return; // nothing seeded yet

    const first = all.body[0];
    const res = await agent.get(`/api/auctions/${first.id}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(first.id);
    expect(res.body).toHaveProperty("bids");
    expect(Array.isArray(res.body.bids)).toBe(true);
  });
});
