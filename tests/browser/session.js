import { chromium } from 'playwright';

export const baseURL = process.env.STUDY_URL ?? 'http://localhost:4321/';
export const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL });
export const errors = [];
export const url = path => new URL(path, baseURL).href;

export async function open(options) {
  const page = await browser.newPage({ baseURL, ...options });
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', r => {
    if (r.url().startsWith(baseURL) && r.status() >= 400) errors.push(r.url());
  });
  return page;
}
