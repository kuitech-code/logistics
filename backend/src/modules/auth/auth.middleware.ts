import type { NextFunction, Request, Response } from "express";

import { verifyAccessToken } from "./token.service.js";

declare global {
  namespace Express {
    interface Request {
      auth?: import("./auth.types.js").AuthPrincipal;
    }
  }
}

export function requireAuthentication(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  const authorization = request.headers.authorization;

  if (!authorization?.startsWith("Bearer ")) {
    response.status(401).json({
      error: {
        code: "AUTHENTICATION_REQUIRED",
        message: "Authentication required",
      },
    });
    return;
  }

  try {
    request.auth = verifyAccessToken(authorization.slice("Bearer ".length));
    next();
  } catch {
    response.status(401).json({
      error: {
        code: "INVALID_ACCESS_TOKEN",
        message: "Access token is invalid or expired",
      },
    });
  }
}

export function requireRoles(...requiredRoles: string[]) {
  return (request: Request, response: Response, next: NextFunction): void => {
    const roles = request.auth?.roles ?? [];
    const allowed = requiredRoles.some((role) => roles.includes(role));

    if (!allowed) {
      response.status(403).json({
        error: { code: "FORBIDDEN", message: "Insufficient permissions" },
      });
      return;
    }

    next();
  };
}
