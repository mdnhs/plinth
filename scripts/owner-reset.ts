import { ownerMain } from "./lib/owner-main";

// Replaces the owner's password and TOTP secret and ends all sessions. Usage: pnpm owner:reset [--password <password>]
void ownerMain("reset");
