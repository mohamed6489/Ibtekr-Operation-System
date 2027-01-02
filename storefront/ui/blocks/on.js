// Which screen a block belongs to: the data says 'phone' or 'wide', and the style sheet hides it on the other one. A
// block that says neither is on every screen.
const SCREENS = ['phone', 'wide'];

/** The attribute a block carries when it is made for one screen only, or nothing when it is made for both. */
export const onAttr = (block) => (SCREENS.includes(block && block.on) ? ` data-sf-on="${block.on}"` : '');
