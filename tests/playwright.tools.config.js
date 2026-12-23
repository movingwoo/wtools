import { defineConfig } from '@playwright/test';
import config from './playwright.config.js';

export default defineConfig({
  ...config,
  projects: config.projects.map(project => ({ ...project, testMatch: '**/tools/*.spec.js' })),
  reporter: [['list'], ['./tool-coverage.js']],
});
