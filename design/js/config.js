// The Edge Function this page talks to — its only door. A trial copy changes this line and `connect-src` in .htaccess together.
export const API = 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/design';
// The pages that may frame this one and talk to it (js/frame.js): the store, its staging copy, and www. Nothing else — an answer to any
// other address is ignored, and the popup's file (js/popup.js) is one of these pages. A trial copy adds its own store here.
export const PARENTS = ['https://ibtekr.club', 'https://www.ibtekr.club', 'https://stage.ibtekr.club'];
