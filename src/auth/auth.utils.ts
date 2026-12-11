import { CookieOptions } from 'express';

/**
 * [쿠키 기본 설정 헬퍼]
 * - secure: 운영(HTTPS) 환경에선 보안상 필수. 로컬(HTTP)에선 false여야 브라우저가 쿠키를 수용함.
 * - sameSite: 운영에선 크로스 도메인 쿠키 전송을 위해 'none', 로컬에선 HTTP 환경 지원을 위해 'lax'.
 * - HttpOnly: XSS 공격(JS의 쿠키 탈취)을 원천 차단하기 위해 필수 설정.
 */
export const getBaseCookieOptions = (): Omit<CookieOptions, 'maxAge'> => {
  const isProduction = process.env.NODE_ENV === 'prod';

  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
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
