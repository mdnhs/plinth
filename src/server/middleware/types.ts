/** The signed-in owner, set by the auth feature's `requireOwner` middleware. */
export type Owner = { id: string; email: string };

export type AppEnv = {
  Variables: {
    requestId: string;
    owner?: Owner;
    /** Id of the owner's current session (set by requireOwner; factor changes keep only this one). */
    ownerSessionId?: string;
  };
};
