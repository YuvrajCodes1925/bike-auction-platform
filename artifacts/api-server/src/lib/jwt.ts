import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.SESSION_SECRET ?? "bike-auction-secret-dev";

export interface JwtPayload {
  userId: number;
  role: "admin" | "buyer" | "seller";
}

export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: "7d" });
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, JWT_SECRET) as JwtPayload;
}
