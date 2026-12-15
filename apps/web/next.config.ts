import type { NextConfig } from 'next';

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@devora/shared', '@devora/ui-tokens'],
  // Do not write AGENTS.md into the repo on `next dev` (project rules live in CLAUDE.md).
  agentRules: false,
  devIndicators: false,
  experimental: { agentUpgrade: false },
};

export default config;
