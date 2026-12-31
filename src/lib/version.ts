/**
 * Which version of the application this is, written into the code by the build
 * (next.config.ts).
 */

/** The version of package.json, such as "1.2.3". */
export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "";

/**
 * The first characters of the commit that was built, or null outside Vercel.
 * Two builds can have the same version: each merge is put online, and only some
 * of them are released.
 */
export const APP_COMMIT = process.env.NEXT_PUBLIC_APP_COMMIT || null;
