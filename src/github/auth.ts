import jwt from 'jsonwebtoken';
import { request } from 'undici';

export interface GitHubAppConfig {
  appId: string;
  privateKey: string;
  clientId?: string;
  clientSecret?: string;
}

export interface InstallationToken {
  token: string;
  expiresAt: Date;
}

const tokenCache = new Map<number, InstallationToken>();

export function loadGitHubAppConfig(): GitHubAppConfig {
  const privateKey = process.env.GITHUB_APP_PRIVATE_KEY?.replace(/\\n/g, '\n') ?? '';
  return {
    appId: process.env.GITHUB_APP_ID ?? '',
    privateKey,
    clientId: process.env.GITHUB_APP_CLIENT_ID,
    clientSecret: process.env.GITHUB_APP_CLIENT_SECRET,
  };
}

export function createAppJwt(config: GitHubAppConfig): string {
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign(
    { iat: now - 60, exp: now + 600, iss: config.appId },
    config.privateKey,
    { algorithm: 'RS256' }
  );
}

export async function getInstallationToken(
  installationId: number,
  config?: GitHubAppConfig
): Promise<string> {
  const cached = tokenCache.get(installationId);
  if (cached && cached.expiresAt > new Date(Date.now() + 60000)) {
    return cached.token;
  }

  const appConfig = config ?? loadGitHubAppConfig();
  const appJwt = createAppJwt(appConfig);

  const url = `https://api.github.com/app/installations/${installationId}/access_tokens`;
  const response = await request(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${appJwt}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'diff-review-app',
    },
  });

  if (response.statusCode !== 201) {
    const body = await response.body.text();
    throw new Error(`Failed to get installation token: ${response.statusCode} ${body}`);
  }

  const data = (await response.body.json()) as {
    token: string;
    expires_at: string;
  };

  const installationToken: InstallationToken = {
    token: data.token,
    expiresAt: new Date(data.expires_at),
  };

  tokenCache.set(installationId, installationToken);
  return installationToken.token;
}

export function clearTokenCache(): void {
  tokenCache.clear();
}
