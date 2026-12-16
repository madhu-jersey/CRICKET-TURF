// Stand-in for Node-only packages (PGlite, sharp) in the Cloudflare build. The code paths that
// import them never run on Workers; if one ever does, it fails loudly.
const unused = () => { throw new Error("This package is not available on Cloudflare Workers"); };
export default unused;
export const PGlite = { create: unused };
export const btree_gist = {};
