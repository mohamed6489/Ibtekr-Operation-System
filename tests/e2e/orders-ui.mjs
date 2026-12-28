import { expect } from '@playwright/test';
// The orders page the way a member uses it (docs/superpowers/plans/2026-12-26-order-drawer.md, decision 3): the card is the order in one look, and
// the order itself — the customer, the makers and their products, the shipment, the notes — is read and written in its drawer. One way in for
// every spec that works on an order.
export const orderCard = (page, id) => page.locator(`#orders #list .card[data-o="${id}"]`);
export const orderDrawer = (page) => page.locator('#orders #cdlg.odr');
// in its place, not on its way in: what is measured or pressed while the drawer slides is somewhere else by the time the click lands
export const settled = (page) => orderDrawer(page).evaluate((d) => Promise.all(d.getAnimations().map((a) => a.finished.catch(() => {}))));
// the drawer opened from the card's number
export async function openDrawer(page, id) {
  await orderCard(page, id).locator('.oc-id').click();
  await expect(orderDrawer(page).locator('#ddt')).toContainText('IB-' + id);
  await settled(page);
  return orderDrawer(page);
}
export async function closeDrawer(page) {
  await orderDrawer(page).locator('.dact [data-cc]').click();
  await expect(orderDrawer(page)).toHaveCount(0);
}
// a product of the order in its drawer, by the line's id
export const drawerLine = (page, item) => orderDrawer(page).locator(`.scard[data-s="${item}"]`);
// a row of the drawer that starts closed («cust» · «ship» · «log»), opened by its head
export async function openRow(page, key) {
  const head = orderDrawer(page).locator(`[data-orow="${key}"]`);
  if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click();
  await expect(head).toHaveAttribute('aria-expanded', 'true');
}
// the orders page's own popup over the drawer («تعديل», «مسح المنتج», «تعديل العنوان» …)
export const popupOverDrawer = (page) => page.locator('#orders #cdlg:not(.odr)');
