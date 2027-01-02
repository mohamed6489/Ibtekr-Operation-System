// A block's words as the import left them: the pictures of the old page stand in the text as numbered marks, and the
// block carries the pictures beside it. A mark becomes its picture here, at the size the block shows it.
import { picture } from '../picture.js';

const MARK = /\[\[pic:(\d+)\]\]/g;

/** The words of a block with each mark standing for its own picture; a mark with no picture is dropped. */
export const marksHtml = (html, pictures, sizes) => {
  const list = Array.isArray(pictures) ? pictures : [];
  return String(html || '').replace(MARK, (mark, number) => {
    const one = list[Number(number) - 1];
    return one ? picture(one, { alt: one.alt || '', sizes }) : '';
  });
};
