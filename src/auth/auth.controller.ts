import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { SignInDto } from './dto/signIn.auth.dto';
import { CookieOptions, Request, Response } from 'express';
import { ConfigService } from '@nestjs/config';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  private getBaseCookieOptions(): Omit<CookieOptions, 'maxAge'> {
    const isProduction = this.configService.get<string>('NODE_ENV') === 'prod';

    return {
      httpOnly: true, // 자바스크립트로 읽기 방지
      secure: isProduction, // https 프로토콜에서만 사용
      sameSite: isProduction ? 'none' : 'lax',
      path: '/',
    };
  }

  private getCookieOptions(): CookieOptions {
    return {
      ...this.getBaseCookieOptions(),
      maxAge: 1000 * 60 * 60 * 24 * 7, // 7일 동안 유효
    };
  }

  @Post('login')
  async signInWithCredentials(
    @Body() signInDto: SignInDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refresh_token =
      await this.authService.signInWithCredentials(signInDto);

    // refresh token 쿠키 설정
    res.cookie('refresh_token', refresh_token, this.getCookieOptions());
  }

  @Get('refresh')
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken = req.cookies?.refresh_token;

    if (!refreshToken) {
      throw new UnauthorizedException('No refresh token found');
    }

    try {
      // 서비스 호출
      const { access_token, refresh_token: newRefresh } =
        await this.authService.refreshToken({ refreshToken });

      // 새 refresh 토큰 쿠키로 덮어쓰기
      res.cookie('refresh_token', newRefresh, this.getCookieOptions());

      return { access_token };
    } catch (e) {
      console.error('Refresh token error:', e);

      // redis에서 refresh token 삭제
      const { refresh_token } = req.cookies;
      await this.authService.logout(refresh_token);

      // 브라우저 쿠키 삭제
      res.clearCookie('refresh_token', this.getBaseCookieOptions());
      throw e; // -> 프론트는 401 받아 재로그인 유도
    }
  }

  @Post('logout') // 로그아웃 (Refresh Token 무효화)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { refresh_token } = req.cookies;

    res.clearCookie('refresh_token', this.getBaseCookieOptions());
    return await this.authService.logout(refresh_token);
  }
}
