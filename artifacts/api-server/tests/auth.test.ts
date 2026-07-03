import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import app from "../src/app";
import { uniqueEmail } from "./helpers";

const agent = request(app);

describe("POST /api/auth/register", () => {
  it("registers a new buyer and returns a JWT", async () => {
    const res = await agent.post("/api/auth/register").send({
      name: "Test Buyer",
      email: uniqueEmail("buyer"),
      password: "password123",
      role: "buyer",
    });
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty("token");
    expect(res.body.user.role).toBe("buyer");
  });

  it("registers a seller", async () => {
    const res = await agent.post("/api/auth/register").send({
      name: "Test Seller",
      email: uniqueEmail("seller"),
      password: "password123",
      role: "seller",
    });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe("seller");
  });

  it("rejects missing fields", async () => {
    const res = await agent.post("/api/auth/register").send({ email: "x@x.com" });
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error");
  });

  it("rejects short passwords", async () => {
    const res = await agent.post("/api/auth/register").send({
      name: "X",
      email: uniqueEmail(),
      password: "abc",
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/6 characters/i);
  });

  it("rejects duplicate email", async () => {
    const email = uniqueEmail("dup");
    await agent.post("/api/auth/register").send({ name: "A", email, password: "password123" });
    const res = await agent.post("/api/auth/register").send({ name: "B", email, password: "password123" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/already in use/i);
  });
});

describe("POST /api/auth/login", () => {
  let testEmail: string;

  beforeAll(async () => {
    testEmail = uniqueEmail("login");
    await agent.post("/api/auth/register").send({
      name: "Login User",
      email: testEmail,
      password: "password123",
    });
  });

  it("logs in with valid credentials", async () => {
    const res = await agent.post("/api/auth/login").send({
      email: testEmail,
      password: "password123",
    });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("token");
    expect(res.body.user.email).toBe(testEmail);
  });

  it("rejects wrong password", async () => {
    const res = await agent.post("/api/auth/login").send({
      email: testEmail,
      password: "wrongpass",
    });
    expect(res.status).toBe(401);
  });

  it("rejects unknown email", async () => {
    const res = await agent.post("/api/auth/login").send({
      email: "nobody@nowhere.com",
      password: "password123",
    });
    expect(res.status).toBe(401);
  });

  it("rejects missing fields", async () => {
    const res = await agent.post("/api/auth/login").send({});
    expect(res.status).toBe(400);
  });
});

describe("GET /api/auth/me", () => {
  let token: string;

  beforeAll(async () => {
    const email = uniqueEmail("me");
    const res = await agent.post("/api/auth/register").send({
      name: "Me User",
      email,
      password: "password123",
    });
    token = res.body.token;
  });

  it("returns current user with valid token", async () => {
    const res = await agent
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("id");
    expect(res.body).toHaveProperty("email");
  });

  it("returns 401 without token", async () => {
    const res = await agent.get("/api/auth/me");
    expect(res.status).toBe(401);
  });

  it("returns 401 with invalid token", async () => {
    const res = await agent
      .get("/api/auth/me")
      .set("Authorization", "Bearer not-a-real-token");
    expect(res.status).toBe(401);
  });
});
