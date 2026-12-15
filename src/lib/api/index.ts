import { pushApi } from "@lib/api/push.api";
import { authApi } from "@lib/api/auth.api";
import { soloApi } from "@lib/api/solo.api";
import { clubsApi } from "@lib/api/clubs.api";
import { booksApi } from "@lib/api/books.api";

export const fitilhoApi = { ...pushApi, ...authApi, ...soloApi, ...clubsApi, ...booksApi };
export { clubVotingRequest } from "@lib/api/clubs.api";
export type * from "@lib/api/types";
