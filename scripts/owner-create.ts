import { ownerMain } from "./lib/owner-main";

// Creates the single owner and enrols TOTP. Usage: pnpm owner:create [--email <email>] [--password <password>]
void ownerMain("create");
