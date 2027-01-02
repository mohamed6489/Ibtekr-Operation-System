// The storefront's Worker: two entry points and nothing else. `default` is the gate (server/gate.js) — what comes in,
// and a file of the shell; `Pages` is the pages themselves (server/pages.js). The gate asks the host for Pages through
// ctx.exports and takes the module itself where there is none (Node, the tests).
export { default } from './server/gate.js';
export { Pages } from './server/pages.js';
