export type AuthPrincipal = {
  userId: string;
  roles: string[];
};

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
};
