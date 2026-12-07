/**
 * The NuzLoL local bridge (`tools/nuzlol-bridge`): a small Node process on the player's PC that reads
 * the League client and answers the page on the loopback interface. Shared by the CSP, which must let
 * the page reach it, and by the page itself.
 */

/** Fixed on purpose: the page cannot discover a port, and the League client's own (2999, the lockfile's) are taken. */
export const NUZLOL_BRIDGE_PORT = 47821

export const NUZLOL_BRIDGE_ORIGIN = `http://127.0.0.1:${NUZLOL_BRIDGE_PORT}`
