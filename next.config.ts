import type { NextConfig } from 'next';
import { PHASE_PRODUCTION_SERVER } from 'next/constants';
import { validateStagingEnvironment } from './lib/staging-environment';
import { BASE_SECURITY_HEADERS, BASE_CSP } from './lib/security-headers';

const nextConfig: NextConfig = {
  productionBrowserSourceMaps: false,
  // Metadata is local and synchronous. Keep canonical/hreflang in the initial document head.
  htmlLimitedBots: /.*/,
  async headers() {
    // Baseline also covers public static assets and framework-generated responses.
    // Middleware supplies a fresh nonce policy for documents; the API supplies default-src none.
    return [{ source: '/:path*', headers: Object.entries({ ...BASE_SECURITY_HEADERS, 'Content-Security-Policy': BASE_CSP }).map(([key, value]) => ({ key, value })) }];
  },
};
export default function configuration(phase:string){
  if (phase === PHASE_PRODUCTION_SERVER && process.env.DEPLOYMENT_ENV) validateStagingEnvironment();
  return nextConfig;
}
