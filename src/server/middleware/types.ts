/** The signed-in owner; filled in by the auth middleware (AUTH feature). */
export type Owner = { id: string; email: string };

export type AppEnv = {
  Variables: { requestId: string; owner?: Owner };
};
