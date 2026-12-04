import {defineConfig} from '@playwright/test';
import auth from './playwright.auth.config';

export default defineConfig({ ...auth, testDir:'./e2e-pilot' });
