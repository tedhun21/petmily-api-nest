import { CookieOptions } from 'express';

/**
 *
 */
export const getBaseCookieOptions = (): Omit<CookieOptions, 'maxAge'> => {
  const isProdiction = process.env.NODE_ENV === 'prod';

  return {
    httpOnly: true, // JavaScript 접근 제한
    secure: isProdiction, // HTTPS 전용 전송
    sameSite: 'none', // CSRF 방어
    path: '/',
  };
};

/**
 * [리프레시 토큰 전용 쿠키 설정]
 */
export const getRefreshCookieOptions = (): CookieOptions => {
  return {
    ...getBaseCookieOptions(),
    maxAge: 1000 * 60 * 60 * 24 * 7, // 7일 동안 유효
  };
};
