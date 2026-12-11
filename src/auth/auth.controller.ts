import {
  Body,
  Controller,
  Get,
  HttpException,
  InternalServerErrorException,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { SignInDto } from './dto/sign-in.dto';
import { Request, Response } from 'express';
import { getBaseCookieOptions, getRefreshCookieOptions } from './auth.utils';
import { AuthGuard } from '@nestjs/passport';
import { GoogleUser } from './google.strategy';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('signin')
  async signIn(
    @Body() dto: SignInDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { access_token, refresh_token } = await this.authService.signIn(dto);

    this.setRefreshCookie(res, refresh_token);

    return {
      access_token,
    };
  }

  @Get('google')
  @UseGuards(AuthGuard('google'))
  googleSign() {}

  @Get('google/callback')
  @UseGuards(AuthGuard('google'))
  async googleAuthCallback(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const user = req.user as GoogleUser;

    const { access_token, refresh_token } =
      await this.authService.googleAuth(user);

    this.setRefreshCookie(res, refresh_token);

    const redirectURL = `${process.env.GOOGLE_FRONT_REDIRECT_URL}?access_token=${access_token}`;

    return res.redirect(redirectURL);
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
      const { access_token, refresh_token: newRefresh } =
        await this.authService.refreshToken({ refreshToken });

      this.setRefreshCookie(res, newRefresh);

      return { access_token };
    } catch (e) {
      // 갱신 실패 시 브라우저 쿠키 정리
      res.clearCookie('refresh_token', getBaseCookieOptions());
      if (e instanceof HttpException) throw e;
      throw new InternalServerErrorException(
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  @Post('signout')
  async signout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { refresh_token } = req.cookies;

    await this.authService.signOut(refresh_token);
    res.clearCookie('refresh_token', getBaseCookieOptions());

    return { message: 'Successfully logged out' };
  }

  private setRefreshCookie(res: Response, token: string) {
    res.cookie('refresh_token', token, getRefreshCookieOptions());
  }
}
