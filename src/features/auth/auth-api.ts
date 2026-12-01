import type { SessionUser } from './session';

export interface LoginResult {
  token: string;
  tokenType: string;
  expiresIn: number;
  user: SessionUser;
  created: boolean;
}

export const emailLogin = async (email: string, password: string): Promise<LoginResult> => {
  const response = await fetch('/api/auth/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) {
    const failure = await response.json().catch(() => null) as { message?: string } | null;
    if (response.status === 401) throw new Error(failure?.message ?? '邮箱或密码不正确');
    if (response.status === 400) throw new Error(failure?.message ?? '邮箱格式不正确');
    throw new Error(failure?.message ?? '登录失败，请稍后重试');
  }
  return response.json() as Promise<LoginResult>;
};
