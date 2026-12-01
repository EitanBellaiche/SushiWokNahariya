import { defineConfig, devices } from '@playwright/test';
import { pbkdf2Sync, randomBytes } from 'node:crypto';

// Test-only admin credentials; each run starts from empty state files.
export const E2E_ADMIN = { username: 'e2e-owner', password: 'e2e-only-password-2026' };
const salt = randomBytes(16);
const hash = pbkdf2Sync(E2E_ADMIN.password, salt, 100_000, 32, 'sha256');
const run = Date.now();
const serverEnv = (port: number, name: string) => ({
  PORT: String(port), HOST: '127.0.0.1',
  ADMIN_USERNAME: E2E_ADMIN.username,
  ADMIN_PASSWORD_HASH: `pbkdf2-sha256$100000$${salt.toString('base64')}$${hash.toString('base64')}`,
  STATE_FILE: `test-results/state/${name}-${run}.json`,
});

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: true,
  workers: 2,
  use: { baseURL: 'http://127.0.0.1:4176', timezoneId: 'Asia/Jerusalem', launchOptions: { executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome', args: ['--no-sandbox'] }, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 1000 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    { command: 'npm start', env: serverEnv(4176, 'main'), url: 'http://127.0.0.1:4176', reuseExistingServer: false },
    { command: 'npm run dev -- --host 127.0.0.1 --port 4177 --strictPort', env: serverEnv(4177, 'vite'), url: 'http://127.0.0.1:4177', reuseExistingServer: false },
    // Admin tests change hours/prices/pause, so desktop and mobile each get their own server and state.
    { command: 'npm start', env: serverEnv(4178, 'admin-desktop'), url: 'http://127.0.0.1:4178', reuseExistingServer: false },
    { command: 'npm start', env: serverEnv(4179, 'admin-mobile'), url: 'http://127.0.0.1:4179', reuseExistingServer: false },
  ],
});
