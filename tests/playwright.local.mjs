// نفس كونفيج tests/playwright.config.mjs، بس من غير webServer: السيرفر بيشتغل يدوي على بورت حر،
// لأن 4173 ساعات بيفضل ماسكها عملية ميتة (EADDRINUSE) والسيرفر بيفضل يرد 000.
import base from './playwright.config.mjs';
export default {
  ...base,
  webServer: undefined,
  use: { ...base.use, baseURL: process.env.SRV || 'http://localhost:4175' },
};
