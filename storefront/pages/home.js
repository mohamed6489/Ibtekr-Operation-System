// The home: its blocks in their order, each drawn by ui/blocks/, and each one that has nothing in it simply not there.
// The page's own name is the shell's h1, above them.
import { drawBlocks } from '../ui/blocks/index.js';

/** The home of one language: the blocks, in the order the shop put them. */
export const draw = ({ lang, blocks }) => drawBlocks(blocks, lang);
