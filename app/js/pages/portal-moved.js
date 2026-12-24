// The maker portal moved from portal.html to portal/ (Safwat 24 Dec — decision 16 of docs/superpowers/plans/2026-12-23-maker-portal-v2.md):
// the old address opens the new one with what came with it — a reset link's token is after the #. replace(): «رجوع» doesn't come back here.
(function () {
  'use strict';
  window.location.replace('portal/' + window.location.search + window.location.hash);
})();
