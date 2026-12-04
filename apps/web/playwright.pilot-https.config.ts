import {defineConfig} from '@playwright/test';
import pilot from './playwright.pilot.config';

export default defineConfig({
 ...pilot,
 use:{...pilot.use,baseURL:'https://127.0.0.1:4174',ignoreHTTPSErrors:true},
 webServer:{command:'node scripts/pilot-https-preview.mjs',cwd:'../..',
  url:'https://127.0.0.1:4174',reuseExistingServer:false,ignoreHTTPSErrors:true},
});
